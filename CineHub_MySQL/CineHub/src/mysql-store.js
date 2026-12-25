'use strict';
// Adapter nhỏ cho giao diện dữ liệu của Rạp Nhà; các giá trị luôn qua tham số SQL.
const mysql=require('mysql2/promise');
const fs=require('node:fs/promises');
const path=require('node:path');
const tables=['meta','users','films','film_genres','genres','comments','favorites','ratings','history','views','uploads','countries','episodes','tokens'];
const identifier=name=>{
 if(!/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(name))throw new Error('Invalid identifier');
 return '`'+name+'`';
};
const bools=new Set(['active','isHidden','isVisible']);
const cols=doc=>Object.keys(doc).filter(k=>k!=='genreIds'&&doc[k]!==undefined);
function where(predicate,values){
 const rules=[];
 for(const [field,value] of Object.entries(predicate??{})){
  if(field==='$or'){
   rules.push('('+value.map(sub=>where(sub,values)).join(' OR ')+')');
   continue;
  }
  const col=identifier(field);
  if(Array.isArray(value)||(!value||typeof value!=='object'||value instanceof Date)){
   if(value===null){rules.push(col+' IS NULL');continue;}
   rules.push(col+'=?');values.push(value);continue;
  }
  for(const [op,v] of Object.entries(value)){
   if(field==='genreIds'&&op==='$in'){
    rules.push(v.length?'EXISTS (SELECT 1 FROM film_genres fg WHERE fg.filmId=films._id AND fg.genreId IN ('+v.map(()=>'?').join(',')+'))':'FALSE');values.push(...v);continue;
   }
   if(op==='$in'){rules.push(v.length?col+' IN ('+v.map(()=>'?').join(',')+')':'FALSE');values.push(...v);}
   else if(op==='$exists')rules.push(col+(v?' IS NOT NULL':' IS NULL'));
   else if(op==='$ne'){
    if(v===null)rules.push(col+' IS NOT NULL');
    else{rules.push('NOT ('+col+' <=> ?)');values.push(v);}
   }else if(op in operators){rules.push(col+operators[op]+'?');values.push(v);}
   else throw new Error('Unsupported condition: '+op);
  }
 }
 return rules.join(' AND ')||'TRUE';
}
const operators={$gt:'>',$gte:'>=',$lt:'<',$lte:'<='};
const ordering=sort=>sort?' ORDER BY '+Object.entries(sort).map(([k,dir])=>identifier(k)+(dir===1?' ASC':' DESC')).join(','):'';
async function openSql({uri}){
 const cfg=new URL(uri);
 if(cfg.protocol!=='mysql:'||!/^\/[a-zA-Z0-9_]+$/.test(cfg.pathname))throw new Error('MYSQL_URL phải có dạng mysql://user:password@127.0.0.1:3306/cinehub');
 const pool=mysql.createPool({host:cfg.hostname,port:Number(cfg.port||3306),user:decodeURIComponent(cfg.username),password:decodeURIComponent(cfg.password),database:cfg.pathname.slice(1),timezone:'Z',charset:'utf8mb4',connectionLimit:8});
 try{
  const schema=await fs.readFile(path.join(__dirname,'../database/schema.sql'),'utf8');
  for(const statement of schema.split(';').map(s=>s.trim()).filter(Boolean))await pool.query(statement);
 }catch(error){await pool.end();throw error;}
 async function trans(fn,force){
  if(!force)return fn(pool);
  const db=await pool.getConnection();
  try{await db.beginTransaction();const out=await fn(db);await db.commit();return out;}
  catch(e){await db.rollback();throw e;}
  finally{db.release();}
 }
 async function tags(db,id,assigned){
  await db.execute('DELETE FROM film_genres WHERE filmId=?',[id]);
  for(const [i,genre] of assigned.entries())await db.execute('INSERT INTO film_genres(filmId,genreId,seq) VALUES (?,?,?)',[id,genre,i]);
 }
 function bucket(name){
  const table=identifier(name);
  const add=async(db,doc,dupe)=>{
   const keys=cols(doc);
   const [r]=await db.execute('INSERT INTO '+table+' ('+keys.map(identifier).join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')'+(dupe?' ON DUPLICATE KEY UPDATE '+(Object.keys(dupe).length?Object.keys(dupe).map(k=>identifier(k)+'=?').join(','):'_id=_id'):''),
    [...keys.map(k=>doc[k]),...Object.values(dupe||{})]);
   return r;
  };
  function normalize(row){for(const k of bools)if(row[k]!=null)row[k]=!!row[k];return row;}
  async function select(filter={},projection={},sort=null,n=null,db=pool,lock=false){
   const v=[], w=where(filter,v);
   const [rows]=await db.execute('SELECT * FROM '+table+' WHERE '+w+ordering(sort)+(n==null?'':' LIMIT '+Number(n))+(lock?' FOR UPDATE':''),v);
   if(name==='films'&&rows.length){
    const [refs]=await db.execute('SELECT filmId,genreId FROM film_genres WHERE filmId IN ('+rows.map(()=>'?').join(',')+') ORDER BY seq',rows.map(r=>r._id));
    const ids=new Map();
    for(const r of refs){if(!ids.has(r.filmId))ids.set(r.filmId,[]);ids.get(r.filmId).push(r.genreId);}
    for(const row of rows)row.genreIds=ids.get(row._id)||[];
   }
   const include=Object.keys(projection).filter(k=>projection[k]);
   return rows.map(row=>{
    normalize(row);
    if(include.length)row=Object.fromEntries(Object.entries(row).filter(([k])=>include.includes(k)||k==='_id'&&projection._id!==0));
    else for(const k of Object.keys(projection))if(!projection[k])delete row[k];
    return row;
   });
  }
  const update=async(filter,operation,opt={},many=false)=>{
   const patch=operation.$set??{}, assigned=patch.genreIds, keys=cols(patch), values=keys.map(k=>patch[k]), cond=[];
   const useTags=name==='films'&&Array.isArray(assigned);
   return trans(async db=>{
    const w=where(filter,cond);
    const row=useTags?(await select(filter,{},null,1,db,true))[0]:null;
    let result={affectedRows:0};
    if(keys.length) [result]=await db.execute('UPDATE '+table+' SET '+keys.map(k=>identifier(k)+'=?').join(',')+' WHERE '+w+(many?'':' LIMIT 1'),[...values,...cond]);
    if(useTags&&row)await tags(db,row._id,assigned);
    if(opt.upsert&&!result.affectedRows&&!(useTags&&row)){
     const doc={...Object.fromEntries(Object.entries(filter).filter(([,v])=>typeof v==='string'||typeof v==='number')),...operation.$setOnInsert,...patch};
     const duplicate=Object.fromEntries(keys.map(k=>[k,patch[k]]));
     if(!keys.length&&(await select(filter,{},null,1,db)).length)return result;
     result=await add(db,doc,duplicate);
     if(useTags&&doc._id)await tags(db,doc._id,assigned);
    }
    return {matchedCount:result.affectedRows};
   },useTags||!!opt.upsert);
  };
  const del=async(filter,many)=>{
   const v=[], w=where(filter,v);
   const [r]=await pool.execute('DELETE FROM '+table+' WHERE '+w+(many?'':' LIMIT 1'),v);
   return {deletedCount:r.affectedRows};
  };
  function find(filter={},options={}){
   let sort=null,lim=null;
   return {sort(value){sort=value;return this;},limit(value){lim=value;return this;},toArray(){return select(filter,options.projection,sort,lim);}};
  }
  return {
   find,async findOne(filter,opts){return (await find(filter,opts).limit(1).toArray())[0]||null;},
   async countDocuments(filter={}){const v=[];const w=where(filter,v);const [r]=await pool.execute('SELECT COUNT(*) AS n FROM '+table+' WHERE '+w,v);return Number(r[0].n);},
   insertOne:doc=>trans(async db=>{await add(db,doc);if(name==='films'&&Array.isArray(doc.genreIds))await tags(db,doc._id,doc.genreIds);return {insertedId:doc._id};},name==='films'&&Array.isArray(doc.genreIds)),
   updateOne:(f,d,o)=>update(f,d,o),updateMany:(f,d)=>update(f,d,{},true),
   deleteOne:f=>del(f,false),deleteMany:f=>del(f,true),
   async findOneAndDelete(f){return trans(async db=>{const row=(await select(f,{},null,1,db,true))[0];if(row)await db.execute('DELETE FROM '+table+' WHERE _id=?',[row._id]);return row||null;},true);},
   aggregate(pipeline){
    return {toArray:async()=>{
     let f={},sort=null,limit=null,group=null,project=null,joins=[];
     for(const stage of pipeline){
      if(stage.$match)f=stage.$match;
      if(stage.$sort)sort=stage.$sort;
      if(stage.$limit)limit=stage.$limit;
      if(stage.$group)group=stage.$group;
      if(stage.$lookup)joins.push(stage.$lookup);
      if(stage.$project)project=stage.$project;
     }
     if(group){
      const value=expr=>{
       if(!expr)return 'NULL';
       if(typeof expr==='string'&&expr.startsWith('$'))return identifier(expr.slice(1));
       if(expr.$dateToString)return "DATE_FORMAT(DATE_ADD("+value(expr.$dateToString.date)+",INTERVAL 7 HOUR),'%Y-%m-%d')";
       throw new Error('Unsupported group value');
      };
      const compound=group._id&&typeof group._id==='object'&&!group._id.$dateToString;
      const axes=compound?Object.entries(group._id):[['_id',group._id]];
      const parts=axes.map(([k,x])=>value(x)+' AS '+identifier(k));
      for(const [k,expr] of Object.entries(group).filter(([k])=>k!=='_id')){
       if(expr.$sum===1)parts.push('COUNT(*) AS '+identifier(k));
       else if(expr.$avg)parts.push('AVG('+value(expr.$avg)+') AS '+identifier(k));
       else throw new Error('Unsupported aggregation');
      }
      const v=[],w=where(f,v),key=group._id?(' GROUP BY '+axes.map(([,x])=>value(x)).join(',')):'';
      const [rows]=await pool.execute('SELECT '+parts.join(',')+' FROM '+table+' WHERE '+w+key,v);
      return rows.filter(x=>x.count!==0).map(row=>{
       for(const k of ['n','count','avg'])if(row[k]!=null)row[k]=Number(row[k]);
       if(compound){row._id=Object.fromEntries(axes.map(([k])=>[k,row[k]]));for(const [k] of axes)delete row[k];}
       return row;
      });
     }
     const rows=await select(f,{},sort,limit);
     for(const j of joins){
      if(!tables.includes(j.from)||j.foreignField!=='_id')throw new Error('Unsupported join');
      const ids=[...new Set(rows.map(r=>r[j.localField]).filter(Boolean))];
      const [related]=ids.length?await pool.execute('SELECT _id,'+(j.from==='users'?'name':'title,slug')+' FROM '+identifier(j.from)+' WHERE _id IN ('+ids.map(()=>'?').join(',')+')',ids):[[]];
      const map=new Map(related.map(r=>[r._id,r]));
      for(const row of rows)row[j.as]=map.has(row[j.localField])?[map.get(row[j.localField])]:[];
     }
     return project?rows.map(r=>({_id:r._id,userId:r.userId,name:r.author?.[0]?.name??'Tài khoản đã xóa',text:r.text,createdAt:r.createdAt})):rows;
    }};
   }
  };
 }
 const c=Object.fromEntries(tables.map(n=>[n,bucket(n)]));
 return {db:{collection:n=>c[n]},client:{close:()=>pool.end()},c};
}
module.exports={openSql};
