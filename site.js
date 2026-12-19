const $=s=>document.querySelector(s);
const shots=['Golden woodland','Blue flowers beneath the trees','The meadow path','A hilltop fort','Standing stone at sunset','Tower by the sea','Castle in the mist','Castle at dusk'];
const path=i=>document.body.dataset.root+'assets/'+i+'.webp';
const dialog=$('dialog'),menu=$('#menu'),nav=$('nav');
function toggle(open){menu.setAttribute('aria-expanded',open);nav.classList.toggle('open',open)}
menu.onclick=()=>toggle(!nav.classList.contains('open'));
nav.onclick=()=>toggle(false);
let scene=0,photo=0;
const cover=[7,5,6],gallery=[2,3,0,1,4,6,7,5];
function show(i){
 photo=(i+gallery.length)%gallery.length;
 const n=gallery[photo],image=$('dialog img');
 image.src=path(n);image.alt=shots[n];$('dialog span').textContent=shots[n];
 if(!dialog?.open)dialog.showModal();
}
if($("#images"))for(const [i,n] of gallery.slice(0,Number($("#images").dataset.count||6)).entries()){
 const b=document.createElement('button'),im=new Image();
 im.loading='lazy';im.src=path(n);im.alt=shots[n];b.append(im);b.onclick=()=>show(i);$('#images').append(b);
}
if(dialog)$('#close').onclick=()=>dialog.close();
if(dialog)dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
function move(step){
 if(dialog?.open)return show(photo+step);
 scene=(scene+step+cover.length)%cover.length;
 const n=cover[scene];document.getElementById('backdrop').classList.toggle('shift',scene!==0);$('#backdrop').src=path(n);$('#backdrop').alt=$('#caption').textContent=shots[n];
}
document.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>move(Number(b.dataset.dir)));
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')toggle(false);
 if(dialog?.open&&['ArrowLeft','ArrowRight'].includes(e.key))move(e.key==='ArrowLeft'?-1:1);
});
const q=new URLSearchParams(location.search);
for(const a of document.links){
 if(!a.hasAttribute('data-page'))continue;
 const url=new URL(a.href);
 for(const key of ['utm_source','utm_medium','utm_campaign','utm_content']){
  const v=q.get(key);
  if(v&&/^[a-z0-9_-]{1,48}$/i.test(v))url.searchParams.set(key,v);
 }
 a.href=url.href;
}
for(const a of document.querySelectorAll('[data-steam]')){
 const url=new URL(a.href);
 for(const [key,fallback] of Object.entries({source:'thalyn_world',medium:'website',campaign:'demo_preview',content:''})){
  const v=q.get('utm_'+key)||'';
  const value=/^[a-z0-9_-]{1,48}$/i.test(v)?v:fallback;
  url.searchParams.set('utm_'+key,key==='content'?[value,a.dataset.steam].filter(Boolean).join('_'):value);
 }
 a.href=url.href;
}

