/* The project's code map as a slowly turning cloud: each dot a source file on main, colored by area, raised by how deep
   it sits in the import chain, wired by its imports. A PR lights the files it changes (its footprint) and, through the
   files that import them, everything it can reach (its blast radius). Open PRs together show where they overlap;
   landed PRs together show where your changes have gone. */

export const RADIUS_HOPS=3;
// Neon on a dark stage. The areas worth a color of their own; the long tail stays grey so the cloud stays readable.
export const AREA_COLORS=['#ff2bd6','#00f0ff','#39ff14','#ffe600','#bf5af2','#ff7a1a','#2e8bff','#c8ff00','#ff2e63','#1affc6'];
export const PR_COLORS=['#ff2bd6','#00f0ff','#39ff14','#ffe600','#bf5af2','#ff7a1a','#2e8bff','#ff2e63'];
export const CHANGED='#ff2bd6',REACHED='#00f0ff',SHARED='#ffffff';
export const HEAT=['#00f0ff','#bf5af2','#ff2bd6','#ffffff'];
const GREY='#6b7390';

export function indexMap(map){
 const at=new Map(map.nodes.map((n,i)=>[n.id,i])),uses=map.nodes.map(()=>[]),usedBy=map.nodes.map(()=>[]),line=new Map();
 for(const [a,b,l] of map.edges){const i=at.get(a),j=at.get(b);if(i==null||j==null)continue;uses[i].push(j);usedBy[j].push(i);if(l)line.set(`${i}>${j}`,l);}
 const colorOf=new Map(map.areas.slice(0,AREA_COLORS.length).map((a,k)=>[a.name,AREA_COLORS[k]]));
 return {at,uses,usedBy,line,colorOf};
}
// The map nodes a PR's files land on; files that are not on the map (docs, new files, vendored code) have none.
export const seedsOf=(ix,files)=>[...new Set(files.filter(f=>f.kind==='map').map(f=>ix.at.get(f.node)).filter(i=>i!=null))];
export const kindsOf=files=>{const out={};for(const f of files)(out[f.kind]||(out[f.kind]=[])).push(f);return out;};

/* A PR's footprint, then hop by hop every file that imports something already reached. Each reached file remembers the
   file it imports that pulled it in, so the chain back to the changed file can be shown and checked line by line. */
export function prView(map,ix,files,{radius=true,hops=RADIUS_HOPS}={}){
 const seeds=seedsOf(ix,files),hop=new Map(seeds.map(i=>[i,0])),via=new Map();
 if(radius){let frontier=seeds;for(let h=1;h<=hops&&frontier.length;h++){const next=[];for(const i of frontier)for(const u of ix.usedBy[i])if(!hop.has(u)){hop.set(u,h);via.set(u,i);next.push(u);}frontier=next;}}
 const areas=new Map();
 for(const [i,h] of hop){const a=map.nodes[i].area,row=areas.get(a)||{name:a,changed:0,reached:0};if(h===0)row.changed++;else row.reached++;areas.set(a,row);}
 return {hop,via,seeds,changed:seeds.length,reached:hop.size-seeds.length,kinds:kindsOf(files),areas:[...areas.values()].sort((a,b)=>b.changed-a.changed||b.reached-a.reached)};
}
// From a reached file back to the changed file it depends on: [reached, ..., changed].
export function chainOf(view,i){const out=[i];while(view.via.has(out[out.length-1])&&out.length<12)out.push(view.via.get(out[out.length-1]));return out;}

// Where open PRs change the same files: those merge in an order that matters, or conflict once one lands.
export function overlapView(map,ix,prs){
 const by=new Map();
 prs.forEach((pr,k)=>{for(const i of seedsOf(ix,pr.files)){if(!by.has(i))by.set(i,[]);by.get(i).push(k);}});
 const pairs=new Map();
 for(const [i,ks] of by)if(ks.length>1)for(let a=0;a<ks.length;a++)for(let b=a+1;b<ks.length;b++){const key=`${ks[a]}:${ks[b]}`,row=pairs.get(key)||{prs:[ks[a],ks[b]],nodes:[]};row.nodes.push(i);pairs.set(key,row);}
 return {by,shared:[...by.values()].filter(ks=>ks.length>1).length,pairs:[...pairs.values()].sort((a,b)=>b.nodes.length-a.nodes.length)};
}
// Landed PRs together: how many of them changed each file, and which areas took the most of your changes.
export function heatView(map,ix,prs){
 const by=new Map();
 prs.forEach((pr,k)=>{for(const i of seedsOf(ix,pr.files)){if(!by.has(i))by.set(i,[]);by.get(i).push(k);}});
 const areas=new Map();for(const [i,ks] of by){const a=map.nodes[i].area,row=areas.get(a)||{name:a,files:0,changes:0};row.files++;row.changes+=ks.length;areas.set(a,row);}
 return {by,files:by.size,top:[...by].sort((a,b)=>b[1].length-a[1].length||map.nodes[b[0]].usedBy-map.nodes[a[0]].usedBy).slice(0,10),areas:[...areas.values()].sort((a,b)=>b.changes-a.changes)};
}
export const heatColor=n=>HEAT[Math.min(HEAT.length-1,n>=5?3:n-1)];

/* Tests are told apart by where they live and how they are named, the conventions the common test runners use. A test
   reaches every file it imports, directly or through other files. That is import reach, not line coverage: a test that
   starts the program as a separate process imports nothing, so what it exercises does not show here. */
export const TESTED='#39ff14',E2E_ONLY='#ffe600',UNTESTED='#ff2e63',TEST_FILE='#8b93b8';
export const isTest=p=>/(?:^|\/)(?:tests?|__tests__|spec|e2e|testing)\//i.test(p)||/\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(p)||/_test\.(?:go|py)$/i.test(p)||/(?:^|\/)test_[^/]+\.py$/i.test(p)||/(?:^|\/)conftest\.py$/i.test(p);
export const isE2E=p=>/(?:^|\/)e2e(?:\/|[-_.])/i.test(p);
const reachCache=new WeakMap();
export function testReach(map,ix){
 if(reachCache.has(map))return reachCache.get(map);
 const test=new Uint8Array(map.nodes.length),by=new Map(),e2e=new Set(),unit=new Set(),any=new Set();
 map.nodes.forEach((d,i)=>{if(isTest(d.id))test[i]=isE2E(d.id)?2:1;});
 for(let t=0;t<map.nodes.length;t++){if(!test[t])continue;const seen=new Set([t]),stack=[t];
  while(stack.length){const i=stack.pop();for(const j of ix.uses[i])if(!seen.has(j)){seen.add(j);stack.push(j);}}
  for(const j of seen){if(test[j])continue;any.add(j);(test[t]===2?e2e:unit).add(j);by.set(j,(by.get(j)||0)+1);}}
 const out={test,any,e2e,unit,by};reachCache.set(map,out);return out;
}
// Which source files no test reaches, the most imported first since a break there spreads furthest.
export function coverageView(map,ix){
 const r=testReach(map,ix),areas=new Map(),gaps=[];let source=0,unit=0,e2eOnly=0,tests=0;
 map.nodes.forEach((d,i)=>{
  if(r.test[i]){tests++;return;}source++;
  const row=areas.get(d.area)||{name:d.area,files:0,untested:0};row.files++;
  if(!r.any.has(i)){row.untested++;gaps.push(i);}else if(r.unit.has(i))unit++;else e2eOnly++;
  areas.set(d.area,row);});
 gaps.sort((a,b)=>ix.usedBy[b].length-ix.usedBy[a].length||map.nodes[b].lines-map.nodes[a].lines);
 return {source,tests,reached:source-gaps.length,unit,e2eOnly,gaps,areas:[...areas.values()].filter(a=>a.untested).sort((a,b)=>b.untested-a.untested)};
}
// The tests that import a PR's changed files, directly or through other files: the ones worth running for it.
export function testsFor(map,ix,view){
 const r=testReach(map,ix),out=[];
 for(const [i,h] of view.hop)if(r.test[i])out.push(i);
 const untested=view.seeds.filter(i=>!r.test[i]&&!r.any.has(i));
 return {tests:out.sort((a,b)=>view.hop.get(a)-view.hop.get(b)||(r.test[b]-r.test[a])),e2e:out.filter(i=>r.test[i]===2).length,untested,
  sourceSeeds:view.seeds.filter(i=>!r.test[i])};
}

/* Churn: commits that touched each file on the default branch in the window. Hot files sit in the top tenth of what
   changed; the hottest in the top hundredth. Hot files no test reaches are where a quiet break is most likely. */
export const CHURN=['#2e8bff','#bf5af2','#ff2bd6','#ffffff'];
// The hottest level is white on the dark map; on the light side panel its badge needs a color that shows.
export const CHURN_BADGE=['#2e8bff','#bf5af2','#ff2bd6','#ff2e63'];
export function churnView(map,ix,churn){
 // On a map drawn by folder, a file's commits count toward the folder that holds it.
 const by=new Map(),placed=new Set(),nodeOf=p=>{if(ix.at.has(p))return ix.at.get(p);if(map.grain!=='folder')return null;for(let k=p.lastIndexOf('/');k>0;k=p.lastIndexOf('/',k-1))if(ix.at.has(p.slice(0,k)))return ix.at.get(p.slice(0,k));return null;};
 for(const [p,c] of Object.entries(churn.files)){const i=nodeOf(p);if(i==null)continue;placed.add(p);const o=by.get(i);by.set(i,o?[o[0]+c[0],Math.max(o[1],c[1])]:c);}
 const counts=[...by.values()].map(c=>c[0]).sort((a,b)=>b-a),q=f=>counts[Math.max(0,Math.floor(counts.length*f)-1)]||Infinity;
 const cut=[q(0.01),q(0.1),q(0.35)],level=c=>c>=cut[0]?3:c>=cut[1]?2:c>=cut[2]?1:0;
 const r=testReach(map,ix),areas=new Map();
 for(const [i,c] of by){const a=map.nodes[i].area,row=areas.get(a)||{name:a,files:0,commits:0};row.files++;row.commits+=c[0];areas.set(a,row);}
 const rank=[...by].sort((a,b)=>b[1][0]-a[1][0]||ix.usedBy[b[0]].length-ix.usedBy[a[0]].length);
 return {by,cut,level,touched:by.size,top:rank.slice(0,12),
  risky:rank.filter(([i])=>!r.test[i]&&!r.any.has(i)).slice(0,10),
  elsewhere:Object.entries(churn.files).filter(([p])=>!placed.has(p)).sort((a,b)=>b[1][0]-a[1][0]).slice(0,8),
  areas:[...areas.values()].sort((a,b)=>b.commits-a.commits)};
}

const hexA=(hex,a)=>{const n=parseInt(hex.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;};
let stage=null;
/* One canvas lives across Pulsar's re-renders: each render leaves an empty host, and mounting moves the same canvas into
   it, so the cloud keeps turning instead of restarting every time the page updates. */
export function mountCodeMap(host,{map,ix,prs=[],view='main',pr=null,radius=true,pick=null,churn=null,onPick}){
 if(!host||!map)return;
 if(!stage||stage.map!==map)stage=createStage(map,ix||indexMap(map));
 const key=JSON.stringify([view,pr?.id,radius,pick,prs.map(p=>p.id),churn?.days,churn?.last]);
 Object.assign(stage,{prs,view,pr,radius,churn,onPick,pickIndex:pick!=null?stage.ix.at.get(pick)??-1:-1});
 if(stage.key!==key){stage.key=key;stage.recolor();}
 host.appendChild(stage.wrap);stage.resize();stage.wake();
}
function createStage(map,ix){
 const wrap=document.createElement('div');wrap.className='codemap-canvas';
 const canvas=document.createElement('canvas'),tip=document.createElement('div');tip.className='codemap-tip';tip.hidden=true;
 wrap.append(canvas,tip);
 const ctx=canvas.getContext('2d'),n=map.nodes.length;
 const X=new Float32Array(n),Y=new Float32Array(n),Z=new Float32Array(n),S=new Float32Array(n),R=new Float32Array(n);
 map.nodes.forEach((d,i)=>{R[i]=Math.min(5.5,1.1+Math.sqrt(d.usedBy||0)*0.32);});
 const st={map,wrap,ix,prs:[],view:'main',pr:null,radius:true,onPick:null,pickIndex:-1,angle:0.6,tilt:0.32,zoom:1,drag:null,hover:-1,idleUntil:0,raf:0,
  fill:new Array(n),alpha:new Float32Array(n),lit:new Uint8Array(n),order:Uint32Array.from({length:n},(_,i)=>i),edgeTone:REACHED};
 const W=()=>canvas.clientWidth,H=()=>canvas.clientHeight;
 st.resize=()=>{const dpr=Math.min(2,window.devicePixelRatio||1),w=wrap.clientWidth||900,h=Math.max(420,Math.min(680,Math.round(w*0.56)));
  canvas.style.height=`${h}px`;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);st.wake();};
 /* Colors follow the view: by area on main; a PR's footprint in magenta and its radius in cyan fading with distance;
    each open PR its own color with shared files white; landed PRs as heat, hotter where more of them landed. Everything
    else drops back to a faint grey. */
 st.recolor=()=>{
  st.lit.fill(0);
  const dim=i=>{st.fill[i]=GREY;st.alpha[i]=0.09;};
  if(st.view==='pr'&&st.pr){const v=prView(map,ix,st.pr.files,{radius:st.radius});st.edgeTone=REACHED;
   for(let i=0;i<n;i++){const h=v.hop.get(i);if(h===0){st.fill[i]=CHANGED;st.alpha[i]=1;st.lit[i]=2;}else if(h!=null){st.fill[i]=REACHED;st.alpha[i]=Math.max(0.3,0.95-h*0.2);st.lit[i]=1;}else dim(i);}}
  else if(st.view==='open'&&st.prs.length){const o=overlapView(map,ix,st.prs);st.edgeTone=SHARED;
   for(let i=0;i<n;i++){const ks=o.by.get(i);if(!ks)dim(i);else if(ks.length>1){st.fill[i]=SHARED;st.alpha[i]=1;st.lit[i]=2;}else{st.fill[i]=PR_COLORS[ks[0]%PR_COLORS.length];st.alpha[i]=0.95;st.lit[i]=2;}}}
  else if(st.view==='landed'&&st.prs.length){const v=heatView(map,ix,st.prs);st.edgeTone=HEAT[1];
   for(let i=0;i<n;i++){const ks=v.by.get(i);if(!ks)dim(i);else{st.fill[i]=heatColor(ks.length);st.alpha[i]=1;st.lit[i]=2;}}}
  else if(st.view==='tests'){const r=testReach(map,ix);st.edgeTone=UNTESTED;
   for(let i=0;i<n;i++){if(r.test[i]){st.fill[i]=TEST_FILE;st.alpha[i]=0.18;}else if(!r.any.has(i)){st.fill[i]=UNTESTED;st.alpha[i]=1;st.lit[i]=1;}else if(r.unit.has(i)){st.fill[i]=TESTED;st.alpha[i]=0.22;}else{st.fill[i]=E2E_ONLY;st.alpha[i]=0.8;st.lit[i]=1;}}}
  else if(st.view==='churn'&&st.churn){const v=churnView(map,ix,st.churn);st.edgeTone=CHURN[2];
   for(let i=0;i<n;i++){const c=v.by.get(i);if(!c)dim(i);else{const l=v.level(c[0]);st.fill[i]=CHURN[l];st.alpha[i]=[0.35,0.7,0.95,1][l];st.lit[i]=l===3?2:1;}}}
  else for(let i=0;i<n;i++){const c=ix.colorOf.get(map.nodes[i].area);st.fill[i]=c||GREY;st.alpha[i]=c?0.55:0.3;}
  const p=st.pickIndex;
  if(p>=0){const near=new Set([p,...ix.uses[p],...ix.usedBy[p]]);for(let i=0;i<n;i++){if(near.has(i)){st.alpha[i]=1;st.lit[i]=Math.max(st.lit[i],1);if(st.fill[i]===GREY)st.fill[i]='#e2e8f0';}else st.alpha[i]=Math.min(st.alpha[i],0.07);}}
  st.wake();};
 const project=()=>{const ca=Math.cos(st.angle),sa=Math.sin(st.angle),ct=Math.cos(st.tilt),stt=Math.sin(st.tilt),w=W(),h=H(),s=Math.min(w,h)*0.42*st.zoom;
  for(let i=0;i<n;i++){const d=map.nodes[i],x=d.x*ca-d.z*sa,z0=d.x*sa+d.z*ca,y=d.y*ct-z0*stt,z=d.y*stt+z0*ct,p=2.6/(2.6+z);X[i]=w/2+x*s*p;Y[i]=h/2-y*s*p;Z[i]=z;S[i]=p;}};
 const draw=()=>{const w=W(),h=H();ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,w,h);project();
  const focus=st.pickIndex>=0||st.view!=='main';
  if(!focus){ctx.lineWidth=0.5;ctx.strokeStyle='rgba(120,140,200,0.05)';ctx.beginPath();
   for(const [a,b] of map.edges){const i=ix.at.get(a),j=ix.at.get(b);ctx.moveTo(X[i],Y[i]);ctx.lineTo(X[j],Y[j]);}ctx.stroke();}
  else{let lit=0;ctx.lineWidth=0.8;ctx.beginPath();
   for(const [a,b] of map.edges){const i=ix.at.get(a),j=ix.at.get(b);if(st.lit[i]&&st.lit[j]&&(st.view==='pr'||st.pickIndex>=0)){lit++;ctx.moveTo(X[i],Y[i]);ctx.lineTo(X[j],Y[j]);}}
   // Thousands of lit imports would merge into one solid blot, so each line gets fainter as more are lit.
   ctx.strokeStyle=hexA(st.pickIndex>=0?'#e2e8f0':st.edgeTone,Math.max(0.05,Math.min(0.45,6/Math.sqrt(lit||1))));ctx.stroke();}
  st.order.sort((a,b)=>Z[b]-Z[a]);
  ctx.globalCompositeOperation='lighter';
  for(const i of st.order){const big=st.lit[i]===2,r=(big?Math.max(3.6,R[i]*1.8):R[i])*S[i]*(i===st.hover||i===st.pickIndex?1.8:1);
   // Additive glow piles up in dense areas, so the halo is kept faint unless the dot is one the view is about.
   if(st.alpha[i]>0.3){ctx.fillStyle=hexA(st.fill[i],big?0.2:0.035);ctx.beginPath();ctx.arc(X[i],Y[i],r*(big?3:2.2),0,6.2832);ctx.fill();}
   ctx.fillStyle=hexA(st.fill[i],st.alpha[i]);ctx.beginPath();ctx.arc(X[i],Y[i],r,0,6.2832);ctx.fill();}
  ctx.globalCompositeOperation='source-over';
  for(const i of [st.hover,st.pickIndex])if(i>=0){ctx.strokeStyle='#fff';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(X[i],Y[i],R[i]*S[i]*1.8+3,0,6.2832);ctx.stroke();}};
 let last=0;
 const loop=t=>{st.raf=0;if(!wrap.isConnected||document.hidden)return;
  if(t-last>=30){if(!st.drag&&t>st.idleUntil)st.angle+=0.0032;draw();last=t;}
  st.raf=requestAnimationFrame(loop);};
 st.wake=()=>{if(!st.raf&&wrap.isConnected)st.raf=requestAnimationFrame(loop);};
 const nearest=(mx,my)=>{let best=-1,bd=100;for(let i=0;i<n;i++){if(st.alpha[i]<0.12&&!st.lit[i])continue;const dx=X[i]-mx,dy=Y[i]-my,d=dx*dx+dy*dy;if(d<bd){bd=d;best=i;}}return best;};
 const tipFor=i=>{const d=map.nodes[i],by=st.prs.filter(p=>seedsOf(ix,p.files).includes(i)).map(p=>`#${p.number}`),c=st.view==='churn'&&st.churn?.files[d.id],r=st.view==='tests'&&testReach(map,ix);
  return `<b>${esc(d.id)}</b><span>${esc(d.area)} · ${d.files>1?`${d.files} files · `:''}${d.lines} lines</span><span>Imported by ${ix.usedBy[i].length} · imports ${ix.uses[i].length}</span>${by.length?`<span>Changed by ${by.join(', ')}</span>`:''}${c?`<span>${c[0]} commit${c[0]===1?'':'s'} by ${c[1]} ${c[1]===1?'person':'people'} in ${st.churn.days} days</span>`:''}${r?`<span>${r.test[i]?'A test file':!r.any.has(i)?'No test reaches it':`Reached by ${r.by.get(i)} test file${r.by.get(i)===1?'':'s'}${r.unit.has(i)?'':', end-to-end only'}`}</span>`:''}`;};
 canvas.addEventListener('pointerdown',e=>{st.drag={x:e.clientX,y:e.clientY,a:st.angle,t:st.tilt,moved:false};canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{const r=canvas.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top;
  if(st.drag){const dx=e.clientX-st.drag.x,dy=e.clientY-st.drag.y;if(Math.abs(dx)+Math.abs(dy)>3)st.drag.moved=true;st.angle=st.drag.a+dx*0.006;st.tilt=Math.max(-1.2,Math.min(1.2,st.drag.t+dy*0.004));tip.hidden=true;return;}
  const i=nearest(mx,my);st.hover=i;st.idleUntil=performance.now()+(i>=0?1500:0);
  if(i>=0){tip.innerHTML=tipFor(i);tip.hidden=false;tip.style.left=`${Math.min(mx+14,W()-260)}px`;tip.style.top=`${my+14}px`;}else tip.hidden=true;});
 canvas.addEventListener('pointerup',()=>{const moved=st.drag?.moved;st.drag=null;st.idleUntil=performance.now()+2500;
  if(!moved){const next=st.hover===st.pickIndex?-1:st.hover;st.onPick?.(next>=0?map.nodes[next].id:null);}});
 canvas.addEventListener('pointerleave',()=>{st.hover=-1;tip.hidden=true;});
 canvas.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey&&!e.altKey)return;e.preventDefault();st.zoom=Math.max(0.5,Math.min(4,st.zoom*Math.exp(-e.deltaY*0.0015)));st.idleUntil=performance.now()+2500;},{passive:false});
 canvas.addEventListener('dblclick',()=>{st.zoom=1;st.tilt=0.32;st.onPick?.(null);});
 new ResizeObserver(()=>st.resize()).observe(wrap);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)st.wake();});
 return st;
}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
