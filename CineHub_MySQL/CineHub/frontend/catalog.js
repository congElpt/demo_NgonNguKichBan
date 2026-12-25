'use strict';
const React=require('react');
const {createRoot}=require('react-dom/client');
const h=React.createElement;
const mount=document.getElementById('catalog-live');
if(mount){
 const initial=new URLSearchParams(location.search);
 const fields=['q','genre','country','year','sort'];
 const choices=[['genre','Thể loại','genres'],['country','Quốc gia','countries'],['year','Năm','years']];
 const sorts=[['','Mới nhất'],['views','Xem nhiều'],['rating','Điểm cao'],['old','Cũ trước'],['name','Tên A–Z']];
 const read=()=>Object.fromEntries(fields.map(k=>[k,new URLSearchParams(location.search).get(k)||'']));
 function App(){
  const [filters,setFilters]=React.useState(read);
  const [data,setData]=React.useState(null),[problem,setProblem]=React.useState('');
  function navigate(params,save=true){
   const args=new URLSearchParams(Object.entries(params).filter(([,v])=>v));
   if(save)history.pushState(null,'','/phim'+(args.size?'?'+args:''));
   setFilters({...params});setProblem('');
  }
  React.useEffect(()=>{
   const update=()=>navigate(read(),false);window.addEventListener('popstate',update);
   return ()=>window.removeEventListener('popstate',update);
  },[]);
  React.useEffect(()=>{
   const ac=new AbortController(),args=new URLSearchParams(Object.entries(filters).filter(([,v])=>v));
   fetch('/api/phim?'+args,{signal:ac.signal}).then(r=>{
    if(!r.ok)throw Error();return r.json();
   }).then(d=>{
    setData(d);
    const fallback=document.getElementById('catalog-ssr');if(fallback)fallback.hidden=true;
   }).catch(e=>{if(e.name!=='AbortError')setProblem('Không cập nhật được danh mục. Thử tải lại trang.');});
   return ()=>ac.abort();
  },[filters]);
  if(!data)return problem?h('p',{role:'alert'},problem):null;
  const select=(name,label,options)=>h('label',{className:'field',key:name},h('span',null,label),h('select',{name,defaultValue:filters[name]},...options.map(([v,k])=>h('option',{key:v,value:v},k))));
  return h(React.Fragment,null,
   h('form',{key:new URLSearchParams(filters).toString(),className:'filters',action:'/phim',onSubmit:e=>{e.preventDefault();navigate(Object.fromEntries(new FormData(e.currentTarget)));}},
    h('label',{className:'field'},h('span',null,'Từ khóa'),h('input',{name:'q',maxLength:80,defaultValue:filters.q,placeholder:'Tên phim, diễn viên, đạo diễn'})),
    ...choices.map(([name,label,k])=>select(name,label,[['','Tất cả'],...data[k]])),
    select('sort','Sắp xếp',sorts),
    h('button',{className:'btn red'},'Lọc phim'),
    h('a',{className:'btn ghost',href:'/phim',onClick:e=>{e.preventDefault();navigate({q:'',genre:'',country:'',year:'',sort:''});}},'Đặt lại')),
   h('p',{className:'muted count',role:'status'},problem||data.films.length+' phim'),
   data.films.length?h('div',{className:'grid'},...data.films.map(f=>h('article',{className:'card',key:f.slug},
     h('a',{className:'cardlink',href:'/phim/'+f.slug},h('div',{className:'card-media'},h('img',{src:f.image,width:960,height:540,alt:'',loading:'lazy'})),h('div',{className:'card-body'},h('h3',null,f.title),h('div',{className:'muted card-meta'},f.year+' · '+f.genre+(f.avgRating?' · ★ '+f.avgRating.toFixed(1):''))))))):h('div',{className:'empty'},'Không tìm thấy phim phù hợp.')
  );
 }
 createRoot(mount).render(h(App));
}
