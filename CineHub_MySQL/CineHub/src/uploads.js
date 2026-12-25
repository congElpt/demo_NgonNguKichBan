'use strict';
const {createWriteStream}=require('node:fs');
const {mkdir,open,rename,unlink}=require('node:fs/promises');
const {pipeline}=require('node:stream/promises');
const {Transform}=require('node:stream');
const {randomUUID}=require('node:crypto');
const path=require('node:path');
const formats={
 video:{limit:512*1024*1024,types:{'video/mp4':'.mp4','application/octet-stream':'.mp4'}},
 poster:{limit:8*1024*1024,types:{'image/jpeg':'.jpg','image/png':'.png'}},
 subtitle:{limit:1024*1024,types:{'text/vtt':'.vtt','text/plain':'.vtt','application/octet-stream':'.vtt'}}
};
const route=/^\/tep\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.(mp4|jpg|png|vtt)$/;
function fail(status,msg){throw Object.assign(new Error(msg),{status});}
function magic(b,ext){
 if(ext==='.vtt')return b.toString('utf8').trimStart().split(/\s/)[0]==='WEBVTT';
 if(ext==='.mp4')return b.length>=12&&b.subarray(4,8).toString('ascii')==='ftyp';
 if(ext==='.jpg')return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
 return b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
}
// ISO BMFF: read only box headers and the movie header. Skip the media bytes.
async function movieDuration(fh,total){
 async function box(pos,end){
  if(pos+8>end)return null;
  const h=Buffer.alloc(16),r=await fh.read(h,0,Math.min(16,end-pos),pos);
  if(r.bytesRead<8)return null;
  let len=h.readUInt32BE(0),head=8;
  if(len===1){if(r.bytesRead<16)return null;len=Number(h.readBigUInt64BE(8));head=16;}
  else if(len===0)len=end-pos;
  if(!Number.isSafeInteger(len)||len<head||len>end-pos)return null;
  return {type:h.toString('ascii',4,8),start:pos+head,end:pos+len};
 }
 async function find(type,start,end){
  for(let n=0;n<4096&&start<end;n++){
   const a=await box(start,end);if(!a)return null;
   if(a.type===type)return a;
   start=a.end;
  }
  return null;
 }
 const moov=await find('moov',0,total);
 if(!moov)return null;
 const mvhd=await find('mvhd',moov.start,moov.end);
 if(!mvhd)return null;
 const d=Buffer.alloc(32),count=Math.min(d.length,mvhd.end-mvhd.start);
 if(count<20)return null;
 const {bytesRead}=await fh.read(d,0,count,mvhd.start);
 if(d[0]!==0&&d[0]!==1)return null;
 if(d[0]===1&&bytesRead<32)return null;
 const rate=d.readUInt32BE(d[0]===1?20:12);
 const ticks=d[0]===1?Number(d.readBigUInt64BE(24)):d.readUInt32BE(16);
 return rate&&Number.isSafeInteger(ticks)&&ticks>0?ticks/rate:null;
}
async function durationOf(file,total){
 const fh=await open(file,'r');
 try{return await movieDuration(fh,total);}finally{await fh.close();}
}
async function upload(req,{kind,folder,collection,userId}){
 const spec=formats[kind];
 const extension=spec?.types[req.headers['content-type']?.split(';')[0]];
 if(typeof extension!=='string')fail(415,'Chọn đúng định dạng: MP4, JPG/PNG hoặc WebVTT.');
 const length=Number(req.headers['content-length']);
 if(!Number.isSafeInteger(length)||length<=0)fail(400,'Không đọc được dung lượng tệp.');
 if(length>spec.limit)fail(413,'Video tối đa 512 MB; poster 8 MB; phụ đề 1 MB.');
 await mkdir(folder,{recursive:true});
 const id=randomUUID(), name=id+extension, pending=path.join(folder,name+'.part'), dest=path.join(folder,name);
 let total=0, stored=false, duration=null;
 const cap=new Transform({transform(chunk,_,cb){
  total+=chunk.length;
  if(total>spec.limit) return cb(Object.assign(new Error('Tệp vượt dung lượng cho phép.'),{status:413}));
  cb(null,chunk);
 }});
 try{
  await pipeline(req,cap,createWriteStream(pending,{flags:'wx',mode:0o640}));
  if(total!==length)fail(400,'Tệp chưa được tải lên đầy đủ.');
  const fh=await open(pending,'r');
  try{const b=Buffer.alloc(16);const {bytesRead}=await fh.read(b,0,b.length,0);if(!magic(b.subarray(0,bytesRead),extension))fail(415,'Nội dung tệp không khớp định dạng đã chọn.');if(kind==='video')duration=await movieDuration(fh,total);}finally{await fh.close();}
  if(kind==='video'&&(!Number.isFinite(duration)||duration<=0||duration>14400))fail(422,'Không đọc được thời lượng hoặc video dài hơn 4 giờ. Hãy xuất lại MP4.');
  await rename(pending,dest);
  await collection.insertOne({_id:id,kind,extension,size:total,duration,userId,createdAt:new Date()});
  stored=true;
  return {url:'/tep/'+name,duration};
 }finally{
  if(!stored){await unlink(pending).catch(()=>{});await unlink(dest).catch(()=>{});}
 }
}
module.exports={upload,route,durationOf};
