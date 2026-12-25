'use strict';
const release=require('../package.json').version;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json=v=>JSON.stringify(v).replace(/</g,'\\u003c');
const E=esc;
const link=f=>'/phim/'+E(f.slug)+(f.episodeNumber?'?tap='+Number(f.episodeNumber):'');
const img=f=>f.posterUrl||(f.asset?'/media/'+f.asset+'.jpg':'/poster-mac-dinh.svg');
const movie=f=>f.videoUrl||'/media/'+f.asset+'.mp4';
const absolute=(u,base)=>new URL(u,base).href;
const seconds=f=>f.seconds??(f.asset?14:null);
const ytPage=id=>'https://www.youtube.com/watch?v='+id;
const ytEmbed=id=>'https://www.youtube-nocookie.com/embed/'+id;
const time=n=>n<60?Math.floor(n)+' giây':Math.floor(n/60)+':'+String(Math.floor(n)%60).padStart(2,'0');
const button=(txt,klass='secondary')=>`<button class="btn ${klass}">${txt}</button>`;
const anchor=(href,txt,klass='secondary')=>`<a class="btn ${klass}" href="${E(href)}">${txt}</a>`;
const svg=(k)=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${({search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',play:'<path fill="currentColor" stroke="none" d="M7 4l14 8-14 8z"/>',plus:'<path d="M12 5v14M5 12h14"/>',check:'<path d="m4 12 5 5L20 6"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',chevron:'<path d="m9 6 6 6-6 6"/>',left:'<path d="m15 6-6 6 6 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'})[k]??''}</svg>`;
const date=t=>new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(t));
const tzDate=t=>new Date(t).toISOString().slice(0,10);
const token=c=>`<input type="hidden" name="_csrf" value="${E(c.csrf)}">`;
const form=(c,path,body,cls='')=>`<form method="post" action="${E(path)}" class="${cls}">${token(c)}${body}</form>`;
const opts=(a,v='')=>a.map(([k,n])=>`<option value="${E(k)}"${String(k)===String(v)?' selected':''}>${E(n)}</option>`).join('');
const field=(label,name,val='',attrs='')=>`<label class="field"><span>${label}</span><input name="${name}" value="${E(val)}" ${attrs}></label>`;
const empty=(text='Chưa có dữ liệu.')=>`<div class="empty">${E(text)}</div>`;
const logo=`<a href="/" class="logo" aria-label="CineHub, trang chủ">CINE<span>HUB</span></a>`;
function layout(c,m,body){
 const title=m.title?m.title+' | CineHub':'CineHub | Xem phim trực tuyến';
 const desc=m.desc||'Khám phá phim ngắn trên CineHub. Tìm phim theo thể loại, quốc gia và năm phát hành.';
 const canonical=c.base+(m.canonical||c.path);
 return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${E(title)}</title>
 <meta name="description" content="${E(desc)}"><link rel="canonical" href="${E(canonical)}"><meta name="robots" content="${m.private?'noindex,follow':'index,follow'}">
 <meta property="og:site_name" content="CineHub"><meta property="og:title" content="${E(title)}"><meta property="og:description" content="${E(desc)}"><meta property="og:url" content="${E(canonical)}"><meta property="og:type" content="${m.schema?'video.movie':'website'}">
 ${m.image?`<meta property="og:image" content="${E(absolute(m.image,c.base))}">`:''}
 ${m.schema?`<script type="application/ld+json">${json(m.schema)}</script>`:''}
 <meta name="theme-color" content="#141414"><meta name="csrf-token" content="${E(c.csrf)}">
 <link rel="icon" type="image/svg+xml" href="/mark.svg"><link rel="stylesheet" href="/style.css?v=${release}">${c.path==='/phim'?'<link rel="stylesheet" href="/tailwind.css"><script src="/catalog.js" defer></script>':''}<script ${m.watch?'src="/hls.js" defer></script><script ':''}src="/app.js?v=${release}" defer></script></head>
 <body class="${m.home?'home':''}"><a href="#main" class="skip">Tới nội dung</a><header class="topbar"><div class="top-inner">${logo}
 <nav aria-label="Điều hướng chính"><a href="/" ${c.path==='/'?'aria-current="page"':''}>Trang chủ</a><a href="/phim" ${c.path==='/phim'?'aria-current="page"':''}>Phim</a><a href="/tai-khoan" class="nav-library">Kho của tôi</a></nav><div class="nav-right">
 <form class="header-search" action="/phim" method="get" role="search"><label class="sr" for="head-q">Tìm phim</label><input id="head-q" name="q" placeholder="Tên phim, diễn viên…" maxlength="80"><button aria-label="Tìm phim">${svg('search')}</button></form>
 ${c.user?`<details class="user-menu"><summary aria-label="Menu tài khoản"><span class="avatar">${c.user.avatarUrl?`<img src="${E(c.user.avatarUrl)}" width="30" height="30" alt="">`:E(c.user.name.slice(0,1).toUpperCase())}</span><span class="user-name">${E(c.user.name)}</span></summary><div class="menu-panel"><a href="/tai-khoan">Kho của tôi</a>${c.user.role==='admin'?'<a href="/admin">Quản trị</a>':''}${form(c,'/dang-xuat','<button class="textbutton">Đăng xuất</button>')}</div></details>`:`<a class="btn red login-link" href="/dang-nhap">Đăng nhập</a>`}
 </div></div></header><main id="main" tabindex="-1">${c.flash?`<aside class="flash wrap" role="status">${E(c.flash)}</aside>`:''}${body}</main>
 <footer class="footer wrap">${logo}<div>CineHub là đồ án học phần Ngôn ngữ kịch bản. Các video là phim minh họa của dự án.</div><a href="/phim">Danh mục phim</a></footer></body></html>`;
}
function card(f,{extra='',rank=0}={}){
 return `<article class="card${rank?' ranked':''}">${rank?`<span class="rank" aria-hidden="true">${rank}</span>`:''}<a href="${link(f)}" class="cardlink"><div class="card-media"><img src="${E(img(f))}" alt="" loading="lazy" width="960" height="540"><span class="card-play">${svg('play')}</span></div><div class="card-body"><h3>${E(f.title)}</h3><div class="muted card-meta">${f.year} <span>·</span> ${E(f.genre)} ${f.viewCount?`<span>·</span> ${f.viewCount} lượt xem`:''}</div></div></a>${extra}</article>`;
}
function shelf(title,films,id,{rank=false}={}){
 return `<section class="shelf" aria-labelledby="${id}"><div class="shelf-header"><h2 id="${id}">${title}</h2><div class="shelf-controls"><button type="button" aria-label="Cuộn về trước" data-shelf="-1">${svg('left')}</button><button type="button" aria-label="Cuộn tiếp" data-shelf="1">${svg('chevron')}</button></div></div><div class="shelf-row">${films.map((f,i)=>card(f,{rank:rank?i+1:0})).join('')}</div></section>`;
}
function home(c,films,history){
 const f=films.find(x=>x.slug==='duong-chan-troi')||films[0];
 const rest=[...films].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
 const watched=films.filter(f=>f.viewCount>0).sort((a,b)=>b.viewCount-a.viewCount||b.year-a.year||a.title.localeCompare(b.title,'vi'));
 const popular=(watched.length?watched:films.slice().reverse()).slice(0,6);
 return layout(c,{home:true,image:f?img(f):''},(f?`<section class="hero"><img class="hero-art" src="${E(img(f))}" alt="" width="960" height="540" fetchpriority="high"><div class="hero-inner wrap"><span class="hero-eyebrow"><span class="n-chip">C</span> PHIM NGẮN NỔI BẬT</span><h1>${E(f.title)}</h1>
 <p class="hero-meta"><span>${f.year}</span><span>${E(f.genre)}</span><span>${E(f.country)}</span><span class="quality">HD</span></p><p class="hero-summary">${E(f.summary)}</p>
 <div class="actions">${anchor(link(f)+'?play=1#player',svg('play')+' Phát phim','light')}${anchor(link(f)+'#thong-tin',svg('info')+' Thông tin','glass')}</div></div></section>`:`<div class="wrap page"><h1>CineHub</h1>${empty('Chưa có phim trong danh mục.')}</div>`)+
 `<div class="wrap home-shelves">${history.length?shelf('Tiếp tục xem',history,'continue'):''}${rest.length?shelf('Phim mới trên CineHub',rest,'new'):''}${popular.length?shelf(watched.length?'Phim được xem nhiều':'Phim nên thử',popular,'popular',{rank:watched.length>0}):''}
 ${films.filter(x=>x.genre==='Tài liệu').length?shelf('Phim tài liệu',films.filter(x=>x.genre==='Tài liệu'),'docs'):''}
 </div>`);
}
function listing(c,films,filters,all,genres){
 return layout(c,{title:'Danh mục phim',canonical:'/phim',private:Object.values(filters).some(Boolean)},`<div class="wrap page"><div class="page-title"><p class="kicker">CINEHUB</p><h1>Danh mục phim</h1><p class="muted">Tìm phim theo tên hoặc chọn bộ lọc.</p></div>
 <div id="catalog-live" class="mt-4 w-full"></div><div id="catalog-ssr"><form class="filters" method="get" action="/phim">
 ${field('Từ khóa','q',filters.q,'maxlength="80" placeholder="Tên phim, diễn viên…"')}
 <label class="field"><span>Thể loại</span><select name="genre">${opts([['','Tất cả'],...genres.map(g=>[g.slug,g.name])],filters.genre)}</select></label>
 <label class="field"><span>Quốc gia</span><select name="country">${opts([['','Tất cả'],...[...new Set(all.map(f=>f.country))].sort((a,b)=>a.localeCompare(b,'vi')).map(x=>[x,x])],filters.country)}</select></label>
 <label class="field"><span>Năm</span><select name="year">${opts([['','Tất cả'],...[...new Set(all.map(f=>f.year))].sort((a,b)=>b-a).map(x=>[x,x])],filters.year)}</select></label>
 <label class="field"><span>Sắp xếp</span><select name="sort">${opts([['','Mới trước'],['old','Cũ trước'],['views','Xem nhiều'],['rating','Điểm cao'],['name','Tên A–Z']],filters.sort)}</select></label>${button('Lọc phim','red')}${anchor('/phim','Đặt lại','ghost')}</form>
 <p class="muted count">${films.length} phim${filters.q?' cho “'+E(filters.q)+'”':''}</p><div class="grid">${films.map(f=>card(f)).join('')}</div>${films.length?'':empty('Không tìm thấy phim phù hợp.')}</div></div>`);
}
function watch(c,f,{comments,score,voted,favorite,position,related=[],next,previous,episode,episodes:items=[]}){
 const number=episode?.number, viewLink=link(f), param=number?'?tap='+number:'';
 const media=episode?{...f,...episode,posterUrl:f.posterUrl,asset:episode.asset||'',subtitleUrl:episode.subtitleUrl||''}:null;
 if(media&&!media.posterUrl)media.posterUrl=img(f);
 const chosen=media?.hlsUrl||movie(media||f);
 const description=[f.originalTitle&&`Tên gốc: ${f.originalTitle}`,f.director&&`Đạo diễn: ${f.director}`,f.actors&&`Diễn viên: ${f.actors}`].filter(Boolean);
 const schema=media?{'@context':'https://schema.org','@type':'VideoObject',name:f.title,description:f.summary,thumbnailUrl:[absolute(img(f),c.base)],uploadDate:new Date(f.createdAt).toISOString(),...(media.youtubeId?{embedUrl:ytEmbed(media.youtubeId)}:{contentUrl:absolute(chosen,c.base)}),...(seconds(media)?{duration:'PT'+seconds(media)+'S'}:{}),url:c.base+viewLink}:null;
 const data=`data-progress="${position||0}" data-member="${c.user?'yes':'no'}" data-view="${viewLink}/luot-xem${param}" data-history="${viewLink}/tien-do${param}"`;
 const player=!media?empty('Phim chưa có video.'):media.youtubeId?`<iframe id="film-youtube" ${data} src="${E(ytEmbed(media.youtubeId)+'?enablejsapi=1&playsinline=1&rel=0&origin='+encodeURIComponent(c.base))}" title="Trình phát YouTube: ${E(f.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`:
 `<div class="screen" data-screen><video id="film-video" controls playsinline preload="metadata" poster="${E(img(f))}" ${data} ${media.hlsUrl?`data-hls="${E(media.hlsUrl)}"`:''} aria-label="Trình phát ${E(f.title)}">${!media.hlsUrl?`<source src="${E(chosen)}" type="video/mp4">`:''}${media.subtitleUrl?`<track kind="subtitles" src="${E(media.subtitleUrl)}" srclang="vi" label="Tiếng Việt">`:''}Trình duyệt chưa hỗ trợ trình phát.</video>
 <button class="play-float" type="button" data-play-float aria-label="Phát video" hidden>${svg('play')}</button><div class="player-controls" data-controls hidden><input type="range" class="seek" min="0" max="1000" step="1" value="0" data-seek aria-label="Vị trí phát">
 <div class="play-toolbar"><button type="button" class="btn small ghost" data-play>Phát</button><span data-clock class="play-clock">0:00 / 0:00</span><div class="play-right"><button type="button" class="btn small ghost" data-mute aria-pressed="false">Tiếng</button><label class="rate-control"><span class="sr">Tốc độ phát</span><select data-rate aria-label="Tốc độ phát">${opts([['0.5','0,5×'],['0.75','0,75×'],['1','1×'],['1.25','1,25×'],['1.5','1,5×'],['1.75','1,75×'],['2','2×']],'1')}</select></label>${media.subtitleUrl?'<button type="button" class="btn small ghost" data-captions aria-pressed="false">Phụ đề</button>':''}<button type="button" class="btn small ghost" data-fullscreen aria-label="Toàn màn hình">⛶</button></div></div></div></div>`;
 const ix=items.findIndex(x=>x._id===episode?._id), to=e=>viewLink+'?tap='+e.number+'&play=1#player';
 const ahead=items[ix+1]?to(items[ix+1]):next?link(next)+'?play=1#player':'';
 const before=items[ix-1]?to(items[ix-1]):previous?link(previous)+'?play=1#player':'';
 const episodes=items.length?`<section class="panel"><h2>Danh sách tập</h2><div class="episode-row">${items.map(e=>anchor(to(e),E(e.number+' · '+e.title),e._id===episode?._id?'light':'secondary')).join('')}</div><div class="episode-row">${before?anchor(before,'Tập trước'):''}${ahead?anchor(ahead,'Tập tiếp','light'):''}${ahead&&!media?.youtubeId?`<label class="episode-auto"><input type="checkbox" data-autonext="${E(ahead)}"> Tự phát tập tiếp</label>`:''}</div></section>`:'';
 const interact=c.user?form(c,viewLink+'/yeu-thich',button(favorite?'✓ Đã lưu':'+ Yêu thích'),'inline'):anchor('/dang-nhap','Đăng nhập để lưu');
 return layout(c,{title:f.title+' - Xem phim',desc:f.summary,image:img(f),schema,canonical:viewLink,watch:!!media?.hlsUrl},`<div class="wrap page watch-page"><a href="/phim" class="back">${svg('left')} Danh mục phim</a><h1>${E(f.title)}</h1>${number&&f.type==='SERIES'?`<p class="muted">Đang chọn tập ${number} · ${E(episode.title)}</p>`:''}<div id="player" class="player">${player}</div>${episodes}
 <div class="watch-details" id="thong-tin"><div><p class="hero-meta"><span>${f.year}</span><span>${E(f.genre)}</span><span>${E(f.country)}</span></p><p>${E(f.summary)}</p>${description.map(x=>`<p>${E(x)}</p>`).join('')}<p class="muted">${media&&seconds(media)?'Thời lượng '+time(seconds(media))+' · ':''}${f.viewCount} lượt xem</p>${f.trailerUrl?`<a class="redlink" href="${E(f.trailerUrl)}" target="_blank" rel="noopener noreferrer">Xem trailer</a>`:''}</div><div class="actions">${interact}</div></div>
 <section class="panel"><h2>Đánh giá</h2><p class="score">${score.count?'★ '+E(score.avg.toFixed(1))+'/5 · '+score.count+' đánh giá':'Chưa có đánh giá'}</p>${c.user?form(c,viewLink+'/danh-gia',`<label class="field"><span>Điểm của bạn</span><select name="value" required>${opts([['','Chọn mức điểm'],...[1,2,3,4,5].map(n=>[n,n+' sao'])],voted||'')}</select></label>${button('Lưu đánh giá','red')}`,'inline'):''}</section>
 <section class="panel" id="binh-luan"><h2>Bình luận <span class="muted">(${comments.length})</span></h2>${c.user?form(c,viewLink+'/binh-luan',`<label class="field"><span>Ý kiến của bạn</span><textarea name="text" maxlength="1000" rows="3" required></textarea></label>${button('Gửi bình luận','red')}`):'<p><a class="redlink" href="/dang-nhap">Đăng nhập</a> để bình luận hoặc đánh giá.</p>'}
 <div class="comments">${comments.map(a=>`<article class="comment"><span class="avatar">${E(a.name.slice(0,1).toUpperCase())}</span><div><strong>${E(a.name)}</strong> <small class="muted">${date(a.createdAt)}</small><p>${E(a.text)}</p>${a.userId===c.user?._id?`<details><summary>Sửa bình luận</summary>${form(c,'/binh-luan/'+E(a._id)+'/sua',`<label class="field"><span>Nội dung</span><textarea name="text" maxlength="1000" required>${E(a.text)}</textarea></label>${button('Lưu')}`)}${form(c,'/binh-luan/'+E(a._id)+'/xoa',button('Xóa','danger'),'confirm')}</details>`:''}</div></article>`).join('')}</div></section>${related.length?`<section class="library-section"><h2>Phim cùng thể loại</h2><div class="grid">${related.map(x=>card(x)).join('')}</div></section>`:''}</div>`);
}

function auth(c,signup,error=''){
 const title=signup?'Đăng ký':'Đăng nhập';
 const path=signup?'/dang-ky':'/dang-nhap';
 return layout(c,{title,private:true},`<div class="auth-scene"><section class="auth-card"><h1>${title}</h1>${error?`<p class="error" role="alert">${E(error)}</p>`:''}
 ${form(c,path,(signup?field('Tên hiển thị','name','','required minlength="2" maxlength="50" autocomplete="nickname"'):'')+field('Email','email','','required type="email" maxlength="120" autocomplete="email"')+field('Mật khẩu','password','',`required type="password" minlength="8" maxlength="128" autocomplete="${signup?'new-password':'current-password'}"`)+button(title,'red block'))}
 ${!signup&&c.demoViewer?`<button class="btn secondary block" type="button" data-demo-viewer>Điền tài khoản xem thử</button>`:''}
 ${!signup?'<p><a href="/quen-mat-khau">Quên mật khẩu?</a> · <a href="/gui-lai-kich-hoat">Gửi lại email kích hoạt</a></p>':''}<p>${signup?'Đã có tài khoản? <a class="redlink" href="/dang-nhap">Đăng nhập</a>':'Mới dùng CineHub? <a class="redlink" href="/dang-ky">Đăng ký</a>'}</p></section></div>`);
}
function account(c,favorites,history){
 const hm=h=>`<div class="card-extra"><span class="muted">${h.episodeTitle?E(h.episodeTitle)+' · ':''}${time(h.position)}${seconds(h)?' / '+time(seconds(h)):''}</span>${form(c,'/tai-khoan/lich-su/'+E(h._id)+'/xoa',button('Xóa','ghost small'))}</div>`;
 return layout(c,{title:'Kho của tôi',private:true},`<div class="wrap page"><p class="kicker">TÀI KHOẢN</p><h1>Kho của tôi</h1><p><a href="/tai-khoan/ho-so">Sửa hồ sơ và mật khẩu</a></p><p class="muted">${E(c.user.email)}</p><section class="library-section"><h2>Lịch sử xem</h2><div class="grid">${history.map(f=>card(f,{extra:hm(f)})).join('')}</div>${history.length?'':empty('Bạn chưa xem phim nào.')}</section><section class="library-section"><h2>Phim yêu thích</h2><div class="grid">${favorites.map(f=>card(f,{extra:`<div class="card-extra">${form(c,link(f)+'/yeu-thich',`<input name="from" type="hidden" value="account">${button('Bỏ lưu','ghost small')}`)}</div>`})).join('')}</div>${favorites.length?'':empty('Bạn chưa lưu phim nào.')}</section></div>`);
}
function admin(c,title,body,trustedTitle=false){
 return layout(c,{title:title+' - Quản trị',private:true},`<div class="wrap page admin"><p class="kicker">QUẢN TRỊ</p><h1>${trustedTitle?title:E(title)}</h1><nav class="admin-nav" aria-label="Quản trị"><a href="/admin">Thống kê</a><a href="/admin/phim">Phim</a><a href="/admin/the-loai">Thể loại</a><a href="/admin/quoc-gia">Quốc gia</a><a href="/admin/tai-khoan">Tài khoản</a><a href="/admin/binh-luan">Bình luận</a></nav>${body}</div>`);
}
const table=(cols,rows)=>`<div class="table-wrap"><table><thead><tr>${cols.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
function adminGenres(c,genres,films){
 return admin(c,'Quản lý thể loại',`<section class="panel"><h2>Thể loại mới</h2>${form(c,'/admin/the-loai',field('Tên thể loại','name','','required maxlength="50"')+button('Thêm thể loại','red'),'inline')}</section><section class="panel"><h2>Các thể loại</h2>
 ${table(['Slug','Số phim','Thao tác'],genres.map(g=>[E(g.slug),films.filter(f=>f.genreId===g._id).length,`<div class="actions">${form(c,'/admin/the-loai/'+g._id+'/sua',field('Tên thể loại','name',g.name,'required maxlength="50"')+button('Lưu','small secondary'),'inline')}${form(c,'/admin/the-loai/'+g._id+'/xoa',button('Xóa','small danger'),'confirm')}</div>`]))}</section>`);
}
function adminUsers(c,users,q){
 return admin(c,'Quản lý tài khoản',`<form method="get" class="filters" action="/admin/tai-khoan">${field('Tìm theo tên hoặc email','q',q)}${button('Tìm','red')}</form><section class="panel">${table(['Tài khoản','Vai trò','Trạng thái','Thao tác'],users.map(u=>[`${E(u.name)}<br><span class="muted">${E(u.email)}</span>`,u.role==='admin'?'Quản trị':'Thành viên',u.status==='UNVERIFIED'?'Chưa kích hoạt':u.active?'Hoạt động':'Đã khóa'+(u.lockReason?' · '+E(u.lockReason):''),u._id===c.user._id?'Tài khoản đang dùng':`<div class="actions">${form(c,'/admin/tai-khoan/'+u._id+'/sua',`<label class="field"><span>Vai trò</span><select name="role">${opts([['user','Thành viên'],['admin','Quản trị']],u.role)}</select></label><label class="field"><span>Trạng thái</span><select name="active">${opts([['1','Hoạt động'],['0','Khóa']],u.active?'1':'0')}</select></label>${field('Lý do khóa','reason',u.lockReason,'maxlength="200"')}${button('Lưu','small secondary')}`,'confirm-update')}${form(c,'/admin/tai-khoan/'+u._id+'/xoa',button('Xóa','small danger'),'confirm')}</div>`]))}</section>`);
}
function adminComments(c,rows){
 return admin(c,'Quản lý bình luận',`<section class="panel">${rows.length?table(['Phim','Người viết','Bình luận','Ngày','Thao tác'],rows.map(r=>[r.film[0]?`<a href="${link(r.film[0])}#binh-luan">${E(r.film[0].title)}</a>`:'Phim đã xóa',E(r.author[0]?.name||'Tài khoản đã xóa'),`<span class="comment-cell">${E(r.text)}</span>`,date(r.createdAt),'<div class="actions">'+form(c,'/admin/binh-luan/'+r._id+(r.isHidden?'/hien':'/an'),button(r.isHidden?'Hiện lại':'Ẩn'))+form(c,'/admin/binh-luan/'+r._id+'/xoa',button('Xóa','small danger'),'confirm')+'</div>'])):empty('Chưa có bình luận.')}</section>`);
}
function error(c,status,msg){ return layout(c,{title:String(status),private:true},`<div class="wrap page"><p class="kicker">${status}</p><h1>${E(msg)}</h1>${anchor('/','Về trang chủ','light')}</div>`); }
module.exports={esc,layout,home,listing,watch,auth,account,adminGenres,adminUsers,adminComments,error,tzDate,img,movie,seconds,ytEmbed};
function recover(c,mode,t=''){
 const title={verify:'Gửi lại email kích hoạt',forgot:'Quên mật khẩu',reset:'Đặt lại mật khẩu'}[mode];
 const p={verify:'/gui-lai-kich-hoat',forgot:'/quen-mat-khau',reset:'/dat-lai-mat-khau'}[mode];
 return layout(c,{title,private:true},`<div class="auth-scene"><section class="auth-card"><h1>${title}</h1>${form(c,p,mode==='reset'?`<input type="hidden" name="token" value="${E(t)}">${field('Mật khẩu mới','password','','type="password" required minlength="8" autocomplete="new-password"')}${button('Lưu mật khẩu','red block')}`:field('Email','email','','type="email" required autocomplete="email"')+button('Gửi liên kết','red block'))}<p><a href="/dang-nhap">Quay lại đăng nhập</a></p></section></div>`);
}
function profile(c){
 return layout(c,{title:'Hồ sơ',private:true},`<div class="wrap page"><h1>Hồ sơ của tôi</h1><p><a href="/tai-khoan">Kho của tôi</a></p><div class="edit-grid"><section class="panel"><h2>Thông tin cá nhân</h2><p>${E(c.user.email)}</p>${form(c,'/tai-khoan/ho-so',field('Họ tên','name',c.user.name,'required minlength="2" maxlength="50"')+field('URL ảnh đại diện','avatarUrl',c.user.avatarUrl,'type="url" maxlength="500"')+button('Lưu hồ sơ','red'))}</section><section class="panel"><h2>Đổi mật khẩu</h2>${form(c,'/tai-khoan/mat-khau',field('Mật khẩu hiện tại','current','','type="password" required autocomplete="current-password"')+field('Mật khẩu mới','password','','type="password" required minlength="8" autocomplete="new-password"')+button('Đổi mật khẩu','red'))}</section></div></div>`);
}
function countries(c,rows){
 const inputs=(x={})=>field('Tên nước','name',x.name,'required maxlength="50"')+field('Mã','code',x.code,'maxlength="50"');
 return admin(c,'Quản lý quốc gia',`<section class="panel"><h2>Thêm quốc gia</h2>${form(c,'/admin/quoc-gia',inputs()+button('Thêm','red'),'inline')}</section><section class="panel">${table(['Tên','Mã','Thao tác'],rows.map(x=>[E(x.name),E(x.code),`<div class="actions">${form(c,'/admin/quoc-gia/'+x._id+'/sua',inputs(x)+button('Lưu'),'inline')}${form(c,'/admin/quoc-gia/'+x._id+'/xoa',button('Xóa','danger'),'confirm')}</div>`]))}</section>`);
}
function cineStats(c,s){
 const group=(rows)=>rows.length?table(['Mục','Lượt xem'],rows.map(([n,v])=>[E(n),v])):empty('Chưa có lượt xem trong kỳ này.');
 const href='/admin/thong-ke.xlsx?'+new URLSearchParams({from:s.from,to:s.to,genre:s.genre,film:s.film});
 const days=s.days.length<=31?s.days:s.days.filter((x,i)=>i%Math.ceil(s.days.length/31)===0||i===s.days.length-1);
 return admin(c,'Thống kê lượt xem',`<form class="filters" action="/admin" method="get">${field('Từ ngày','from',s.from,'type="date" required')}${field('Đến ngày','to',s.to,'type="date" required')}<label class="field"><span>Thể loại</span><select name="genre">${opts([['','Tất cả'],...s.genres.map(x=>[x._id,x.name])],s.genre)}</select></label><label class="field"><span>Phim</span><select name="film">${opts([['','Tất cả'],...s.films.map(x=>[x._id,x.title])],s.film)}</select></label>${button('Áp dụng','red')}${anchor(href,'Xuất Excel')}</form>
 <div class="stats"><div><span>Lượt xem trong kỳ</span><strong id="total-views">${s.total}</strong></div><div><span>Lượt xem kỳ trước</span><strong>${s.previous}</strong></div><div><span>Tài khoản</span><strong>${s.users}</strong></div></div>
 <section class="panel"><h2>Lượt xem theo ngày</h2>${days.length<s.days.length?'<p class="muted">Biểu đồ chọn các mốc ngày. Tệp Excel chứa tất cả ngày.</p>':''}<div class="chart">${days.map(([day,n])=>`<div><span>${n}</span><progress value="${n}" max="${Math.max(1,...days.map(x=>x[1]))}" aria-label="${E(day)}"></progress><small>${E(day.slice(5))}</small></div>`).join('')}</div></section><div class="edit-grid"><section class="panel"><h2>10 phim được xem nhiều</h2>${group(s.top)}</section><section class="panel"><h2>Lượt xem theo thể loại</h2>${group(s.categories)}<p class="muted">Một lượt xem có thể thuộc nhiều thể loại nếu phim có nhiều nhãn.</p></section></div>`);
}
function cineFilms(c,films,genres,countries,assets,f=null){
 const id=f?E(f._id):'';
 const formBody=`<div class="edit-grid">${field('Tên phim','title',f?.title,'required maxlength="100"')}${field('Tên gốc','originalTitle',f?.originalTitle,'maxlength="100"')}${field('Slug','slug',f?.slug,'placeholder="Tự tạo từ tên phim" maxlength="100"')}${field('Năm phát hành','year',f?.year,'type="number" required min="1888" max="2100"')}
 <label class="field"><span>Quốc gia</span><select name="countryId" required>${opts([['','Chọn quốc gia'],...countries.map(x=>[x._id,x.name])],f?.countryId)}</select></label><label class="field"><span>Loại phim</span><select name="type">${opts([['SINGLE','Phim lẻ'],['SERIES','Phim bộ']],f?.type||'SINGLE')}</select></label>
 ${field('Đạo diễn','director',f?.director,'maxlength="150"')}${field('Diễn viên','actors',f?.actors,'maxlength="300"')}${field('URL trailer (HTTPS)','trailerUrl',f?.trailerUrl,'type="url" maxlength="500"')}${field('Poster (URL HTTPS hoặc tải tệp)','posterUrl',f?.posterUrl,'maxlength="500"')}
 <label class="field"><span>Tải poster JPG/PNG</span><input type="file" data-file-kind="poster" data-file-target="posterUrl" accept="image/jpeg,image/png"></label>
 <label class="field"><span>Thể loại (có thể chọn nhiều)</span><select data-genres multiple required>${genres.map(x=>`<option value="${E(x._id)}"${(f?.genreIds||[f?.genreId]).includes(x._id)?' selected':''}>${E(x.name)}</option>`).join('')}</select><input name="genreIds" type="hidden" value="${E((f?.genreIds||[f?.genreId]).filter(Boolean).join(','))}"></label></div>
 <label class="field"><span>Tóm tắt</span><textarea name="summary" rows="4" minlength="12" maxlength="2000" required>${E(f?.summary)}</textarea></label>
 ${f?`<label class="episode-auto"><input type="checkbox" name="visible" value="1"${f.isVisible!==false?' checked':''}> Hiển thị trong danh mục</label>`:'<p class="muted">Phim sẽ ở trạng thái ẩn cho đến khi bạn thêm tập và bật hiển thị.</p>'}
 <p class="upload-status" data-upload-status role="status" hidden></p><div class="actions">${button(f?'Lưu phim':'Lưu và thêm tập','red')}${f?anchor('/admin/phim/'+id+'/tap','Quản lý tập'):''}</div>`;
 const rows=films.map(x=>[x.isVisible===false?E(x.title):`<a href="${link(x)}">${E(x.title)}</a>`,E(x.genre),E(x.year),x.isVisible===false?'Đang ẩn':'Đang hiển thị',`<div class="actions">${anchor('/admin/phim/'+x._id+'/sua','Sửa','small secondary')}${anchor('/admin/phim/'+x._id+'/tap','Các tập','small secondary')}${form(c,'/admin/phim/'+x._id+'/xoa',button('Xóa','small danger'),'confirm')}</div>`]);
 return admin(c,f?'Sửa phim':'Quản lý phim',`<section class="panel"><h2>${f?'Thông tin phim':'Thêm phim mới'}</h2>${form(c,f?'/admin/phim/'+id+'/sua':'/admin/phim',formBody,'cine-editor')}</section>${f?'':`<section class="panel"><h2>Danh mục hiện tại</h2>${table(['Phim','Thể loại','Năm','Hiển thị','Thao tác'],rows)}</section>`}`);
}
function adminEpisodes(c,f,episodes,g){
 const target='/admin/phim/'+E(f._id)+'/tap';
 const number=g?.number||(!episodes.length?1:Math.min(9999,Math.max(...episodes.map(x=>x.number))+1));
 const b=`<div class="edit-grid">${field('Số tập','number',number,'required type="number" min="1" max="9999"')}${field('Tên tập','title',g?.title||('Tập '+number),'required maxlength="100"')}${field('Đường dẫn HLS / MP4 HTTPS','videoUrl',g?.hlsUrl?.startsWith('https:')?g.hlsUrl:g?.videoUrl?.startsWith('https:')?g.videoUrl:'','type="url" maxlength="500"')}<label class="field"><span>Hoặc tải MP4 từ máy</span><input type="file" data-file-kind="video" data-file-target="uploadedVideo" accept="video/mp4,.mp4"></label>
 <label class="field"><span>Phụ đề tiếng Việt WebVTT</span><input type="file" data-file-kind="subtitle" data-file-target="subtitleUrl" accept=".vtt,text/vtt"></label></div>
 <input type="hidden" name="uploadedVideo" value=""><input type="hidden" name="subtitleUrl" value="${E(g?.subtitleUrl)}">${g?.subtitleUrl?'<label class="episode-auto"><input type="checkbox" data-clear-field="subtitleUrl"> Bỏ phụ đề đang dùng</label>':''}
 <p class="muted">MP4 được đọc thời lượng tự động và chuyển sang HLS khi lưu. Cần cài FFmpeg để tải MP4 mới.</p>
 <p class="upload-status" data-upload-status role="status" hidden></p>${button(g?'Lưu tập':'Thêm tập','red')}`;
 return admin(c,'Tập phim: '+f.title,`<p>${anchor('/admin/phim/'+f._id+'/sua','Sửa phim')}${g?anchor(target,'Quay lại danh sách'):''}</p><section class="panel"><h2>${g?'Sửa tập':'Thêm tập phim'}</h2>${form(c,g?target+'/'+g._id:target,b,'cine-editor')}</section><section class="panel"><h2>Danh sách tập</h2>${table(['Tập','Tên','Video','Thao tác'],episodes.map(x=>[x.number,E(x.title),x.hlsUrl?'HLS':x.youtubeId?'YouTube':x.videoUrl||x.asset?'MP4':'Chưa có',`<div class="actions">${anchor(target+'/'+x._id,'Sửa','small secondary')}${form(c,target+'/'+x._id+'/xoa',button('Xóa','small danger'),'confirm')}</div>`]))}</section>`);
}
Object.assign(module.exports,{recover,profile,countries,adminEpisodes,dashboard:cineStats,adminFilms:cineFilms});
