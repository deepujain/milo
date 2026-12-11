// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* The project's code map as its folder tree, drawn as nested boxes: each file a box sized by its lines, inside its
   folder's box. Views only recolor the boxes: a PR's changed files and everything that imports them (its blast radius),
   where open PRs overlap, where landed PRs went, which code no test reaches, and which code changes most. */

export const RADIUS_HOPS=3;
// Neon on a dark stage. The areas worth a color of their own; the long tail stays grey so the cloud stays readable.
export const AREA_COLORS=['#ff2bd6','#00f0ff','#39ff14','#ffe600','#bf5af2','#ff7a1a','#2e8bff','#c8ff00','#ff2e63','#1affc6'];
export const PR_COLORS=['#ff2bd6','#00f0ff','#39ff14','#ffe600','#bf5af2','#ff7a1a','#2e8bff','#ff2e63'];
// Changes read as green, the way diffs show them; what they reach is cyan, and the tests among it violet.
export const CHANGED='#39ff14',REACHED='#00f0ff',SHARED='#ffffff',REACH_TEST='#bf5af2',REACH_E2E='#ffe600';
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
 // A test the PR itself changes is one of its changed files, not a test its change reaches.
 for(const [i,h] of view.hop)if(r.test[i]&&h>0)out.push(i);
 const untested=view.seeds.filter(i=>!r.test[i]&&!r.any.has(i));
 return {tests:out.sort((a,b)=>view.hop.get(a)-view.hop.get(b)||(r.test[b]-r.test[a])),e2e:out.filter(i=>r.test[i]===2).length,untested,
  sourceSeeds:view.seeds.filter(i=>!r.test[i])};
}

/* Churn: commits that touched each file on the default branch in the window. Warm files are the top fifth of what
   changed, hot the top twentieth, the hottest the top hundredth. Hot files no test reaches are where a quiet break is most likely. */
export const CHURN=['#2e8bff','#bf5af2','#ff2bd6','#ffffff'];
// The hottest level is white on the dark map; on the light side panel its badge needs a color that shows.
export const CHURN_BADGE=['#2e8bff','#bf5af2','#ff2bd6','#ff2e63'];
export function churnView(map,ix,churn){
 // On a map drawn by folder, a file's commits count toward the folder that holds it.
 const by=new Map(),placed=new Set(),nodeOf=p=>{if(ix.at.has(p))return ix.at.get(p);if(map.grain!=='folder')return null;for(let k=p.lastIndexOf('/');k>0;k=p.lastIndexOf('/',k-1))if(ix.at.has(p.slice(0,k)))return ix.at.get(p.slice(0,k));return null;};
 for(const [p,c] of Object.entries(churn.files)){const i=nodeOf(p);if(i==null)continue;placed.add(p);const o=by.get(i);by.set(i,o?[o[0]+c[0],Math.max(o[1],c[1])]:c);}
 const counts=[...by.values()].map(c=>c[0]).sort((a,b)=>b-a),q=f=>counts[Math.max(0,Math.floor(counts.length*f)-1)]||Infinity;
 const cut=[q(0.01),q(0.05),q(0.2)],level=c=>c>=cut[0]?3:c>=cut[1]?2:c>=cut[2]?1:0;
 const r=testReach(map,ix),areas=new Map();
 for(const [i,c] of by){const a=map.nodes[i].area,row=areas.get(a)||{name:a,files:0,commits:0};row.files++;row.commits+=c[0];areas.set(a,row);}
 const rank=[...by].sort((a,b)=>b[1][0]-a[1][0]||ix.usedBy[b[0]].length-ix.usedBy[a[0]].length);
 return {by,cut,level,touched:by.size,top:rank.slice(0,12),
  risky:rank.filter(([i])=>!r.test[i]&&!r.any.has(i)).slice(0,10),
  elsewhere:Object.entries(churn.files).filter(([p])=>!placed.has(p)).sort((a,b)=>b[1][0]-a[1][0]).slice(0,8),
  areas:[...areas.values()].sort((a,b)=>b.commits-a.commits)};
}

const hexA=(hex,a)=>{const n=parseInt(hex.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;};

/* The repository as its folder tree: every folder a box holding its files and subfolders, every file a box sized by its
   lines. A folder holding only one subfolder is shown as one box, a/b, so chains of empty folders do not eat space. */
export function folderTree(map){
 const root={name:'',path:'',kids:new Map(),size:0,files:0};
 map.nodes.forEach((d,i)=>{const parts=d.id.split('/');let t=root;
  for(let k=0;k<parts.length-1;k++){if(!t.kids.has(parts[k]))t.kids.set(parts[k],{name:parts[k],path:parts.slice(0,k+1).join('/'),kids:new Map(),size:0,files:0});t=t.kids.get(parts[k]);}
  t.kids.set('\0'+parts[parts.length-1],{name:parts[parts.length-1],path:d.id,leaf:i,size:Math.max(1,d.lines||1),files:1});});
 const sum=t=>{if(t.leaf!=null)return t.size;t.size=0;t.files=0;for(const c of t.kids.values()){t.size+=sum(c);t.files+=c.files;}return t.size;};
 const squash=(t,top)=>{if(t.leaf!=null)return;
  while(!top&&t.kids.size===1){const [c]=t.kids.values();if(c.leaf!=null)break;t.name=`${t.name}/${c.name}`;t.path=c.path;t.kids=c.kids;}
  for(const c of t.kids.values())squash(c,false);};
 squash(root,true);sum(root);
 return root;
}
export function findFolder(root,path){
 if(!path)return root;let t=root;
 while(t&&t.path!==path){t=[...t.kids.values()].find(c=>c.leaf==null&&(path===c.path||path.startsWith(c.path+'/')));}
 return t||root;
}
/* Squarified layout: boxes go in rows along the shorter side, and a row stops growing once the next box would make its
   boxes less square. Sizes keep their proportions exactly; only the shapes are chosen. */
export function squarify(items,x,y,w,h){
 const out=[],total=items.reduce((t,it)=>t+it.size,0);if(!total||w<=0||h<=0)return out;
 const scale=w*h/total;let k=0,cx=x,cy=y,cw=w,ch=h;
 while(k<items.length){
  const side=Math.min(cw,ch);let sum=0,mx=0,mn=Infinity,worst=Infinity,end=k;
  for(let m=k;m<items.length;m++){const a=items[m].size*scale,s=sum+a,nx=Math.max(mx,a),nn=Math.min(mn,a),wv=Math.max(side*side*nx/(s*s),s*s/(side*side*nn));
   if(wv>worst)break;sum=s;mx=nx;mn=nn;worst=wv;end=m+1;}
  const thick=sum/side;let off=0;
  for(let m=k;m<end;m++){const len=items[m].size*scale/thick;
   out.push(cw>=ch?{item:items[m],x:cx,y:cy+off,w:thick,h:len}:{item:items[m],x:cx+off,y:cy,w:len,h:thick});off+=len;}
  if(cw>=ch){cx+=thick;cw-=thick;}else{cy+=thick;ch-=thick;}
  k=end;
 }
 return out;
}
const HEAD=16,PAD=2;
export function layoutTree(t,x,y,w,h,depth=0,out=[]){
 const head=t.leaf==null&&depth>0&&w>36&&h>HEAD+8?HEAD:0;
 out.push({t,x,y,w,h,depth,head});
 if(t.leaf!=null)return out;
 const ix=x+(depth?PAD:0),iy=y+head+(depth?PAD:0),iw=w-(depth?2*PAD:0),ih=h-head-(depth?2*PAD:0);
 if(iw<1.5||ih<1.5)return out;
 for(const r of squarify([...t.kids.values()].sort((a,b)=>b.size-a.size),ix,iy,iw,ih))layoutTree(r.item,r.x,r.y,r.w,r.h,depth+1,out);
 return out;
}

let stage=null;
// A legend color under the pointer lights just its boxes; leaving it goes back to the color clicked, if any.
export function focusCodeMap(color){if(!stage)return;stage.hovering=!!color;const next=color||stage.locked||null;if(next!==stage.focus){stage.focus=next;stage.draw();}}
/* One canvas lives across Warp Speed's re-renders: each render leaves an empty host, and mounting moves the same canvas into
   it, so the zoomed-in folder survives the page updating. */
export function mountCodeMap(host,{map,ix,prs=[],view='main',pr=null,radius=true,pick=null,churn=null,focus=null,onPick}){
 if(!host||!map)return;
 if(!stage||stage.map!==map)stage=createStage(map,ix||indexMap(map));
 const key=JSON.stringify([view,pr?.id,radius,pick,prs.map(p=>p.id),churn?.days,churn?.last]);
 Object.assign(stage,{prs,view,pr,radius,churn,onPick,locked:focus,focus:stage.hovering?stage.focus:focus,pickIndex:pick!=null?stage.ix.at.get(pick)??-1:-1});
 // A file picked from the side panel outside the open folder brings the whole repository back into view.
 if(stage.pickIndex>=0&&stage.root.path&&!map.nodes[stage.pickIndex].id.startsWith(stage.root.path+'/'))stage.home();
 if(stage.key!==key){stage.key=key;stage.recolor();}
 host.appendChild(stage.wrap);stage.hideTip();stage.resize();
}
const DARK='#161a2c';
function createStage(map,ix){
 const wrap=document.createElement('div');wrap.className='codemap-canvas';
 const canvas=document.createElement('canvas'),tip=document.createElement('div'),crumbs=document.createElement('nav');
 tip.className='codemap-tip';tip.hidden=true;crumbs.className='codemap-crumbs';crumbs.setAttribute('aria-label','Folder');
 wrap.append(crumbs,canvas,tip);
 const ctx=canvas.getContext('2d'),n=map.nodes.length,tree=folderTree(map);
 const st={map,wrap,ix,tree,root:tree,prs:[],view:'main',pr:null,radius:true,onPick:null,pickIndex:-1,hover:null,anim:null,boxes:[],
  fill:new Array(n),alpha:new Float32Array(n),lit:new Uint8Array(n),mark:new Uint8Array(n),folderNote:()=>''};
 const W=()=>canvas.clientWidth,H=()=>canvas.clientHeight;
 st.relayout=()=>{st.boxes=layoutTree(st.root,0,0,W(),H());};
 st.resize=()=>{const dpr=Math.min(2,window.devicePixelRatio||1),w=wrap.clientWidth||900,h=Math.max(460,Math.min(700,Math.round(w*0.6)));
  if(canvas.width===Math.round(w*dpr)&&canvas.height===Math.round(h*dpr)&&st.boxes.length){draw();return;}
  canvas.style.height=`${h}px`;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);st.relayout();draw();};
 /* Colors follow the view: by area on main; a PR's changed files in magenta, the files that import them in cyan fading
    with distance and the tests among them in green; each open PR its own color with shared files white; landed PRs and
    churn as heat; untested code in red. Everything else stays dark, so what the view is about stands out. */
 st.recolor=()=>{
  st.lit.fill(0);st.mark.fill(0);
  const dim=i=>{st.fill[i]=DARK;st.alpha[i]=1;};
  const r=testReach(map,ix);let note=null;
  if(st.view==='pr'&&st.pr){const v=prView(map,ix,st.pr.files,{radius:st.radius});
   for(let i=0;i<n;i++){const h=v.hop.get(i);if(h===0){st.fill[i]=CHANGED;st.alpha[i]=1;st.lit[i]=1;st.mark[i]=1;}else if(h!=null){st.fill[i]=r.test[i]===2?REACH_E2E:r.test[i]?REACH_TEST:REACHED;st.alpha[i]=Math.max(0.45,1-h*0.17);st.lit[i]=1;}else dim(i);}
   note=c=>c.lit?`${c.lit} affected`:'';}
  else if(st.view==='open'&&st.prs.length){const o=overlapView(map,ix,st.prs);
   for(let i=0;i<n;i++){const ks=o.by.get(i);if(!ks)dim(i);else{st.fill[i]=ks.length>1?SHARED:PR_COLORS[ks[0]%PR_COLORS.length];st.alpha[i]=1;st.lit[i]=1;if(ks.length>1)st.mark[i]=1;}}
   note=c=>c.lit?`${c.lit} changed`:'';}
  else if(st.view==='landed'&&st.prs.length){const v=heatView(map,ix,st.prs);
   for(let i=0;i<n;i++){const ks=v.by.get(i);if(!ks)dim(i);else{st.fill[i]=heatColor(ks.length);st.alpha[i]=1;st.lit[i]=1;}}
   note=c=>c.lit?`${c.lit} changed`:'';}
  else if(st.view==='tests'){
   for(let i=0;i<n;i++){if(r.test[i]){st.fill[i]=TEST_FILE;st.alpha[i]=0.28;}else if(!r.any.has(i)){st.fill[i]=UNTESTED;st.alpha[i]=1;st.lit[i]=1;}else if(r.unit.has(i)){st.fill[i]=TESTED;st.alpha[i]=0.35;}else{st.fill[i]=E2E_ONLY;st.alpha[i]=0.9;}}
   note=c=>c.lit?`${c.lit} untested`:'';}
  else if(st.view==='churn'&&st.churn){const v=churnView(map,ix,st.churn);
   for(let i=0;i<n;i++){const c=v.by.get(i);if(!c)dim(i);else{const l=v.level(c[0]);st.fill[i]=CHURN[l];st.alpha[i]=[0.3,0.8,0.95,1][l];st.lit[i]=l>=2?1:0;}}
   const commits=new Map(v.by);note=c=>c.commits?`${c.commits.toLocaleString()} commits`:'';st.commitsOf=i=>commits.get(i)?.[0]||0;}
  else for(let i=0;i<n;i++){const c=ix.colorOf.get(map.nodes[i].area);st.fill[i]=c||'#6b7390';st.alpha[i]=c?0.5:0.3;}
  // Each folder's note sums what its files show, so a folder too small to read still says how much of the view is in it.
  const tally=t=>{if(t.leaf!=null)return {lit:st.lit[t.leaf],commits:st.view==='churn'&&st.commitsOf?st.commitsOf(t.leaf):0};
   const out={lit:0,commits:0};for(const c of t.kids.values()){const x=tally(c);out.lit+=x.lit;out.commits+=x.commits;}t.sum=out;return out;};
  tally(tree);
  st.folderNote=t=>note&&t.sum?note(t.sum):'';
  draw();};
 st.zoomTo=(t,from)=>{if(!t||t===st.root||t.leaf!=null)return;
  const old=st.boxes.find(b=>b.t===t);st.root=t;st.relayout();
  // Zooming in grows the new folder out of the box it filled; zooming out shrinks the old one back into its box.
  const back=from&&st.boxes.find(b=>b.t===from);
  st.anim={at:performance.now(),box:old||back,out:!old&&!!back};
  crumbsDraw();tip.hidden=true;st.hover=null;loop();};
 const crumbsDraw=()=>{const chain=[];for(let t=st.root;t;t=t===tree?null:parentOf(t))chain.unshift(t);
  crumbs.innerHTML=chain.map((t,k)=>k===chain.length-1?`<span>${esc(t===tree?map.repo||'repository':t.name)}<em>${t.files.toLocaleString()} files</em></span>`:`<button type="button" data-path="${esc(t.path)}">${esc(t===tree?map.repo||'repository':t.name)}</button><i>/</i>`).join('');};
 const parents=new Map();(function walk(t){if(t.leaf!=null)return;for(const c of t.kids.values()){parents.set(c,t);walk(c);}})(tree);
 const parentOf=t=>parents.get(t)||null;
 crumbs.addEventListener('click',e=>{const b=e.target.closest('button[data-path]');if(b)zoomOut(findFolder(tree,b.dataset.path));});
 const zoomOut=target=>{const from=st.root;let child=from;while(child&&parentOf(child)!==target)child=parentOf(child);st.root=target;st.relayout();
  const box=st.boxes.find(b=>b.t===child);st.anim=box?{at:performance.now(),box,out:true}:null;crumbsDraw();loop();};
 const ease=x=>1-Math.pow(1-x,3);
 function frame(){
  const a=st.anim;if(!a||!a.box)return null;const k=ease(Math.min(1,(performance.now()-a.at)/320));if(k>=1){st.anim=null;return null;}
  const w=W(),h=H(),b=a.box,sx=b.w/w,sy=b.h/h;
  // In: the new layout starts squeezed into the old box. Out: the new layout starts blown up so the old box fills the view.
  return a.out?{s:[1/sx+(1-1/sx)*k,1/sy+(1-1/sy)*k],t:[-b.x/sx*(1-k),-b.y/sy*(1-k)]}:{s:[sx+(1-sx)*k,sy+(1-sy)*k],t:[b.x*(1-k),b.y*(1-k)]};
 }
 function draw(){
  const w=W(),h=H();ctx.setTransform(Math.min(2,window.devicePixelRatio||1),0,0,Math.min(2,window.devicePixelRatio||1),0,0);
  ctx.fillStyle='#0b0d18';ctx.fillRect(0,0,w,h);
  const f=frame();if(f){ctx.translate(f.t[0],f.t[1]);ctx.scale(f.s[0],f.s[1]);}
  const sx=f?f.s[0]:1,sy=f?f.s[1]:1,pick=st.pickIndex,near=pick>=0?new Set([...ix.uses[pick],...ix.usedBy[pick]]):null;
  for(const b of st.boxes){
   if(b.t.leaf!=null){const i=b.t.leaf,g=b.w>3&&b.h>3?0.5:0;
    ctx.fillStyle=DARK;ctx.fillRect(b.x+g,b.y+g,b.w-2*g,b.h-2*g);
    ctx.fillStyle=hexA(st.fill[i],st.focus&&st.fill[i]!==st.focus?Math.min(st.alpha[i],1)*0.12:near&&i!==pick&&!near.has(i)?st.alpha[i]*0.25:st.alpha[i]);ctx.fillRect(b.x+g,b.y+g,b.w-2*g,b.h-2*g);
    if(b.w*sx>70&&b.h*sy>15)label(b.t.name,b.x+4,b.y+b.h/2,b.w-8,st.lit[i]?'#0b0d18':'rgba(230,234,255,.8)',10.5,sx,sy,st.lit[i]?600:400);}
   else if(b.depth>0){ctx.strokeStyle='rgba(180,190,240,.16)';ctx.lineWidth=1/Math.max(sx,0.01);ctx.strokeRect(b.x+0.5,b.y+0.5,b.w-1,b.h-1);
    if(b.head){ctx.fillStyle=b.depth===1?'rgba(255,255,255,.07)':'rgba(255,255,255,.035)';ctx.fillRect(b.x+1,b.y+1,b.w-2,b.head-1);
     const note=st.folderNote(b.t);label(`${b.t.name}${note?`  ·  ${note}`:''}`,b.x+5,b.y+b.head/2+1,b.w-10,b.depth===1?'#eef1ff':'#b9c1e4',b.depth===1?11.5:10.5,sx,sy,b.depth===1?700:600);}}}
  ctx.setTransform(Math.min(2,window.devicePixelRatio||1),0,0,Math.min(2,window.devicePixelRatio||1),0,0);
  if(!f){for(const b of st.boxes){if(b.t.leaf==null||!(st.focus?st.fill[b.t.leaf]===st.focus:st.mark[b.t.leaf]))continue;
    // The files the view is about glow, drawn last so no neighbour covers the glow, and visible however small.
    const c=st.fill[b.t.leaf];ctx.save();ctx.fillStyle=c;ctx.shadowColor=c;
    for(const blur of [18,8]){ctx.shadowBlur=blur;ctx.fillRect(b.x+0.5,b.y+0.5,Math.max(2,b.w-1),Math.max(2,b.h-1));}ctx.restore();}
   for(const b of st.boxes){if(b.t.leaf==null)continue;const i=b.t.leaf;
    if(i===pick){ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(b.x+1,b.y+1,b.w-2,b.h-2);}
    else if(near?.has(i)){ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=1;ctx.strokeRect(b.x+0.5,b.y+0.5,b.w-1,b.h-1);}}
   const hb=st.hover;if(hb){ctx.strokeStyle=hb.t.leaf!=null?'#fff':'rgba(255,255,255,.55)';ctx.lineWidth=1.5;ctx.strokeRect(hb.x+0.75,hb.y+0.75,hb.w-1.5,hb.h-1.5);}}
 }
 function label(text,x,y,maxW,color,size,sx,sy,weight){
  ctx.save();ctx.translate(x,y);ctx.scale(1/sx,1/sy);ctx.font=`${weight} ${size}px ui-sans-serif,system-ui,-apple-system,sans-serif`;ctx.fillStyle=color;ctx.textBaseline='middle';
  let t=text,room=maxW*sx;if(ctx.measureText(t).width>room){while(t.length>1&&ctx.measureText(t+'…').width>room)t=t.slice(0,-1);t=t.length>1?t+'…':'';}
  if(t)ctx.fillText(t,0,0);ctx.restore();}
 let raf=0;
 function loop(){if(raf)return;const step=()=>{raf=0;draw();if(st.anim)raf=requestAnimationFrame(step);};raf=requestAnimationFrame(step);}
 const hit=(mx,my)=>{let best=null;for(const b of st.boxes)if(mx>=b.x&&mx<b.x+b.w&&my>=b.y&&my<b.y+b.h&&(b.t.leaf!=null||b.depth>0)){if(!best||b.depth>best.depth)best=b;}
  // The header strip of a folder is the folder; anywhere else the deepest box under the pointer is what is meant.
  return best;};
 const headAt=(mx,my)=>st.boxes.find(b=>b.head&&mx>=b.x&&mx<b.x+b.w&&my>=b.y&&my<b.y+b.head);
 const tipFor=b=>{const t=b.t;
  if(t.leaf==null)return `<b>${esc(t.path)}</b><span>${t.files.toLocaleString()} files · ${t.size.toLocaleString()} lines</span>${st.folderNote(t)?`<span>${esc(st.folderNote(t))}</span>`:''}<span>Click to open this folder</span>`;
  const i=t.leaf,d=map.nodes[i],by=st.prs.filter(p=>seedsOf(ix,p.files).includes(i)).map(p=>`#${p.number}`),c=st.view==='churn'&&st.churn?.files[d.id],r=st.view==='tests'&&testReach(map,ix);
  return `<b>${esc(d.id)}</b><span>${d.files>1?`${d.files} files · `:''}${d.lines.toLocaleString()} lines · imported by ${ix.usedBy[i].length} · imports ${ix.uses[i].length}</span>${by.length?`<span>Changed by ${by.join(', ')}</span>`:''}${c?`<span>${c[0]} commit${c[0]===1?'':'s'} by ${c[1]} ${c[1]===1?'person':'people'} in ${st.churn.days} days</span>`:''}${r?`<span>${r.test[i]?'A test file':!r.any.has(i)?'No test reaches it':`Reached by ${r.by.get(i)} test file${r.by.get(i)===1?'':'s'}${r.unit.has(i)?'':', end-to-end only'}`}</span>`:''}`;};
 canvas.addEventListener('pointermove',e=>{if(st.anim)return;const rc=canvas.getBoundingClientRect(),mx=e.clientX-rc.left,my=e.clientY-rc.top;
  const b=headAt(mx,my)||hit(mx,my);if(b!==st.hover){st.hover=b;draw();}
  canvas.style.cursor=b?'pointer':'default';
  if(b){tip.innerHTML=tipFor(b);tip.hidden=false;tip.style.left=`${Math.min(mx+14,W()-280)}px`;tip.style.top=`${Math.min(my+14,H()-80)}px`;}else tip.hidden=true;});
 canvas.addEventListener('pointerleave',()=>{st.hover=null;tip.hidden=true;draw();});
 canvas.addEventListener('click',e=>{if(st.anim)return;const rc=canvas.getBoundingClientRect(),mx=e.clientX-rc.left,my=e.clientY-rc.top;
  const head=headAt(mx,my);if(head){st.zoomTo(head.t);return;}
  const b=hit(mx,my);if(!b)return;
  if(b.t.leaf==null){st.zoomTo(b.t);return;}
  st.onPick?.(b.t.leaf===st.pickIndex?null:map.nodes[b.t.leaf].id);});
 canvas.addEventListener('contextmenu',e=>{if(st.root===tree)return;e.preventDefault();zoomOut(parentOf(st.root)||tree);});
 st.draw=()=>draw();
 st.hideTip=()=>{tip.hidden=true;if(st.hover){st.hover=null;draw();}};
 // The tip shows only while the pointer is over the map; a fast exit can skip pointerleave.
 document.addEventListener('pointermove',e=>{if(e.target!==canvas&&!tip.hidden)st.hideTip();},{passive:true});
 document.addEventListener('scroll',()=>{if(!tip.hidden)st.hideTip();},{passive:true,capture:true});
 document.addEventListener('pointerdown',e=>{if(e.target!==canvas)st.hideTip();},{capture:true});
 // Leaving the window, switching tabs or apps, and a pointer that stops reporting all count as leaving the map.
 for(const [el,ev] of [[canvas,'pointerout'],[wrap,'pointerleave'],[document.documentElement,'pointerleave'],[document,'visibilitychange'],[window,'blur']])el.addEventListener(ev,()=>st.hideTip());
 st.home=()=>{st.root=tree;st.relayout();crumbsDraw();};
 new ResizeObserver(()=>st.resize()).observe(wrap);
 crumbsDraw();
 return st;
}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
