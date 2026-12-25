'use strict';
const {openSql}=require('./mysql-store');
const {randomUUID}=require('node:crypto');
const bcrypt=require('bcryptjs');
const catalog=require('./catalog.json');
const fold=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replaceAll('đ','d');
const slug=s=>fold(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100).replace(/-$/,'');
const hash=password=>bcrypt.hash(password,10);
const matches=(password,value)=>typeof value==='string'&&value.startsWith('$2')?bcrypt.compare(password,value):false;
async function openDb({uri,adminEmail,adminPassword,demoViewer}){
 const {client,db,c}=await openSql({uri});
 try {
 const now=new Date();
 if(!await c.meta.findOne({_id:'cinehub-sample-v1'})){
  for(const [asset,title,name,country,year,summary] of catalog){
   const genreId='genre-'+slug(name),countryId='country-'+slug(country);
   await c.genres.updateOne({_id:genreId},{$setOnInsert:{name,slug:slug(name)}},{upsert:true});
   await c.countries.updateOne({_id:countryId},{$setOnInsert:{name:country,code:slug(country)}},{upsert:true});
   const series=asset==='duong-chan-troi';
   if(!await c.films.findOne({_id:asset}))await c.films.insertOne({_id:asset,slug:asset,title,genreId,genreIds:[genreId],country,countryId,year,summary,asset,type:series?'SERIES':'SINGLE',isVisible:false,createdAt:now,updatedAt:now});
   const list=series?[asset,'mien-gio-cat']:[asset];
   for(const [i,m] of list.entries()){
    await c.episodes.updateOne({filmId:asset,number:i+1},{$setOnInsert:{_id:asset+'-tap-'+(i+1),title:'Tập '+(i+1),asset:m,hlsUrl:'/media/hls/'+m+'/index.m3u8',seconds:14,subtitleUrl:['duong-chan-troi','mien-gio-cat'].includes(m)?'/media/'+m+'.vi.vtt':null}},{upsert:true});
   }
   await c.films.updateOne({_id:asset},{$set:{isVisible:true}});
  }
  await c.meta.updateOne({_id:'cinehub-sample-v1'},{$setOnInsert:{createdAt:now}},{upsert:true});
 }
 if(!await c.users.findOne({role:'admin'})){
  await c.users.insertOne({_id:randomUUID(),name:'Quản trị CineHub',email:adminEmail,passwordHash:await hash(adminPassword),role:'admin',active:true,status:'ACTIVE',createdAt:now});
 }
 if(demoViewer&&!await c.meta.findOne({_id:'cinehub-demo-v1'})){
  await c.users.updateOne({email:'demo@cinehub.local'},{$setOnInsert:{_id:randomUUID(),name:'Người xem demo',passwordHash:await hash('XemPhim!2026'),role:'user',active:true,status:'ACTIVE',createdAt:now}},{upsert:true});
  await c.meta.updateOne({_id:'cinehub-demo-v1'},{$setOnInsert:{createdAt:now}},{upsert:true});
 }
 return {client,db,c};
 }catch(e){await client.close();throw e;}
}
module.exports={openDb,fold,slug,hash,matches,catalog};
