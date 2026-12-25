'use strict';
const {createHash,randomBytes,randomUUID}=require('node:crypto');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {mkdir,writeFile,rm}=require('node:fs/promises');
const path=require('node:path');
const nodemailer=require('nodemailer');
const Excel=require('exceljs');
const V=require('./views');
const {fold,slug,hash,matches}=require('./db');
const E=V.esc;
const DAY=86400000;
const digest=value=>createHash('sha256').update(value).digest('hex');
const text=(value,n=100)=>typeof value==='string'?value.trim().slice(0,n):'';
const problem=(status,message)=>Object.assign(new Error(message),{status});
const ID='[a-z0-9-]{1,120}';
const cleanUrl=value=>{try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;}catch{}return '';};
const published={isVisible:{$ne:false}};
const genreIds=f=>f.genreIds?.length?f.genreIds:[f.genreId].filter(Boolean);
async function enrich(c,films){
 const [genres,ratings]=await Promise.all([c.genres.find().toArray(),films.length?c.ratings.aggregate([{$match:{filmId:{$in:films.map(f=>f._id)}}},{$group:{_id:'$filmId',avg:{$avg:'$value'}}}]).toArray():[]]);
 const gm=new Map(genres.map(g=>[g._id,g])),rm=new Map(ratings.map(r=>[r._id,r.avg]));
 return films.map(f=>({...f,genre:genreIds(f).map(id=>gm.get(id)?.name).filter(Boolean).join(', ')||'Chưa phân loại',genreSlugs:genreIds(f).map(id=>gm.get(id)?.slug).filter(Boolean),avgRating:rm.get(f._id)||0}));
}
async function sendMail({type,to,link,folder,production}){
 const subject=type==='verify'?'Kích hoạt tài khoản CineHub':'Đặt lại mật khẩu CineHub';
 if(process.env.SMTP_URL){
  await nodemailer.createTransport(process.env.SMTP_URL).sendMail({from:process.env.MAIL_FROM||'CineHub <noreply@cinehub.local>',to,subject,text:subject+'\n'+link+'\nNếu bạn không yêu cầu, hãy bỏ qua.'});
 }else{
  if(production)throw problem(503,'Dịch vụ gửi email chưa được cấu hình.');
  await mkdir(folder,{recursive:true,mode:0o700});
  await writeFile(path.join(folder,Date.now()+'-'+randomUUID()+'.eml'),'To: '+to+'\nSubject: '+subject+'\n\n'+link+'\n',{mode:0o600});
 }
}
async function issueLink(c,user,type,base,folder,production){
 const raw=randomBytes(32).toString('hex');
 const row={_id:digest(raw),userId:user._id,type,expiresAt:new Date(Date.now()+(type==='verify'?24*60:30)*60000)};
 await c.tokens.insertOne(row);
 try{await sendMail({type,to:user.email,link:base+(type==='verify'?'/kich-hoat':'/dat-lai-mat-khau')+'?token='+raw,folder,production});}
 catch(e){await c.tokens.deleteOne({_id:row._id});throw e;}
}
async function consume(c,raw,type){
 if(!/^[a-f0-9]{64}$/.test(raw))throw problem(400,'Liên kết không hợp lệ.');
 const row=await c.tokens.findOneAndDelete({_id:digest(raw),type,expiresAt:{$gt:new Date()}});
 if(!row)throw problem(400,'Liên kết đã hết hạn hoặc đã được sử dụng.');
 return row;
}
async function hls(mp4,id,folder){
 if(!new RegExp('^'+ID+'$').test(id))throw problem(400,'Mã video không hợp lệ.');
 const target=path.join(folder,'hls',id);
 await mkdir(target,{recursive:true});
 try{
 await promisify(execFile)(process.env.FFMPEG_PATH||'ffmpeg',['-nostdin','-loglevel','error','-y','-i',mp4,'-map','0:v:0','-map','0:a:0?','-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-preset','veryfast','-force_key_frames','expr:gte(t,n_forced*4)','-c:a','aac','-f','hls','-hls_time','4','-hls_playlist_type','vod','-hls_flags','independent_segments','-hls_segment_filename',path.join(target,'segment-%05d.ts'),path.join(target,'index.m3u8')],{timeout:15*60000,maxBuffer:65536});
 }catch(e){await rm(target,{recursive:true,force:true});throw problem(422,e.code==='ENOENT'?'Cần cài FFmpeg và thêm vào PATH để tạo HLS.':'Không chuyển được video sang HLS. Hãy thử một tệp MP4 khác.');}
 return '/hls/'+id+'/index.m3u8';
}
async function stats(c,url){
 const iso=(ms)=>new Date(ms).toISOString().slice(0,10);
 const now=Date.now(),from=url.searchParams.get('from')??iso(now-6*DAY),to=url.searchParams.get('to')??iso(now);
 const parse=s=>{if(!/^\d{4}-\d\d-\d\d$/.test(s))throw problem(400,'Ngày thống kê không hợp lệ.');const d=new Date(s+'T00:00:00+07:00');if(!Number.isFinite(d.valueOf())||iso(d.valueOf()+7*3600000)!==s)throw problem(400,'Ngày thống kê không hợp lệ.');return d.valueOf();};
 const start=parse(from),end=parse(to)+DAY,period=end-start;
 if(period<=0||period>366*DAY)throw problem(400,'Chọn khoảng thời gian từ 1 đến 366 ngày.');
 const genre=text(url.searchParams.get('genre')),film=text(url.searchParams.get('film'));
 const [films,genres]=await Promise.all([c.films.find().sort({title:1}).toArray(),c.genres.find().sort({name:1}).toArray()]);
 const fm=new Map(films.map(f=>[f._id,f])), ids=films.filter(f=>(!film||film===f._id)&&(!genre||genreIds(f).includes(genre))).map(f=>f._id);
 const scope={...(film||genre?{filmId:{$in:ids}}:{})};
 const rows=await c.views.aggregate([{$match:{...scope,createdAt:{$gte:new Date(start-period),$lt:new Date(end)}}},{$group:{_id:{film:'$filmId',day:{$dateToString:{date:'$createdAt',format:'%Y-%m-%d',timezone:'Asia/Ho_Chi_Minh'}}},n:{$sum:1}}}]).toArray();
 const days=new Map();for(let step=start;step<end;step+=DAY)days.set(iso(step+7*3600000),0);
 const movies=new Map();let previous=0,total=0;
 for(const row of rows){const {day,film:id}=row._id;if(day<from){previous+=row.n;continue;}total+=row.n;days.set(day,(days.get(day)||0)+row.n);movies.set(id,(movies.get(id)||0)+row.n);}
 const categories=new Map();
 for(const [id,n] of movies)for(const gid of genreIds(fm.get(id)||{})){if(!genre||gid===genre)categories.set(gid,(categories.get(gid)||0)+n);}
 return {from,to,genre,film,films,genres,users:await c.users.countDocuments(),total,previous,days:[...days],top:[...movies].map(([id,n])=>[fm.get(id)?.title||'Phim đã xóa',n]).sort((a,b)=>b[1]-a[1]).slice(0,10),categories:[...categories].map(([id,n])=>[genres.find(g=>g._id===id)?.name||'Đã xóa',n]).sort((a,b)=>b[1]-a[1])};
}
async function exportStats(s){
 const wb=new Excel.Workbook();
 for(const [name,header,data] of [['Tổng hợp',['Từ ngày','Đến ngày','Lượt xem','Kỳ trước'],[[s.from,s.to,s.total,s.previous]]],['Theo ngày',['Ngày','Lượt xem'],s.days],['Top phim',['Phim','Lượt xem'],s.top],['Thể loại',['Thể loại','Lượt xem'],s.categories]]){
  const sheet=wb.addWorksheet(name);sheet.addRow(header).font={bold:true};sheet.addRows(data);sheet.columns.forEach(c=>{c.width=28;});
 }
 return Buffer.from(await wb.xlsx.writeBuffer());
}
module.exports={published,genreIds,enrich,issueLink,consume,cleanUrl,hls,stats,exportStats,problem,ID,text};
