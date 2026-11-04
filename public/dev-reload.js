// Live reload for `npm run dev`. The server only emits dev-hello and dev-reload events in dev mode,
// so outside dev mode these listeners never fire.
const KEY='warpspeed-dev-scroll';

function reload(){
 try{sessionStorage.setItem(KEY,JSON.stringify({url:location.href,y:window.scrollY}));}catch{}
 location.reload();
}
function swapStyles(files){
 const links=[...document.querySelectorAll('link[rel="stylesheet"]')];
 const targets=files.map(f=>links.find(l=>new URL(l.href).pathname==='/'+f));
 if(!targets.length||targets.some(l=>!l))return false;
 for(const link of targets){const u=new URL(link.href);u.searchParams.set('v',Date.now());link.href=u.pathname+u.search;}
 return true;
}
function restoreScroll(){
 let saved;
 try{saved=JSON.parse(sessionStorage.getItem(KEY)||'null');sessionStorage.removeItem(KEY);}catch{return;}
 if(!saved||saved.url!==location.href||!(saved.y>0))return;
 // The app renders after its first state fetch, so retry until the page is tall enough.
 const until=Date.now()+3000;
 const step=()=>{window.scrollTo(0,saved.y);if(Math.abs(window.scrollY-saved.y)>2&&Date.now()<until)requestAnimationFrame(step);};
 requestAnimationFrame(step);
}
// Returns a handler for dev-hello and dev-reload SSE events. A new boot id means the server restarted.
export function devReload(){
 restoreScroll();
 let boot='';
 return e=>{
  let data={};try{data=JSON.parse(e.data);}catch{}
  if(e.type==='dev-hello'){
   if(boot&&data.boot&&boot!==data.boot)return reload();
   boot=data.boot||boot;return;
  }
  if(e.type==='dev-reload'){if(data.css&&swapStyles(data.files||[]))return;reload();}
 };
}
