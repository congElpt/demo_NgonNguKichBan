'use strict';
const token=document.querySelector('meta[name="csrf-token"]')?.content;
const video=document.querySelector('#film-video');
function post(url,body){
 return fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':token},body:JSON.stringify(body),keepalive:true});
}
if(video){
 let seen=false,pending=false,last=-5,started=false;
 const member=video.dataset.member==='yes', previous=Number(video.dataset.progress);
 const autoPlay=new URLSearchParams(location.search).get('play')==='1';
 const source=video.dataset.hls;
 if(source){
  if(video.canPlayType('application/vnd.apple.mpegurl'))video.src=source;
  else if(window.Hls?.isSupported()){
   const hls=new window.Hls({maxBufferLength:24});
   hls.on(window.Hls.Events.ERROR,(_,data)=>{if(data.fatal){const hint=document.createElement('p');hint.className='error';hint.textContent='Không tải được luồng HLS. Kiểm tra mạng hoặc thử tải lại trang.';video.after(hint);hls.destroy();}});
   hls.loadSource(source);hls.attachMedia(video);
   if(autoPlay)hls.on(window.Hls.Events.MANIFEST_PARSED,()=>video.play().catch(()=>{}));
   window.addEventListener('pagehide', (event)=>{if(!event.persisted)hls.destroy();});
  }
 }
 if(autoPlay&&(!source||video.canPlayType('application/vnd.apple.mpegurl')))video.play().catch(()=>{});
 video.addEventListener('loadedmetadata',()=>{
  if(previous>0&&previous<video.duration-.6)video.currentTime=previous;
 },{once:true});
 video.addEventListener('playing',()=>{
  started=true;
  if(!seen&&!pending){
   pending=true;
   post(video.dataset.view,{}).then(r=>{seen=r.ok;}).catch(()=>{}).finally(()=>{pending=false;});
  }
 });
 function save(force=false){
  if(!started||!member||!Number.isFinite(video.currentTime))return;
  const pos=video.currentTime;
  if(force||Math.abs(pos-last)>=4){
   last=pos;post(video.dataset.history,{position:pos}).then(r=>{if(!r.ok)last=-5;}).catch(()=>{last=-5;});
  }
 }
 video.addEventListener('timeupdate',()=>{if(!video.paused)save();});
 video.addEventListener('pause',()=>save(true));
 video.addEventListener('ended',()=>save(true));
 window.addEventListener('pagehide',()=>{if(Math.abs(last-video.currentTime)>.15)save(true);});
 video.addEventListener('error',()=>{
  const x=document.createElement('p');x.className='error';x.setAttribute('role','alert');x.textContent='Không phát được video. Thử tải lại trang.';video.parentElement.append(x);
 });
}
document.querySelectorAll('[data-shelf]').forEach(b=>b.addEventListener('click',()=>{
 const row=b.closest('.shelf').querySelector('.shelf-row');
 row.scrollBy({left:Number(b.dataset.shelf)*row.clientWidth*.84,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}));
document.querySelectorAll('form.confirm').forEach(f=>f.addEventListener('submit',e=>{
 if(!window.confirm('Bạn có muốn xóa mục này?'))e.preventDefault();
}));

const search=document.querySelector('.header-search');
search?.addEventListener('submit',e=>{
 const input=search.querySelector('input');
 if(matchMedia('(max-width: 450px)').matches&&!input.value.trim()){
  e.preventDefault(); input.focus();
 }
});
const demoFill=document.querySelector('[data-demo-viewer]');
demoFill?.addEventListener('click',()=>{
 const auth=demoFill.parentElement.querySelector('form');
 auth.elements.email.value='demo@cinehub.local';
 auth.elements.password.value='XemPhim!2026';
 auth.querySelector('button').focus();
});
const ytFrame=document.querySelector('#film-youtube');
if(ytFrame){
 let yt,started=false,timer,seen=false,pending=false,last=-5;
 const previous=Number(ytFrame.dataset.progress),member=ytFrame.dataset.member==='yes';
 function saveYouTube(force=false){
  if(!started||!member||!yt?.getCurrentTime)return;
  const now=yt.getCurrentTime();
  if(!Number.isFinite(now))return;
  if(force||Math.abs(last-now)>=4){last=now;post(ytFrame.dataset.history,{position:now}).catch(()=>{});}
 }
 function showYouTubeError(){
  if(document.querySelector('#player .error'))return;
  const status=document.createElement('p');
  status.className='error';
  status.textContent='YouTube không phát được trong trang này. Thử nút Mở trên YouTube.';
  ytFrame.parentElement.append(status);
 }
 window.onYouTubeIframeAPIReady=()=>{
  yt=new window.YT.Player('film-youtube',{events:{
   onReady:e=>{if(new URLSearchParams(location.search).get('play')==='1')e.target.playVideo();},
   onStateChange:e=>{
    const state=e.data,ps=window.YT.PlayerState;
    if(state===ps.PLAYING){
     if(!started&&previous>0&&previous<e.target.getDuration()-1)e.target.seekTo(previous,true);
     started=true;
     if(!seen&&!pending){pending=true;post(ytFrame.dataset.view,{}).then(r=>{seen=r.ok;}).catch(()=>{}).finally(()=>{pending=false;});}
     if(!timer)timer=setInterval(()=>saveYouTube(),4500);
    }else if(state===ps.PAUSED||state===ps.ENDED){clearInterval(timer);timer=null;saveYouTube(true);}
   },
   onError:showYouTubeError
  }});
 };
 const script=document.createElement('script');
 script.src='https://www.youtube.com/iframe_api';
 script.addEventListener('error',showYouTubeError);
 document.head.append(script);
 window.addEventListener('pagehide',()=>saveYouTube(true));
}
const screen=document.querySelector('[data-screen]');
if(screen&&video){
 const controls=screen.querySelector('[data-controls]'),play=screen.querySelector('[data-play]');
 const seek=screen.querySelector('[data-seek]'),time=screen.querySelector('[data-clock]'),float=screen.querySelector('[data-play-float]');
 const mute=screen.querySelector('[data-mute]'),rate=screen.querySelector('[data-rate]'),cc=screen.querySelector('[data-captions]');
 const full=screen.querySelector('[data-fullscreen]'),auto=document.querySelector('[data-autonext]');
 const stamp=t=>{const n=Number.isFinite(t)?Math.floor(t):0;return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
 function sync(){
  play.textContent=video.paused?'Phát':'Dừng';
  play.setAttribute('aria-label',video.paused?'Phát video':'Tạm dừng video');
  float.hidden=!video.paused;
  seek.disabled=!Number.isFinite(video.duration)||video.duration<=0;
  seek.value=seek.disabled?0:Math.round(video.currentTime/video.duration*1000);
  seek.setAttribute('aria-valuetext',stamp(video.currentTime)+' / '+stamp(video.duration));
  time.textContent=stamp(video.currentTime)+' / '+stamp(video.duration);
  mute.textContent=video.muted?'Bật tiếng':'Tắt tiếng';
  mute.setAttribute('aria-label',mute.textContent);
  mute.setAttribute('aria-pressed',String(video.muted));
 }
 function toggle(){if(video.paused)video.play().catch(()=>{});else video.pause();}
 [video,play,float].forEach(x=>x.addEventListener('click',toggle));
 for(const event of ['play','pause','timeupdate','loadedmetadata','volumechange','ended'])video.addEventListener(event,sync);
 seek.addEventListener('input',()=>{if(video.duration>0)video.currentTime=video.duration*Number(seek.value)/1000;});
 mute.addEventListener('click',()=>{video.muted=!video.muted;});
 rate.addEventListener('change',()=>{video.playbackRate=Number(rate.value);});
 cc?.addEventListener('click',()=>{
  const track=video.textTracks[0];if(!track)return;
  track.mode=track.mode==='showing'?'hidden':'showing';
  cc.setAttribute('aria-pressed',String(track.mode==='showing'));
 });
 full.addEventListener('click',()=>{
  if(document.fullscreenElement){document.exitFullscreen().catch(()=>{});return;}
  if(screen.requestFullscreen)screen.requestFullscreen().catch(()=>{});
  else if(video.webkitEnterFullscreen)video.webkitEnterFullscreen();
 });
 if(auto){
  try{auto.checked=localStorage.getItem('rapnha.autonext')==='yes';}catch{}
  auto.addEventListener('change',()=>{try{localStorage.setItem('rapnha.autonext',auto.checked?'yes':'no');}catch{}});
  video.addEventListener('ended',()=>{if(auto.checked)location.assign(auto.dataset.autonext);});
 }
 video.controls=false;controls.hidden=false;sync();
}
const editor=document.querySelector('.film-editor');
if(editor){
 const source=editor.elements.source, panes=[...editor.querySelectorAll('[data-media-mode]')];
 const vf=editor.querySelector('[data-video-file]'),pf=editor.querySelector('[data-poster-file]'),sf=editor.querySelector('[data-subtitle-file]');
 const clearSubtitle=editor.querySelector('[data-remove-subtitles]');
 const status=editor.querySelector('[data-upload-status]'), saveButton=editor.querySelector('.actions button');
 let busy=false;
 function notice(text){status.hidden=false;status.textContent=text;}
 function syncMode(){for(const pane of panes){pane.hidden=pane.dataset.mediaMode!==source.value;pane.disabled=pane.hidden;}}
 source.addEventListener('change',syncMode);syncMode();
 function uploadFile(kind,file){
  return new Promise((resolve,reject)=>{
   const r=new XMLHttpRequest(), label={video:'video',poster:'poster',subtitle:'phụ đề'}[kind];
   r.open('POST','/admin/tai-tep?kind='+kind);
   r.responseType='json';
   r.setRequestHeader('X-CSRF-Token',token);
   r.setRequestHeader('Content-Type',file.type||'application/octet-stream');
   r.upload.onprogress=e=>{if(e.lengthComputable)notice('Đang tải '+label+': '+Math.round(e.loaded/e.total*100)+'%');};
   r.onerror=()=>reject(new Error('Mất kết nối khi tải '+label+'.'));
   r.onload=()=>r.status===201&&r.response?.url?resolve(r.response):reject(new Error(r.response?.error||'Không tải được '+label+'.'));
   r.send(file);
  });
 }
 async function thumbnail(file){
  const src=URL.createObjectURL(file),v=document.createElement('video');
  v.muted=true;v.preload='metadata';
  const wait=(event,ms)=>new Promise((resolve,reject)=>{
   const events=new AbortController();
   const done=(fn,x)=>{events.abort();clearTimeout(t);fn(x);};
   const t=setTimeout(()=>done(reject,new Error('Không đọc được ảnh từ video.')),ms);
   v.addEventListener(event,()=>done(resolve),{once:true,signal:events.signal});
   v.addEventListener('error',()=>done(reject,new Error('Không đọc được ảnh từ video.')),{once:true,signal:events.signal});
  });
  try{
   const loaded=wait('loadedmetadata',4000);v.src=src;await loaded;
   if(!v.videoWidth||v.duration<=0)return null;
   const step=wait('seeked',3500);v.currentTime=Math.min(v.duration*.2,2);await step;
   const canvas=document.createElement('canvas'),ratio=Math.min(1,720/Math.max(v.videoWidth,v.videoHeight));
   canvas.width=Math.max(1,Math.round(v.videoWidth*ratio));canvas.height=Math.max(1,Math.round(v.videoHeight*ratio));
   canvas.getContext('2d').drawImage(v,0,0,canvas.width,canvas.height);
   return await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.87));
  }catch{return null;}
  finally{URL.revokeObjectURL(src);}
 }
 editor.addEventListener('submit',async e=>{
  if(busy){e.preventDefault();return;}
  const file=source.value==='file'?vf.files[0]:null,cover=source.value==='file'?pf.files[0]:null,sub=sf.files[0];
  if(clearSubtitle?.checked&&!sub)editor.elements.subtitleUrl.value='';
  if(!file&&!cover&&!sub)return;
  e.preventDefault();busy=true;saveButton.disabled=true;source.disabled=true;
  try{
   if(file?.size>512*1024*1024||cover?.size>8*1024*1024||sub?.size>1024*1024)throw new Error('Video tối đa 512 MB; poster 8 MB; phụ đề 1 MB.');
   if(cover&&!file&&!editor.elements.uploadedVideo.value)throw new Error('Chọn video MP4 trước khi thêm poster.');
   let poster=cover;
   if(file){
    notice('Đang tải video…');
    const picture=!cover&&(!editor.elements.uploadedPoster.value||editor.elements.uploadedPoster.value==='/poster-mac-dinh.svg')?thumbnail(file):null;
    const uploaded=await uploadFile('video',file);
    editor.elements.uploadedVideo.value=uploaded.url;vf.value='';
    if(picture)poster=await picture;
   }
   if(poster){
    notice('Đang tải poster…');
    editor.elements.uploadedPoster.value=(await uploadFile('poster',poster)).url;pf.value='';
   }
   if(sub){
    notice('Đang tải phụ đề…');
    editor.elements.subtitleUrl.value=(await uploadFile('subtitle',sub)).url;sf.value='';
    if(clearSubtitle)clearSubtitle.checked=false;
   }
   notice('Đang lưu phim…');
   busy=false;saveButton.disabled=false;source.disabled=false;editor.requestSubmit();
  }catch(err){notice(err.message);busy=false;saveButton.disabled=false;source.disabled=false;}
 });
}
document.querySelectorAll('.confirm-update').forEach(form=>form.addEventListener('submit',e=>{
 if(form.elements.active?.value==='0'&&!confirm('Khóa tài khoản và kết thúc các phiên đang mở?'))e.preventDefault();
}));
for(const form of document.querySelectorAll('.cine-editor')){
 const status=form.querySelector('[data-upload-status]'),genres=form.querySelector('[data-genres]');
 let sending=false;
 const chosen=()=>{if(genres)form.elements.genreIds.value=[...genres.selectedOptions].map(o=>o.value).join(',');};
 genres?.addEventListener('change',chosen);chosen();
 const notice=(message,err=false)=>{status.hidden=false;status.textContent=message;status.classList.toggle('error',err);};
 async function upload(input){
  const file=input.files[0];
  if(!file)return;
  const headers={'Content-Type':file.type||'application/octet-stream','X-CSRF-Token':token};
  if(input.dataset.fileKind==='subtitle')headers['Content-Type']='text/vtt';
  const result=await fetch('/admin/tai-tep?kind='+input.dataset.fileKind,{method:'POST',headers,body:file});
  const body=await result.json();
  if(!result.ok)throw Error(body.error||'Không tải được tệp.');
  form.elements[input.dataset.fileTarget].value=body.url;
  input.value='';
 }
 form.querySelectorAll('[data-clear-field]').forEach(x=>x.addEventListener('change',()=>{if(x.checked)form.elements[x.dataset.clearField].value='';}));
 form.addEventListener('submit',async e=>{
  chosen();
  if(sending){e.preventDefault();return;}
  const inputs=[...form.querySelectorAll('[data-file-kind]')].filter(x=>x.files.length);
  if(!inputs.length){if(form.elements.uploadedVideo?.value)notice('Đang lưu và chuyển video sang HLS…');return;}
  e.preventDefault();sending=true;
  const b=form.querySelector('button[type="submit"],button:not([type])');
  if(b)b.disabled=true;
  try{
   for(const x of inputs){notice('Đang tải '+x.files[0].name+'…');await upload(x);}
   notice(form.elements.uploadedVideo?'Đang chuyển video sang HLS…':'Đang lưu thông tin…');
   HTMLFormElement.prototype.submit.call(form);
  }catch(e){notice(e.message,true);sending=false;if(b)b.disabled=false;}
 });
}
