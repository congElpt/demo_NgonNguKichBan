'use strict';
const http=require('node:http');
const {createReadStream,existsSync}=require('node:fs');
const {stat}=require('node:fs/promises');
const path=require('node:path');
const {randomUUID,randomBytes, timingSafeEqual}=require('node:crypto');
const {openDb,fold,slug,hash,matches,catalog}=require('./db');
const V=require('./views');
const C=require('./cinehub');
const express=require('express');
const jwt=require('jsonwebtoken');
const U=require('./uploads');
const PUBLIC=path.join(__dirname,'..','public');
const assets=new Set(catalog.map(a=>a[0]));
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TTL=8*60*60*1000;
const ctype={'.m3u8':'application/vnd.apple.mpegurl','.ts':'video/mp2t','.mp4':'video/mp4','.jpg':'image/jpeg','.png':'image/png','.vtt':'text/vtt; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const plain=(val,max=100)=>typeof val==='string'?val.trim().slice(0,max):'';
function fail(status,message){throw Object.assign(new Error(message),{status});}
const redirect=(res,url)=>{res.writeHead(303,{'Location':url});res.end();};
const reply=(res,status,body,type='text/html; charset=utf-8')=>{res.writeHead(status,{'Content-Type':type});res.end(body);};
const sendJson=(res,status,obj)=>reply(res,status,JSON.stringify(obj),'application/json; charset=utf-8');
const safeEq=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a,'utf8'),Buffer.from(b,'utf8'));
function httpsUrl(v){
 if(typeof v!=='string'||v.length>500)return '';
 try {const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.hash?u.href:'';}catch{return '';}
}
function youtubeId(raw){
 if(typeof raw!=='string'||raw.length>500)return '';
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
  const parts=u.pathname.split('/').filter(Boolean);
  let id='';
  if(u.hostname==='youtu.be'&&parts.length===1)id=parts[0];
  if(['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname)){
   if(u.pathname==='/watch')id=u.searchParams.get('v')||'';
   else if(parts.length===2&&['shorts','live','embed'].includes(parts[0]))id=parts[1];
  }
  return /^[a-zA-Z0-9_-]{11}$/.test(id)?id:'';
 }catch{return '';}
}
const utcDay=d=>new Date(new Date(d).toISOString().slice(0,10)+'T00:00:00.000Z');
async function body(req){
 const type=(req.headers['content-type']||'').split(';')[0].trim();
 if(!['application/json','application/x-www-form-urlencoded'].includes(type)) fail(415,'Dữ liệu gửi lên không đúng định dạng.');
 const chunks=[];let n=0;
 for await(const chunk of req){n+=chunk.length;if(n>16384)fail(413,'Dữ liệu gửi lên quá dài.');chunks.push(chunk);}
 const raw=Buffer.concat(chunks).toString('utf8');
 if(type!=='application/json')return Object.fromEntries(new URLSearchParams(raw));
 try{const parsed=JSON.parse(raw);if(!parsed||Array.isArray(parsed)||typeof parsed!=='object')throw 0;return parsed;}catch{fail(400,'JSON không hợp lệ.');}
}
async function serve(req,res,p,uploadDir){
 const manifest=/^\/(media\/)?hls\/([a-z0-9-]{1,120})\/(index\.m3u8|segment-[0-9]{5}\.ts)$/.exec(p);
 const uploaded=U.route.exec(p),rel=p.slice(1);
 if(p==='/hls.js'){
  const file=require.resolve('hls.js/dist/hls.min.js');res.setHeader('Content-Type',ctype['.js']);
  if(req.method==='HEAD'){res.end();return true;}
  await new Promise((resolve,reject)=>createReadStream(file).on('error',reject).pipe(res).on('finish',resolve));return true;
 }
 const file=uploaded?path.join(uploadDir,uploaded[1]+'.'+uploaded[2]):manifest&&!manifest[1]?path.join(uploadDir,'hls',manifest[2],manifest[3]):path.join(PUBLIC,rel),ext=path.extname(file);
 if(!uploaded&&!manifest&&!['style.css','app.js','catalog.js','tailwind.css','mark.svg','poster-mac-dinh.svg','media/duong-chan-troi.vi.vtt','media/mien-gio-cat.vi.vtt'].includes(rel)&&!(rel.startsWith('media/')&&assets.has(path.basename(file,ext))&&['.jpg','.mp4'].includes(ext)&&rel===('media/'+path.basename(file))))return false;
 if(!['GET','HEAD'].includes(req.method))fail(405,'Phương thức không được hỗ trợ.');
 let size;
 try{({size}=await stat(file));}catch(e){if(e.code==='ENOENT')fail(404,'Không tìm thấy tệp.');throw e;}
 const headers={'Content-Type':ctype[ext],'Cache-Control':'public, max-age=3600','Content-Length':size};
 let start=0,end=size-1,status=200;
 if(ext==='.mp4'){
  headers['Accept-Ranges']='bytes';
  const r=req.headers.range;
  if(r){
   const m=/^bytes=(\d*)-(\d*)$/.exec(r);
   if(m&&(m[1]||m[2])){
    if(m[1]){start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1;}
    else {start=Math.max(0,size-Number(m[2]));}
   }
   if(!m||!(m[1]||m[2])||start>end||start>=size){res.writeHead(416,{'Content-Range':'bytes */'+size,'Accept-Ranges':'bytes'});res.end();return true;}
   status=206;
   headers['Content-Range']=`bytes ${start}-${end}/${size}`;
   headers['Content-Length']=end-start+1;
  }
 }
 res.writeHead(status,headers);
 if(req.method==='HEAD'){res.end();return true;}
 const rs=createReadStream(file,{start,end});rs.on('error',err=>res.destroy(err));res.on('close',()=>rs.destroy());rs.pipe(res);return true;
}
async function createApp(settings={}){
 const production=settings.production??process.env.NODE_ENV==='production';
 const port=settings.port??Number(process.env.PORT||3000);
 const configured=settings.publicUrl||process.env.PUBLIC_URL;
 const publicUrl=configured?new URL(configured):null;
 if(publicUrl&&(!['http:','https:'].includes(publicUrl.protocol)||publicUrl.username||publicUrl.password||publicUrl.pathname!=='/'||publicUrl.search||publicUrl.hash)) throw new Error('PUBLIC_URL phải là URL gốc http(s).');
 const adminEmail=(settings.adminEmail??process.env.ADMIN_EMAIL??'admin@cinehub.local').toLowerCase();
 const adminPassword=settings.adminPassword??process.env.ADMIN_PASSWORD??'CineHub!2026';
 if(!EMAIL.test(adminEmail)||adminPassword.length<8||Buffer.byteLength(adminPassword)>72)throw new Error('ADMIN_EMAIL hoặc ADMIN_PASSWORD không hợp lệ.');
 if(production&&(!publicUrl||publicUrl.protocol!=='https:'||!process.env.ADMIN_PASSWORD&&!settings.adminPassword||adminPassword==='CineHub!2026'))throw new Error('Môi trường production cần PUBLIC_URL HTTPS và mật khẩu quản trị riêng.');
 const uploadDir=path.resolve(settings.uploadDir||process.env.UPLOAD_DIR||path.join(__dirname,'..','uploads'));
 const mailDir=path.resolve(settings.mailDir||process.env.MAIL_DIR||path.join(__dirname,'..','mail-dev'));
 const authSecret=settings.jwtSecret||process.env.JWT_SECRET||randomBytes(48).toString('hex');
 if(production&&(!settings.jwtSecret&&!process.env.JWT_SECRET||authSecret.length<32))throw new Error('JWT_SECRET cần ít nhất 32 ký tự.');
 const demoViewer=settings.demoViewer??(!production&&process.env.DEMO_VIEWER!=='0');
 const {client,db,c}=await openDb({uri:settings.uri||process.env.MYSQL_URL||'mysql://root@127.0.0.1:3306/cinehub',adminEmail,adminPassword,demoViewer});
 const dummy=await hash(randomUUID());
 const hlsJobs=new Map();
 const sessions=new Map(), attempts=new Map();
 const key=(u,f)=>u+':'+f;
 const base=()=>publicUrl?.origin||`http://localhost:${server.address()?.port||port}`;
 function setCookie(res,sid){
  res.setHeader('Set-Cookie','cinehub_session='+jwt.sign({sid},authSecret,{expiresIn:TTL/1000,algorithm:'HS256',issuer:'cinehub'})+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(TTL/1000)+(production?'; Secure':''));
 }
 function createSession(res,{userId=null,viewer=randomUUID()}={}){
  if(sessions.size>=50000)fail(503,'Máy chủ đang bận, vui lòng thử lại.');
  const sid=randomBytes(32).toString('hex'), data={sid,userId,viewer,csrf:randomBytes(24).toString('hex'),expiry:Date.now()+TTL,flash:''};
  sessions.set(sid,data);setCookie(res,sid);return data;
 }
 const cleaner=setInterval(()=>{const now=Date.now();for(const [id,s] of sessions)if(s.expiry<=now)sessions.delete(id);for(const [id,s] of attempts)if(s.until<=now)attempts.delete(id);},60000).unref();
 async function filmsList(all=false){
  const [films,genres,views]=await Promise.all([
   c.films.find(all?{}:C.published).sort({year:-1,title:1}).toArray(),c.genres.find().sort({name:1}).toArray(),c.views.aggregate([{$group:{_id:'$filmId',n:{$sum:1}}}]).toArray()
  ]);
  const vm=new Map(views.map(v=>[v._id,v.n]));
  return {films:await C.enrich(c,films.map(f=>({...f,viewCount:vm.get(f._id)||0}))),genres};
 }
 const identified=(obj,k)=>typeof obj[k]==='string'?obj[k]:'';
 const watchRedirect=f=>'/phim/'+f.slug;
 const put=(col,k,doc)=>c[col].updateOne({key:k},{$set:doc,$setOnInsert:{_id:randomUUID(),key:k}},{upsert:true});
 function need(ctx,res,role){
  if(!ctx.user){
   if(ctx.path.startsWith('/admin'))fail(403,'Bạn cần đăng nhập bằng tài khoản quản trị.');
   if(ctx.api)fail(401,'Bạn cần đăng nhập.');
   redirect(res,'/dang-nhap');return false;
  }
  if(role==='admin'&&ctx.user.role!=='admin')fail(403,'Bạn không có quyền truy cập trang quản trị.');
  return true;
 }
 function credentialsLimited(req,kind){
  const id=kind+':'+req.socket.remoteAddress;
  const now=Date.now();
  const row=attempts.get(id);
  if(!row||row.until<=now){attempts.set(id,{count:1,until:now+10*60*1000});return;}
  row.count++;
  if(row.count>(kind==='signin'?20:12))fail(429,'Bạn đã thử nhiều lần. Vui lòng thử lại sau.');
 }
 async function run(req,res){
  const url=new URL(req.url,'http://localhost'), p=url.pathname, method=req.method;
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com; style-src 'self'; connect-src 'self' https:; worker-src 'self' blob:; img-src 'self' https:; media-src 'self' https: blob:; frame-src https://www.youtube-nocookie.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  let ctx={base:base(),path:p};
  try{
   if(await serve(req,res,p,uploadDir))return;
   if(!['GET','POST'].includes(method))fail(405,'Phương thức không được hỗ trợ.');
   const get=method==='GET';
   if(get&&p==='/robots.txt')return reply(res,200,'User-agent: *\nAllow: /\nSitemap: '+ctx.base+'/sitemap.xml\n','text/plain; charset=utf-8');
   if(get&&p==='/sitemap.xml'){
    const films=await c.films.find(C.published).sort({slug:1}).toArray(), x=V.esc, abs=x(ctx.base);
    const eps=await c.episodes.find({filmId:{$in:films.map(f=>f._id)}}).sort({number:1}).toArray();
    const first=new Map();for(const ep of eps)if(!first.has(ep.filmId))first.set(ep.filmId,ep);
    const rows=films.map(f=>{
     const ep=first.get(f._id),path=abs+'/phim/'+x(f.slug);
     const source=ep?.hlsUrl||ep?.videoUrl||ep?.asset&&V.movie(ep);
     const dates='<loc>'+path+'</loc><lastmod>'+V.tzDate(f.updatedAt)+'</lastmod>';
     if(!source&&!ep?.youtubeId)return '<url>'+dates+'</url>';
     const content=ep.youtubeId?'<video:player_loc>'+x(V.ytEmbed(ep.youtubeId))+'</video:player_loc>':'<video:content_loc>'+x(new URL(source,ctx.base).href)+'</video:content_loc>';
     return '<url>'+dates+'<video:video><video:thumbnail_loc>'+x(new URL(V.img(f),ctx.base).href)+'</video:thumbnail_loc><video:title>'+x(f.title)+'</video:title><video:description>'+x(f.summary.slice(0,2048))+'</video:description>'+content+'</video:video></url>';
    }).join('');
    return reply(res,200,`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"><url><loc>${abs}/</loc></url><url><loc>${abs}/phim</loc></url>${rows}</urlset>`,'application/xml; charset=utf-8');
   }
   res.setHeader('Cache-Control','private, no-store');
   const cookie=/(?:^|;\s*)cinehub_session=([a-zA-Z0-9_.-]+)(?:;|$)/.exec(req.headers.cookie||'')?.[1];
   let sid;try{if(cookie?.length<1200)sid=jwt.verify(cookie,authSecret,{algorithms:['HS256'],issuer:'cinehub'}).sid;}catch{}
   let session=sessions.get(sid);
   if(session?.expiry<=Date.now()){sessions.delete(sid);session=null;}
   if(!session&&get)session=createSession(res);
   const user=session?.userId?await c.users.findOne({_id:session.userId,active:true},{projection:{passwordHash:0}}):null;
   const uploading=!get&&p==='/admin/tai-tep';
   const api=uploading||!get&&(req.headers['content-type']||'').startsWith('application/json');
   ctx={...ctx,csrf:session?.csrf,user,flash:session?.flash,api,demoViewer};
   if(get&&session)session.flash='';
   const revoke=id=>{for(const [sid,data] of sessions)if(data.userId===id)sessions.delete(sid);};
   const flash=(msg,to)=>{session.flash=msg;return redirect(res,to);};
   const render=(html,status=200)=>reply(res,status,html);
   let fields={};
   if(!get){
    if(!session) fail(403,'Phiên đã hết hạn. Hãy tải lại trang.');
    if(!uploading)fields=await body(req);
    const sent=fields._csrf||req.headers['x-csrf-token'];
    if(typeof sent!=='string'||!/^[a-f0-9]{48}$/.test(sent)||!safeEq(sent,session.csrf))fail(403,'Yêu cầu không hợp lệ. Hãy tải lại trang.');
   }
   if(uploading){
    if(!need(ctx,res,'admin'))return;
    const metadata=await U.upload(req,{kind:url.searchParams.get('kind'),folder:uploadDir,collection:c.uploads,userId:user._id});
    return sendJson(res,201,{ok:true,...metadata});
   }
   if(p==='/'&&get){
    const {films}=await filmsList();
    const hist=user?await c.history.find({userId:user._id,position:{$gt:0}}).sort({updatedAt:-1}).limit(8).toArray():[];
    return render(V.home(ctx,films,hist.map(h=>{const f=films.find(a=>a._id===h.filmId);return f&&(!V.seconds(f)||h.position<V.seconds(f)-1)?f:null;}).filter(Boolean)));
   }
   if((p==='/phim'||p==='/api/phim')&&get){
    const q=plain(url.searchParams.get('q'),80),genre=plain(url.searchParams.get('genre')),country=plain(url.searchParams.get('country'),50),year=plain(url.searchParams.get('year'),4),sort=plain(url.searchParams.get('sort'),16);
    const {films,genres}=await filmsList(), query=fold(q);
    const filtered=films.filter(f=>(!query||fold([f.title,f.originalTitle,f.director,f.actors].join(' ')).includes(query))&&(!genre||f.genreSlugs.includes(genre))&&(!country||f.country===country)&&(!year||String(f.year)===year));
    if(sort==='views')filtered.sort((a,b)=>b.viewCount-a.viewCount||b.year-a.year);
    if(sort==='rating')filtered.sort((a,b)=>b.avgRating-a.avgRating||b.year-a.year);
    if(sort==='old')filtered.sort((a,b)=>a.year-b.year||a.title.localeCompare(b.title,'vi'));
    if(sort==='name')filtered.sort((a,b)=>a.title.localeCompare(b.title,'vi'));
    if(p==='/api/phim')return sendJson(res,200,{films:filtered.map(f=>({slug:f.slug,title:f.title,image:V.img(f),genre:f.genre,year:f.year,avgRating:f.avgRating})),genres:genres.map(g=>[g.slug,g.name]),countries:[...new Set(films.map(f=>f.country))].sort().map(x=>[x,x]),years:[...new Set(films.map(f=>f.year))].sort((a,b)=>b-a).map(x=>[String(x),String(x)])});
    return render(V.listing(ctx,filtered,{q,genre,country,year,sort},films,genres));
   }
   if(p==='/dang-ky'||p==='/dang-nhap'){
    const signup=p==='/dang-ky';
    if(get)return user?redirect(res,'/tai-khoan'):render(V.auth(ctx,signup));
    credentialsLimited(req,signup?'signup':'signin');
    const email=plain(fields.email,120).toLowerCase(), password=identified(fields,'password');
    const authError=(msg,status)=>render(V.auth(ctx,signup,msg),status);
    if(!EMAIL.test(email)||password.length<8||Buffer.byteLength(password)>72)return authError('Kiểm tra email và mật khẩu (từ 8 ký tự, tối đa 72 byte).',400);
    let id,newMember;
    if(signup){
     const name=plain(fields.name,50);
     if(name.length<2)return authError('Tên hiển thị cần ít nhất 2 ký tự.',400);
     id=randomUUID();newMember={_id:id,name,email,passwordHash:await hash(password),role:'user',active:false,status:'UNVERIFIED',createdAt:new Date()};
     try{await c.users.insertOne(newMember);}catch(e){if(e.code==='ER_DUP_ENTRY')return authError('Email này đã được đăng ký.',409);throw e;}
     await C.issueLink(c,newMember,'verify',ctx.base,mailDir,production);
     return flash('Kiểm tra email để kích hoạt tài khoản.','/dang-nhap');
    }else{
     const member=await c.users.findOne({email}), ok=await matches(password,member?.passwordHash||dummy);
     if(member&&ok&&member.status==='UNVERIFIED')return authError('Hãy kích hoạt tài khoản qua email trước khi đăng nhập.',403);
     if(!member||!ok||!member.active)return authError('Email, mật khẩu hoặc trạng thái tài khoản không hợp lệ.',401);
     id=member._id;
    }
    sessions.delete(session.sid);
    const next=createSession(res,{userId:id,viewer:session.viewer});
    next.flash=signup?'Đã tạo tài khoản.':'Đã đăng nhập.';
    return redirect(res,signup?'/phim':'/');
   }
   if(p==='/dang-xuat'&&!get){sessions.delete(session.sid);res.setHeader('Set-Cookie','cinehub_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'+(production?'; Secure':''));return redirect(res,'/');}
   if(p==='/kich-hoat'&&get){
    const row=await C.consume(c,url.searchParams.get('token')||'','verify');
    await c.users.updateOne({_id:row.userId,status:'UNVERIFIED'},{$set:{active:true,status:'ACTIVE'}});
    return flash('Tài khoản đã được kích hoạt.','/dang-nhap');
   }
   if(p==='/quen-mat-khau'||p==='/gui-lai-kich-hoat'){
    const verify=p==='/gui-lai-kich-hoat';
    if(get)return render(V.recover(ctx,verify?'verify':'forgot'));
    credentialsLimited(req,'mail');
    const member=await c.users.findOne({email:plain(fields.email,120).toLowerCase(),...(verify?{status:'UNVERIFIED'}:{active:true})});
    if(member)await C.issueLink(c,member,verify?'verify':'reset',ctx.base,mailDir,production);
    return flash('Nếu tài khoản phù hợp, hệ thống đã gửi liên kết qua email.','/dang-nhap');
   }
   if(p==='/dat-lai-mat-khau'){
    if(get)return render(V.recover(ctx,'reset',plain(url.searchParams.get('token'),64)));
    credentialsLimited(req,'reset');
    const password=identified(fields,'password');
    if(password.length<8||Buffer.byteLength(password)>72)fail(400,'Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte.');
    const row=await C.consume(c,identified(fields,'token'),'reset');
    await c.users.updateOne({_id:row.userId,active:true},{$set:{passwordHash:await hash(password)}});
    await c.tokens.deleteMany({userId:row.userId,type:'reset'});revoke(row.userId);
    return flash('Đã đổi mật khẩu. Hãy đăng nhập lại.','/dang-nhap');
   }
   if(p==='/tai-khoan/ho-so'){
    if(!need(ctx,res))return;
    if(get)return render(V.profile(ctx));
    const name=plain(fields.name,50), avatar=plain(fields.avatarUrl,500);
    if(name.length<2||avatar&&!C.cleanUrl(avatar))fail(400,'Tên cần ít nhất 2 ký tự; ảnh đại diện dùng liên kết HTTPS.');
    await c.users.updateOne({_id:user._id},{$set:{name,avatarUrl:C.cleanUrl(avatar)}});
    return flash('Đã cập nhật hồ sơ.','/tai-khoan/ho-so');
   }
   if(p==='/tai-khoan/mat-khau'&&!get){
    if(!need(ctx,res))return;
    credentialsLimited(req,'password');
    const password=identified(fields,'password'), stored=await c.users.findOne({_id:user._id});
    if(!await matches(identified(fields,'current').slice(0,128),stored?.passwordHash)||password.length<8||Buffer.byteLength(password)>72)fail(400,'Kiểm tra mật khẩu hiện tại và mật khẩu mới (ít nhất 8 ký tự, tối đa 72 byte).');
    await c.users.updateOne({_id:user._id},{$set:{passwordHash:await hash(password)}});
    await c.tokens.deleteMany({userId:user._id,type:'reset'});revoke(user._id);
    return redirect(res,'/dang-nhap');
   }
   if(p==='/tai-khoan'&&get){
    if(!need(ctx,res))return;
    const [{films},favs,history]=await Promise.all([filmsList(),c.favorites.find({userId:user._id}).sort({createdAt:-1}).toArray(),c.history.find({userId:user._id}).sort({updatedAt:-1}).toArray()]);
    const fm=new Map(films.map(f=>[f._id,f]));
    const em=new Map((await c.episodes.find({_id:{$in:history.map(h=>h.episodeId).filter(Boolean)}}).toArray()).map(e=>[e._id,e]));
    return render(V.account(ctx,favs.map(f=>fm.get(f.filmId)).filter(Boolean),history.filter(h=>fm.has(h.filmId)).map(h=>({...fm.get(h.filmId),_id:h._id,position:h.position,episodeNumber:em.get(h.episodeId)?.number,episodeTitle:em.get(h.episodeId)?.title,seconds:em.get(h.episodeId)?.seconds}))));
   }
   const hist=/^\/tai-khoan\/lich-su\/([a-f0-9-]+)\/xoa$/.exec(p);
   if(hist&&!get){if(!need(ctx,res))return;await c.history.deleteOne({_id:hist[1],userId:user._id});return flash('Đã xóa mục lịch sử.','/tai-khoan');}
   const own=/^\/binh-luan\/([a-f0-9-]+)\/(sua|xoa)$/.exec(p);
   if(own&&!get){
    if(!need(ctx,res))return;
    const filter={_id:own[1],userId:user._id,isHidden:{$ne:true}};
    const row=await c.comments.findOne(filter);
    if(!row)fail(404,'Không tìm thấy bình luận của bạn.');
    const film=await c.films.findOne({_id:row.filmId,...C.published});
    if(!film)fail(404,'Không tìm thấy phim.');
    if(own[2]==='xoa')await c.comments.deleteOne(filter);
    else{
     const value=identified(fields,'text').trim();
     if(!value||value.length>1000)fail(400,'Bình luận cần từ 1 đến 1000 ký tự.');
     await c.comments.updateOne(filter,{$set:{text:value,updatedAt:new Date()}});
    }
    return flash(own[2]==='xoa'?'Đã xóa bình luận.':'Đã sửa bình luận.',watchRedirect(film)+'#binh-luan');
   }
   const wm=/^\/phim\/([a-z0-9-]+)(?:\/(binh-luan|danh-gia|yeu-thich|luot-xem|tien-do))?$/.exec(p);
   if(wm){
    const [,fslug,action]=wm, f=await c.films.findOne({slug:fslug,...C.published});
    if(!f)fail(404,'Không tìm thấy phim.');
    const episodes=await c.episodes.find({filmId:f._id}).sort({number:1}).toArray();
    const requested=url.searchParams.get('tap');
    const episode=requested?episodes.find(e=>String(e.number)===requested):episodes[0];
    if(requested&&!episode)fail(404,'Không tìm thấy tập phim.');
    const me=user?key(user._id,f._id):'';
    const hk=user&&episode?key(user._id,episode._id):me;
    if(get&&!action){
     const [g,count,ratings,comments,uRating,favorite,position]=await Promise.all([
      c.genres.findOne({_id:f.genreId}),c.views.countDocuments({filmId:f._id}),
      c.ratings.aggregate([{$match:{filmId:f._id}},{$group:{_id:null,count:{$sum:1},avg:{$avg:'$value'}}}]).toArray(),
      c.comments.aggregate([{$match:{filmId:f._id,isHidden:{$ne:true}}},{$sort:{createdAt:-1}},{$limit:100},{$lookup:{from:'users',localField:'userId',foreignField:'_id',as:'author'}},{$project:{userId:1,name:{$ifNull:[{$first:'$author.name'},'Tài khoản đã xóa']},text:1,createdAt:1}}]).toArray(),
      user?c.ratings.findOne({key:me}):null,user?c.favorites.findOne({key:me}):null,user?c.history.findOne({key:hk}):null
     ]);
     const related=(await c.films.find({genreIds:{$in:C.genreIds(f)},_id:{$ne:f._id},...C.published}).sort({year:-1}).limit(4).toArray()).map(r=>({...r,genre:g?.name||'Chưa phân loại'}));
     const [info]=await C.enrich(c,[f]);
     return render(V.watch(ctx,{...info,viewCount:count},{comments,score:ratings[0]||{count:0,avg:0},voted:uRating?.value,favorite:!!favorite,position:position?.position,related,episode,episodes,next:f.nextId?await c.films.findOne({_id:f.nextId,...C.published}):null,previous:await c.films.findOne({nextId:f._id,...C.published})}));
    }
    if(!get&&action){
     const timestamp=new Date(), target=watchRedirect(f);
     if(action==='luot-xem'){
      if(!episode)fail(404,'Chưa có tập phim.');
      const vk=[user?user._id:session.viewer,episode._id,utcDay(timestamp).toISOString()].join(':');
      try{await c.views.updateOne({key:vk},{$setOnInsert:{_id:randomUUID(),key:vk,filmId:f._id,episodeId:episode._id,createdAt:timestamp}},{upsert:true});}catch(e){if(e.code!=='ER_DUP_ENTRY')throw e;}
      return sendJson(res,200,{ok:true});
     }
     if(!need(ctx,res))return;
     const shared={userId:user._id,filmId:f._id};
     if(action==='tien-do'){
      if(!episode)fail(404,'Chưa có tập phim.');
      const second=fields.position;
      if(typeof second!=='number'||!Number.isFinite(second)||second<0||second>(V.seconds(episode)||14400)+2)fail(400,'Vị trí xem không hợp lệ.');
      await put('history',hk,{...shared,episodeId:episode._id,position:Math.round(Math.min(second,V.seconds(episode)||14400)*10)/10,updatedAt:timestamp});
      return sendJson(res,200,{ok:true});
     }
     if(action==='binh-luan'){
      const msg=identified(fields,'text').trim();
      if(!msg||msg.length>1000)fail(400,'Bình luận cần từ 1 đến 1000 ký tự.');
      await c.comments.insertOne({_id:randomUUID(),...shared,text:msg,createdAt:timestamp});
      return flash('Đã gửi bình luận.',target+'#binh-luan');
     }
     if(action==='danh-gia'){
      const value=Number(fields.value);
      if(!Number.isInteger(value)||value<1||value>5)fail(400,'Chọn điểm từ 1 đến 5.');
      await put('ratings',me,{...shared,value});return flash('Đã lưu đánh giá.',target);
     }
     if(action==='yeu-thich'){
      const deleted=await c.favorites.deleteOne({key:me});
      if(!deleted.deletedCount&&fields.from!=='account')await put('favorites',me,{...shared,createdAt:timestamp});
      return flash(deleted.deletedCount||fields.from==='account'?'Đã bỏ lưu phim.':'Đã lưu phim.',fields.from==='account'?'/tai-khoan':target);
     }
    }
   }
   if(p==='/admin'||p.startsWith('/admin/')){
    if(!need(ctx,res,'admin'))return;
    if((p==='/admin'||p==='/admin/thong-ke.xlsx')&&get){
     const result=await C.stats(c,url);
     if(p.endsWith('.xlsx')){
      res.setHeader('Content-Disposition','attachment; filename="cinehub-luot-xem.xlsx"');
      return reply(res,200,await C.exportStats(result),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
     }
     return render(V.dashboard(ctx,result));
    }
    if(p==='/admin/quoc-gia'&&get)return render(V.countries(ctx,await c.countries.find().sort({name:1}).toArray()));
    const countryOp=/^\/admin\/quoc-gia\/([a-z0-9-]+)\/(sua|xoa)$/.exec(p);
    if(!get&&(p==='/admin/quoc-gia'||countryOp)){
     const id=countryOp?.[1];
     if(id&&!await c.countries.findOne({_id:id}))fail(404,'Không tìm thấy quốc gia.');
     if(countryOp?.[2]==='xoa'){
      if(await c.films.findOne({countryId:id}))fail(409,'Quốc gia đang được sử dụng.');
      await c.countries.deleteOne({_id:id});
      return flash('Đã xóa quốc gia.','/admin/quoc-gia');
     }
     const name=plain(fields.name,50),code=slug(fields.code||name);
     if(!name||!code)fail(400,'Điền tên và mã quốc gia.');
     if(id){
      await c.countries.updateOne({_id:id},{$set:{name,code}});
      await c.films.updateMany({countryId:id},{$set:{country:name}});
     }else await c.countries.insertOne({_id:randomUUID(),name,code});
     return flash('Đã lưu quốc gia.','/admin/quoc-gia');
    }
    const epOp=/^\/admin\/phim\/([a-z0-9-]+)\/tap(?:\/([a-z0-9-]+)(?:\/(xoa))?)?$/.exec(p);
    if(epOp){
     const [,fid,eid,del]=epOp,f=await c.films.findOne({_id:fid});
     if(!f)fail(404,'Không tìm thấy phim.');
     const target='/admin/phim/'+fid+'/tap';
     const current=eid?await c.episodes.findOne({_id:eid,filmId:fid}):null;
     if(eid&&!current)fail(404,'Không tìm thấy tập phim.');
     if(get&&!del)return render(V.adminEpisodes(ctx,f,await c.episodes.find({filmId:fid}).sort({number:1}).toArray(),current));
     if(!get&&del){
      await c.episodes.deleteOne({_id:eid,filmId:fid});await c.history.deleteMany({episodeId:eid});
      if(!await c.episodes.findOne({filmId:fid}))await c.films.updateOne({_id:fid},{$set:{isVisible:false,updatedAt:new Date()}});
      return flash('Đã xóa tập. Dữ liệu lượt xem được giữ lại.',target);
     }
     if(!get&&!del){
      const number=Number(fields.number),title=plain(fields.title,100),raw=identified(fields,'uploadedVideo')||identified(fields,'videoUrl')||current?.videoUrl||'';
      const subtitleUrl=plain(fields.subtitleUrl,200);
      const m=U.route.exec(raw), sm=U.route.exec(subtitleUrl);
      const local=m?await c.uploads.findOne({_id:m[1],kind:'video',extension:'.'+m[2]}):null;
      if(!title||!Number.isInteger(number)||number<1||number>9999||f.type!=='SERIES'&&number!==1)fail(400,'Điền số tập và tên tập hợp lệ. Phim lẻ chỉ có tập 1.');
      if(subtitleUrl&&subtitleUrl!==current?.subtitleUrl&&(!sm||!await c.uploads.findOne({_id:sm[1],kind:'subtitle',extension:'.'+sm[2]})))fail(400,'Phụ đề WebVTT chưa được tải.');
      let videoUrl='',hlsUrl='',duration=null;
      if(local){
       videoUrl=raw;duration=local.duration;
       if(current?.videoUrl===raw&&current.hlsUrl)hlsUrl=current.hlsUrl;
       else{
        if(!hlsJobs.has(local._id))hlsJobs.set(local._id,C.hls(path.join(uploadDir,local._id+local.extension),local._id,uploadDir).finally(()=>hlsJobs.delete(local._id)));
        hlsUrl=await hlsJobs.get(local._id);
       }
      }else if(C.cleanUrl(raw)&&/\.m3u8$/i.test(new URL(raw).pathname))hlsUrl=C.cleanUrl(raw);
      else if(C.cleanUrl(raw))videoUrl=C.cleanUrl(raw);
      else if(current&&!raw){hlsUrl=current.hlsUrl;videoUrl=current.videoUrl;duration=current.seconds;}
      if(!videoUrl&&!hlsUrl&&!current?.asset&&!current?.youtubeId)fail(400,'Chọn tệp MP4 hoặc nhập đường dẫn video HTTPS.');
      const doc={filmId:fid,number,title,subtitleUrl,videoUrl:videoUrl||'',hlsUrl:hlsUrl||'',seconds:duration||null};
      if(raw){doc.asset='';doc.youtubeId='';}
      if(current)await c.episodes.updateOne({_id:current._id,filmId:fid},{$set:doc});
      else await c.episodes.insertOne({_id:randomUUID(),...doc});
      return flash('Đã lưu tập phim. Vào Sửa phim để đưa phim lên danh mục.',target);
     }
    }
    if(p==='/admin/phim'&&get){
     const {films,genres}=await filmsList(true);return render(V.adminFilms(ctx,films,genres,await c.countries.find().sort({name:1}).toArray(),catalog));
    }
    if(p==='/admin/the-loai'&&get){const {films,genres}=await filmsList(true);return render(V.adminGenres(ctx,genres,films));}
    if(p==='/admin/tai-khoan'&&get){
     const q=plain(url.searchParams.get('q'),100);
     const users=await c.users.find({},{projection:{passwordHash:0}}).sort({createdAt:1}).toArray();
     return render(V.adminUsers(ctx,users.filter(u=>fold(u.name+' '+u.email).includes(fold(q))),q));
    }
    if(p==='/admin/binh-luan'&&get){
     const rows=await c.comments.aggregate([{$sort:{createdAt:-1}},{$limit:200},{$lookup:{from:'users',localField:'userId',foreignField:'_id',as:'author'}},{$lookup:{from:'films',localField:'filmId',foreignField:'_id',as:'film'}}]).toArray();
     return render(V.adminComments(ctx,rows));
    }
    const commentOp=/^\/admin\/binh-luan\/([a-f0-9-]+)\/(xoa|an|hien)$/.exec(p);
    if(commentOp&&!get){
     if(commentOp[2]!=='xoa'){
      await c.comments.updateOne({_id:commentOp[1]},{$set:{isHidden:commentOp[2]==='an'}});
      return flash('Đã cập nhật trạng thái bình luận.','/admin/binh-luan');
     }
     const r=await c.comments.deleteOne({_id:commentOp[1]});
     return flash(r.deletedCount?'Đã xóa bình luận.':'Bình luận đã được xóa trước đó.','/admin/binh-luan');
    }
    const filmOp=/^\/admin\/phim\/([a-z0-9-]+)\/(sua|xoa)$/.exec(p);
    if(filmOp&&get&&filmOp[2]==='sua'){
     const [f,genres]=await Promise.all([c.films.findOne({_id:filmOp[1]}),c.genres.find().sort({name:1}).toArray()]);
     if(!f)fail(404,'Không tìm thấy phim.');
     return render(V.adminFilms(ctx,await c.films.find().sort({title:1}).toArray(),genres,await c.countries.find().sort({name:1}).toArray(),catalog,f));
    }
    if(!get&&(p==='/admin/phim'||filmOp)){
     const id=filmOp?.[1],target='/admin/phim';
     if(id&&!await c.films.findOne({_id:id}))fail(404,'Không tìm thấy phim.');
     if(filmOp?.[2]==='xoa'){
      await c.films.deleteOne({_id:id});
      await c.episodes.deleteMany({filmId:id});
      await c.films.updateMany({nextId:id},{$set:{nextId:null}});
      await Promise.all(['comments','ratings','favorites','history','views'].map(n=>c[n].deleteMany({filmId:id})));
      return flash('Đã xóa phim.',target);
     }
     const title=plain(fields.title,100),urlSlug=plain(fields.slug)||slug(title),year=Number(fields.year),summary=plain(fields.summary,2000);
     const country=await c.countries.findOne({_id:plain(fields.countryId,100)});
     const genreIds=[...new Set(identified(fields,'genreIds').split(',').filter(Boolean))];
     const type=plain(fields.type), trailer=plain(fields.trailerUrl,500);
     const posterRaw=plain(fields.posterUrl,500),posterUpload=U.route.exec(posterRaw);
     const poster=posterUpload?await c.uploads.findOne({_id:posterUpload[1],kind:'poster',extension:'.'+posterUpload[2]}):null;
     if(!title||!SLUG.test(urlSlug)||!country||!Number.isInteger(year)||year<1888||year>2100||summary.length<12||!genreIds.length||genreIds.length>16||await c.genres.countDocuments({_id:{$in:genreIds}})!==genreIds.length||!['SINGLE','SERIES'].includes(type))fail(400,'Điền tên phim, năm, quốc gia, thể loại, loại phim và tóm tắt hợp lệ.');
     if(trailer&&!C.cleanUrl(trailer)||posterRaw&&!poster&&!C.cleanUrl(posterRaw)&&posterRaw!=='/poster-mac-dinh.svg')fail(400,'Kiểm tra URL trailer và poster.');
     if(id&&type==='SINGLE'&&await c.episodes.findOne({filmId:id,number:{$ne:1}}))fail(409,'Xóa các tập khác trước khi chuyển sang phim lẻ.');
     const episode=id?await c.episodes.findOne({filmId:id}):null;
     const now=new Date(),doc={title,slug:urlSlug,country:country.name,countryId:country._id,year,summary,genreId:genreIds[0],genreIds,type,originalTitle:plain(fields.originalTitle,100),director:plain(fields.director,150),actors:plain(fields.actors,300),trailerUrl:C.cleanUrl(trailer),updatedAt:now,isVisible:!!episode&&fields.visible==='1'};
     if(posterRaw)doc.posterUrl=poster?posterRaw:C.cleanUrl(posterRaw)||posterRaw;
     if(id){await c.films.updateOne({_id:id},{$set:doc});return flash('Đã cập nhật phim.','/admin/phim');}
     const fid=randomUUID();
     await c.films.insertOne({_id:fid,...doc,posterUrl:doc.posterUrl||'/poster-mac-dinh.svg',createdAt:now});
     return flash('Đã lưu phim ở trạng thái ẩn. Thêm tập phim để tiếp tục.','/admin/phim/'+fid+'/tap');
    }
    const genreOp=/^\/admin\/the-loai\/([a-z0-9-]+)\/(sua|xoa)$/.exec(p);
    if(!get&&(p==='/admin/the-loai'||genreOp)){
     const id=genreOp?.[1],target='/admin/the-loai';
     if(id&&!await c.genres.findOne({_id:id}))fail(404,'Không tìm thấy thể loại.');
     if(genreOp?.[2]==='xoa'){
      if(await c.films.findOne({$or:[{genreId:id},{genreIds:id}]}))return flash('Thể loại đang có phim, chưa thể xóa.',target);
      await c.genres.deleteOne({_id:id});return flash('Đã xóa thể loại.',target);
     }
     const name=plain(fields.name,50),gs=slug(name);
     if(!name||!gs)fail(400,'Tên thể loại không hợp lệ.');
     if(id)await c.genres.updateOne({_id:id},{$set:{name,slug:gs}});
     else await c.genres.insertOne({_id:randomUUID(),name,slug:gs});
     return flash(id?'Đã đổi tên thể loại.':'Đã thêm thể loại.',target);
    }
    const userOp=/^\/admin\/tai-khoan\/([a-f0-9-]+)\/(sua|xoa)$/.exec(p);
    if(userOp&&!get){
     const [,id,action]=userOp;
     if(id===user._id)fail(400,'Không thể thay đổi tài khoản quản trị đang dùng.');
     const target='/admin/tai-khoan';
     if(!await c.users.findOne({_id:id}))fail(404,'Không tìm thấy tài khoản.');
     if(action==='xoa'){
      await c.users.deleteOne({_id:id});
      await c.tokens.deleteMany({userId:id});revoke(id);
      await Promise.all(['comments','ratings','favorites','history'].map(n=>c[n].deleteMany({userId:id})));
      return flash('Đã xóa tài khoản.',target);
     }
     if(!['user','admin'].includes(fields.role)||!['1','0'].includes(fields.active))fail(400,'Thông tin phân quyền không hợp lệ.');
     if(fields.active==='0'&&!plain(fields.reason,200))fail(400,'Nhập lý do khóa tài khoản.');
     await c.users.updateOne({_id:id},{$set:{role:fields.role,active:fields.active==='1',status:fields.active==='1'?'ACTIVE':'LOCKED',lockReason:fields.active==='0'?plain(fields.reason,200):''}});
     if(fields.active==='0'){revoke(id);await c.tokens.deleteMany({userId:id});}
     return flash('Đã cập nhật tài khoản.',target);
    }
   }
   return render(V.error(ctx,404,'Không tìm thấy trang.'),404);
  }catch(e){
   if(res.headersSent){res.destroy();return;}
   const code=e.status||([11000,'ER_DUP_ENTRY'].includes(e.code)?409:500);
   const msg=[11000,'ER_DUP_ENTRY'].includes(e.code)?'Tên, email hoặc đường dẫn đã tồn tại.':code===500?'Máy chủ gặp lỗi. Thử lại sau.':e.message;
   if(code===500)console.error(e);
   if(ctx.api)return sendJson(res,code,{ok:false,error:msg});
   return reply(res,code,V.error(ctx,code,msg));
  }
 }
 const app=express();
 app.disable('x-powered-by');
 app.use((req,res)=>{run(req,res).catch(e=>{console.error(e);res.destroy();});});
 const server=http.createServer(app);
 server.requestTimeout=600000;
 return {server,db,close:async()=>{clearInterval(cleaner);if(server.listening)await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));await client.close();}};
}
if(require.main===module){
 if(existsSync('.env'))process.loadEnvFile('.env');
 createApp().then(({server,close})=>{
  server.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log('CineHub: http://localhost:'+server.address().port));
  process.once('SIGINT',()=>close().then(()=>process.exit(0)));
  process.once('SIGTERM',()=>close().then(()=>process.exit(0)));
 }).catch(e=>{console.error('Không thể khởi động:',e.message);process.exitCode=1;});
}
module.exports={createApp};
