// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {posix} from 'node:path';
const exec=promisify(execFile);

/* The code map is the project's main branch as a graph: each source file a node, each import an edge. It is read by a
   deterministic parser from a shallow copy Warp Speed owns, never written by a model. Every edge keeps the line it was read
   from, and every import the parser could not follow is counted and kept as a sample, so the map can be checked. */
export const SOURCE=/\.(?:[cm]?[jt]sx?|py|rs|go|sh|bash)$/i;
// Third-party code checked into the repository, and type declarations, which describe code rather than being it.
export const VENDORED=/(?:^|\/)(?:node_modules|vendor|third_party|\.git|\.venv|venv|__pycache__)(?:\/|$)|\.d\.[cm]?ts$|\.min\.js$/i;
const GROUP=new Set(['src','lib','packages','apps','crates','python','pkg','internal','cmd','services','modules','plugins','test','tests']);
export const MAX_NODES=6000;
// Bumped whenever parsing or layout changes, so a cached map of an unchanged main is rebuilt.
const MAP_VERSION=6;
const SAMPLE=200;

export const langOf=path=>/\.[cm]?[jt]sx?$/i.test(path)?'ts':/\.py$/i.test(path)?'py':/\.rs$/i.test(path)?'rs':/\.go$/i.test(path)?'go':'sh';
export const isSource=path=>SOURCE.test(path)&&!VENDORED.test(path);

// The area a file belongs to: its top folder, or the folder inside a container folder such as src/ or packages/.
export function areaOf(path){
 const parts=path.split('/');if(parts.length===1)return '(root)';
 return GROUP.has(parts[0].toLowerCase())&&parts.length>2?`${parts[0]}/${parts[1]}`:parts[0];
}

/* The file with comments blanked out, and the insides of template strings and Python triple-quoted strings, so an
   import mentioned in prose or written into generated code is not read as this file's import. Quoted strings stay,
   because they hold the import paths. Every character keeps its place, so line numbers stay true. */
export function codeOnly(text,lang){
 const out=text.split(''),n=text.length,blank=(a,b)=>{for(let k=a;k<b;k++)if(out[k]!=='\n')out[k]=' ';};
 const hash=lang==='py'||lang==='sh';
 // Each entry is the brace depth of a ${...} expression inside a template string; code inside it is still code.
 const holes=[];let prev='';
 const template=start=>{let j=start;while(j<n&&text[j]!=='`'){if(text[j]==='\\'){j+=2;continue;}if(text[j]==='$'&&text[j+1]==='{'){blank(start,j);holes.push(0);return j+1;}j++;}blank(start,j);return j;};
 for(let i=0;i<n;i++){
  const c=text[i],d=text[i+1];
  if(c==='"'||c==='\''){
   if(lang==='py'&&text.startsWith(c.repeat(3),i)){const end=text.indexOf(c.repeat(3),i+3),e=end<0?n:end+3;blank(i+3,e-3);i=e-1;prev=c;continue;}
   if(lang==='rs'&&c==='\''&&!(text[i+2]==='\''||d==='\\'))continue;
   let j=i+1;while(j<n&&text[j]!==c&&text[j]!=='\n'){if(text[j]==='\\')j++;j++;}i=j;prev=c;continue;
  }
  if(lang==='ts'){
   if(c==='`'){i=template(i+1);prev='`';continue;}
   if(holes.length&&c==='{'){holes[holes.length-1]++;prev=c;continue;}
   if(holes.length&&c==='}'){if(holes[holes.length-1]--===0){holes.pop();i=template(i+1);prev='`';continue;}prev=c;continue;}
   // A slash where a value is expected starts a regular expression, which can hold quotes and backticks of its own.
   if(c==='/'&&d!=='/'&&d!=='*'&&(!prev||/[(,=:[!&|?{};+\-*%<>~^]/.test(prev))){let j=i+1,cls=false;while(j<n&&text[j]!=='\n'){if(text[j]==='\\'){j+=2;continue;}if(text[j]==='[')cls=true;else if(text[j]===']')cls=false;else if(text[j]==='/'&&!cls)break;j++;}i=j;prev='/';continue;}
  }
  if(hash&&c==='#'){const e=text.indexOf('\n',i);blank(i,e<0?n:e);i=(e<0?n:e)-1;continue;}
  if(!hash&&c==='/'&&d==='/'){const e=text.indexOf('\n',i);blank(i,e<0?n:e);i=(e<0?n:e)-1;continue;}
  if(!hash&&c==='/'&&d==='*'){const e=text.indexOf('*/',i+2),end=e<0?n:e+2;blank(i,end);i=end-1;continue;}
  if(!/\s/.test(c))prev=c;
 }
 return out.join('');
}

// The import specifiers a file names, each with the line its statement starts on.
export function parseImports(path,raw){
 const out=[],lang=langOf(path),breaks=[],text=codeOnly(raw,lang);
 for(let i=text.indexOf('\n');i>=0;i=text.indexOf('\n',i+1))breaks.push(i);
 const lineAt=at=>{let lo=0,hi=breaks.length;while(lo<hi){const mid=(lo+hi)>>1;if(breaks[mid]<at)lo=mid+1;else hi=mid;}return lo+1;};
 const add=(spec,at,kind='import')=>spec&&out.push({spec,kind,line:lineAt(at)});
 const start=m=>m.index+m[0].search(/\S/);
 if(lang==='ts'){
  const kw=m=>m.index+m[0].search(/\b(?:import|export)\b/);
  for(const m of text.matchAll(/(?:^|[;{}])[ \t]*(?:import|export)\s(?:(?!\b(?:import|export)\s)[^'"`;])*?\sfrom\s*['"]([^'"]+)['"]/gm))add(m[1],kw(m));
  for(const m of text.matchAll(/(?:^|[;{}])[ \t]*import\s*['"]([^'"]+)['"]/gm))add(m[1],kw(m));
  for(const m of text.matchAll(/\b(?:require|import)\s*\(\s*['"]([^'"]+)['"]\s*\)/g))add(m[1],m.index);
 }else if(lang==='py'){
  for(const m of text.matchAll(/^\s*from\s+(\.*[\w.]*)\s+import\s+(\([^)]*\)|(?:[\w*, ]|\\\n)+)/gm)){const names=m[2].replace(/[()\\\n]/g,' ').split(',').map(s=>s.trim().split(/\s+/)[0]).filter(n=>n&&n!=='*');add(m[1],start(m),'from');for(const n of names)add(`${m[1]}${m[1].endsWith('.')?'':'.'}${n}`,start(m),'from-name');}
  for(const m of text.matchAll(/^\s*import\s+([\w., ]+)/gm))for(const s of m[1].split(','))add(s.trim().split(/\s+/)[0],start(m));
 }else if(lang==='rs'){
  for(const m of text.matchAll(/^\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;/gm))add(m[1],start(m),'mod');
  for(const m of text.matchAll(/\buse\s+((?:crate|self|super)(?:::\w+)+)/g))add(m[1],m.index,'use');
 }else if(lang==='go'){
  for(const m of text.matchAll(/^\s*import\s+(?:\w+\s+)?"([^"]+)"/gm))add(m[1],start(m));
  for(const block of text.matchAll(/^\s*import\s*\(([\s\S]*?)\)/gm))for(const m of block[1].matchAll(/"([^"]+)"/g))add(m[1],block.index+block[0].indexOf(block[1])+m.index);
 }else{
  for(const m of text.matchAll(/^\s*(?:source|\.)\s+["']?([^"'\s;]+\.(?:sh|bash))/gm))add(m[1],start(m),'source');
 }
 return out;
}

const TS_EXT=['','.ts','.tsx','.cts','.mts','.js','.jsx','.mjs','.cjs','/index.ts','/index.tsx','/index.js','/index.mjs'];
const PY_ROOTS=['','src/','python/','lib/'];
const tsFile=(base,files)=>{const stem=base.replace(/\.(?:[cm]?js|jsx)$/,'');for(const p of [base,stem])for(const e of TS_EXT)if(files.has(p+e))return p+e;return null;};
// Where an import lands among the repository's files, or null when it names a package or a path the parser cannot follow.
export function resolveImport(from,{spec,kind},files,ctx={}){
 const lang=langOf(from),dir=posix.dirname(from);
 if(lang==='ts')return spec.startsWith('.')?tsFile(posix.normalize(posix.join(dir,spec)),files):null;
 if(lang==='py'){
  const dots=/^\.*/.exec(spec)[0].length,rest=spec.slice(dots).split('.').filter(Boolean);
  const bases=dots?[posix.normalize(posix.join(dir,...Array(Math.max(0,dots-1)).fill('..')))].map(b=>b==='.'?'':`${b}/`):PY_ROOTS;
  for(const b of bases){
   for(let n=rest.length;n>0;n--){const p=b+rest.slice(0,n).join('/');if(files.has(`${p}.py`))return `${p}.py`;if(files.has(`${p}/__init__.py`))return `${p}/__init__.py`;}
   if(dots&&!rest.length&&files.has(`${b}__init__.py`))return `${b}__init__.py`;
  }
  return null;
 }
 if(lang==='rs'){
  const modDir=/(?:^|\/)(?:mod|lib|main)\.rs$/.test(from)?dir:posix.join(dir,posix.basename(from,'.rs'));
  const at=(d,name)=>[posix.join(d,`${name}.rs`),posix.join(d,name,'mod.rs')].find(p=>files.has(p));
  if(kind==='mod')return at(modDir,spec)||null;
  const segs=spec.split('::'),head=segs.shift();
  let d=head==='crate'?crateRoot(from,files):head==='self'?modDir:posix.dirname(modDir),hit=null;
  for(const s of segs){const f=at(d,s);if(!f)break;hit=f;d=posix.join(d,s);}
  return hit;
 }
 if(lang==='go'){
  if(!ctx.goModule||!spec.startsWith(`${ctx.goModule}/`))return null;
  return ctx.goDirs?.get(spec.slice(ctx.goModule.length+1))||null;
 }
 const p=posix.normalize(spec.startsWith('/')?spec.slice(1):posix.join(dir,spec.replace(/^\$\{?\w+\}?\//,'')));
 return files.has(p)?p:null;
}
function crateRoot(from,files){
 let d=posix.dirname(from);
 while(d&&d!=='.'){if(files.has(`${d}/lib.rs`)||files.has(`${d}/main.rs`))if(posix.basename(d)==='src')return d;d=posix.dirname(d);}
 return 'src';
}
// Whether an import names this repository rather than a package or the standard library, so missing it is a miss.
function isLocal(from,{spec,kind},ctx){
 const lang=langOf(from);
 if(lang==='ts')return spec.startsWith('.');
 if(lang==='py')return spec.startsWith('.')||kind!=='from-name'&&ctx.pyTops.has(spec.split('.')[0]);
 if(lang==='go')return !!ctx.goModule&&spec.startsWith(`${ctx.goModule}/`);
 return true;
}
/* Compiled output imported by path (dist/lib/x.js) is the same code as its source (src/lib/x.ts). The pairs come from
   the repository's tsconfig outDir and rootDir, then the common dist-beside-src layout. */
function fromBuild(base,files,outDirs){
 for(const [out,src] of [...outDirs,...[...base.matchAll(/(?:^|\/)dist(?=\/)/g)].map(m=>{const pre=base.slice(0,m.index+m[0].length);return [pre,pre.replace(/dist$/,'src')];})])
  if(base.startsWith(`${out}/`)){const hit=tsFile(src+base.slice(out.length),files);if(hit)return hit;}
 return null;
}
// The outDir to rootDir pairs a repository's tsconfig files declare, as repository paths.
export function tsOutDirs(configs){
 const out=[];
 for(const {path,text} of configs){
  let o;try{o=JSON.parse(text.replace(/\/\*[\s\S]*?\*\/|(^|[^:"])\/\/.*$/gm,'$1').replace(/,(\s*[}\]])/g,'$1')).compilerOptions;}catch{continue;}
  if(!o?.outDir)continue;const d=posix.dirname(path),j=p=>posix.normalize(posix.join(d,p)).replace(/^\.\/?/,'');
  out.push([j(o.outDir),j(o.rootDir||'.')]);
 }
 return out;
}

/* Files become nodes and resolved imports edges. A repository too large to draw file by file is drawn by folder,
   at the deepest folder level that still fits, so every project gets a readable map. */
export function buildMap(files,{maxNodes=MAX_NODES,goModule='',tree=null,outDirs=[]}={}){
 const set=new Set(files.map(f=>f.path)),goDirs=new Map(),all=tree||set;
 for(const f of files)if(langOf(f.path)==='go'){const d=posix.dirname(f.path);if(!goDirs.has(d))goDirs.set(d,f.path);}
 const pyTops=new Set();for(const p of set)if(p.endsWith('.py'))for(const r of PY_ROOTS)if(p.startsWith(r)){const top=p.slice(r.length).split('/')[0].replace(/\.py$/,'');if(top)pyTops.add(top);}
 const ctx={goModule,goDirs,pyTops},raw=[];
 const coverage={local:0,followed:0,build:0,data:0,missed:0,external:0,missed_samples:[]};
 for(const f of files)for(const imp of parseImports(f.path,f.text)){
  let to=resolveImport(f.path,imp,set,ctx);
  // "from pkg import name" names a module only sometimes; when it does it is an edge, otherwise it is not an import at all.
  if(imp.kind==='from-name'){if(to&&to!==f.path)raw.push([f.path,to,imp.line]);continue;}
  if(!isLocal(f.path,imp,ctx)){if(to)raw.push([f.path,to,imp.line]);else coverage.external++;continue;}
  coverage.local++;
  const base=langOf(f.path)==='ts'?posix.normalize(posix.join(posix.dirname(f.path),imp.spec)):null;
  if(!to&&base){to=fromBuild(base,set,outDirs);if(to)coverage.build++;}
  if(to){coverage.followed++;if(to!==f.path)raw.push([f.path,to,imp.line]);continue;}
  if(base&&all.has(base)&&!SOURCE.test(base)){coverage.data++;continue;}
  coverage.missed++;if(coverage.missed_samples.length<SAMPLE)coverage.missed_samples.push([f.path,imp.line,imp.spec]);
 }
 let key=p=>p,level=0;
 const depth=Math.max(...files.map(f=>f.path.split('/').length),1);
 if(files.length>maxNodes){for(level=depth-1;level>=1;level--){const k=p=>p.split('/').slice(0,level).join('/')||'(root)';if(new Set(files.map(f=>k(f.path))).size<=maxNodes){key=k;break;}}if(level<1){level=1;key=p=>p.split('/')[0];}}
 const nodes=new Map();
 for(const f of files){const id=key(f.path),n=nodes.get(id)||{id,area:areaOf(f.path),lang:langOf(f.path),files:0,lines:0};n.files++;n.lines+=(f.text.match(/\n/g)||[]).length+1;nodes.set(id,n);}
 // An area holding more than a quarter of the map says little, so it splits one folder deeper, as often as needed.
 for(let round=0;round<3;round++){const count=new Map();for(const n of nodes.values())count.set(n.area,(count.get(n.area)||0)+1);
  const big=[...count].filter(([a,c])=>c>nodes.size/4&&a!=='(root)').map(([a])=>a);if(!big.length)break;
  for(const n of nodes.values())if(big.includes(n.area)){const segs=n.id.split('/'),k=n.area.split('/').length;if(segs.length>k+1)n.area=segs.slice(0,k+1).join('/');}}
 // A file-by-file map keeps the line each import was read from; a folder map merges many imports into one line.
 const seen=new Set(),edges=[];
 for(const [a,b,line] of raw){const x=key(a),y=key(b);if(x===y)continue;const k=`${x}\u0000${y}`;if(seen.has(k))continue;seen.add(k);edges.push(level?[x,y]:[x,y,line]);}
 return {grain:level?'folder':'file',nodes:[...nodes.values()],edges,coverage};
}

// A stable pseudo-random number per string, so a project's map lays out the same way every time.
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/4294967296;};
/* Height is how deep a file sits in the import chain: files that import nothing local at the bottom, entry points at the
   top. Each area is a column placed around a circle, larger areas further out, files scattered within their column. */
export function layoutMap(map){
 const idx=new Map(map.nodes.map((n,i)=>[n.id,i])),deps=map.nodes.map(()=>[]),indeg=map.nodes.map(()=>0);
 for(const [a,b] of map.edges){deps[idx.get(a)].push(idx.get(b));indeg[idx.get(b)]++;}
 const lvl=map.nodes.map(()=>0);
 for(let pass=0;pass<24;pass++){let moved=false;for(let i=0;i<lvl.length;i++){const m=deps[i].reduce((t,j)=>Math.max(t,lvl[j]+1),0);const v=Math.min(m,16);if(v!==lvl[i]){lvl[i]=v;moved=true;}}if(!moved)break;}
 const top=Math.max(1,...lvl),areas=new Map();
 map.nodes.forEach(n=>areas.set(n.area,(areas.get(n.area)||0)+1));
 const order=[...areas].sort((a,b)=>b[1]-a[1]),place=new Map();
 order.forEach(([a,count],k)=>{const ang=k*2.399963,r=k?0.28+0.55*Math.sqrt(k/order.length):0;place.set(a,{x:Math.cos(ang)*r,z:Math.sin(ang)*r,spread:0.05+0.16*Math.sqrt(count/map.nodes.length)});});
 const nodes=map.nodes.map((n,i)=>{const p=place.get(n.area),a=hash(n.id)*Math.PI*2,d=Math.sqrt(hash(`${n.id}#`))*p.spread;
  return {...n,x:+(p.x+Math.cos(a)*d).toFixed(4),y:+((lvl[i]/top)*1.6-0.8+(hash(`${n.id}^`)-0.5)*0.06).toFixed(4),z:+(p.z+Math.sin(a)*d).toFixed(4),level:lvl[i],usedBy:indeg[i]};});
 return {...map,nodes,areas:order.map(([name,count])=>({name,count}))};
}

// The node a path falls in: the file itself, or its folder when the map is drawn by folder.
export function nodeIdFor(ids,path){
 if(ids.has(path))return path;
 const parts=path.split('/');for(let k=parts.length-1;k>=1;k--){const d=parts.slice(0,k).join('/');if(ids.has(d))return d;}
 return null;
}
/* Where each file a PR changes stands against today's main. An open PR's renamed file is still at its old path on main,
   and a file it adds is not on main yet. A landed PR's files are on main unless it, or a later change, removed them. */
export function classifyFile(file,{ids,tree,large,open,after=false,otherBase=false}){
 const path=open&&file.status==='renamed'&&file.prev?file.prev:file.path;
 if(otherBase)return {...file,kind:'other-base'};
 if(after)return {...file,kind:'after'};
 if(!tree.has(path))return {...file,kind:open?(file.status==='added'?'new':'missing'):(file.status==='removed'?'removed':'gone')};
 if(!SOURCE.test(path))return {...file,kind:'not-source'};
 if(VENDORED.test(path))return {...file,kind:'vendored'};
 if(large.has(path))return {...file,kind:'too-large'};
 const node=nodeIdFor(ids,path);
 return node?{...file,kind:'map',node,...(open&&file.status==='removed'?{removing:true}:{})}:{...file,kind:'missing'};
}

/* Warp Speed's own shallow copy of the default branch: one commit, no checkout, large files left on GitHub. Source files are
   read straight from git, and git is told never to fetch a missing file, so reading cannot pull the full history. */
async function git(dir,args,opts={}){return (await exec('git',dir?['-C',dir,...args]:args,{maxBuffer:256*1024*1024,timeout:300000,...opts})).stdout;}
async function syncCopy(repo,dir,branch=''){
 const url=`https://github.com/${repo}.git`;
 try{await stat(join(dir,'.git'));await git(dir,['fetch','--quiet','--depth','1','--filter=blob:limit=1m','origin',branch||'HEAD']);return (await git(dir,['rev-parse','FETCH_HEAD'])).trim();}
 catch(e){if(e.code&&e.code!=='ENOENT'&&!/No such file|not a git/i.test(String(e.stderr||e.message)))throw e;}
 await mkdir(dirname(dir),{recursive:true});
 await git('',['clone','--quiet','--depth','1','--single-branch','--no-checkout','--filter=blob:limit=1m',...(branch?['--branch',branch]:[]),url,dir]);
 return (await git(dir,['rev-parse','HEAD'])).trim();
}
function readBlobs(dir,list){
 return new Promise((resolve,reject)=>{
  const p=spawn('git',['-C',dir,'cat-file','--batch'],{env:{...process.env,GIT_NO_LAZY_FETCH:'1'}}),chunks=[];
  p.stdout.on('data',c=>chunks.push(c));p.on('error',reject);
  p.on('close',()=>{const buf=Buffer.concat(chunks),out=new Map();let at=0;
   for(const {oid,path} of list){const nl=buf.indexOf(10,at);if(nl<0)break;const head=buf.slice(at,nl).toString();at=nl+1;
    const m=/^(\w+) (\w+) (\d+)$/.exec(head);if(!m)continue;const size=Number(m[3]);out.set(path,buf.slice(at,at+size).toString('utf8'));at+=size+1;}
   resolve(out);});
  p.stdin.end(list.map(x=>x.oid).join('\n')+'\n');
 });
}
// A branch other than the default one gets its own copies.
const ids=(repo,branch='')=>repo.toLowerCase().replace('/','--')+(branch?`--${branch.toLowerCase().replace(/[^\w.-]+/g,'-')}`:'');
export async function readCodeMap(repo,dataDir,{fresh=false,branch=''}={}){
 const id=ids(repo,branch),dir=join(dataDir,'codemap',id),cache=join(dataDir,'codemap',`${id}.json`),treeCache=join(dataDir,'codemap',`${id}.tree.json`);
 let old=null;try{old=JSON.parse(await readFile(cache,'utf8'));}catch{}
 if(old?.version!==MAP_VERSION)old=null;
 if(old&&!fresh&&Date.now()-Date.parse(old.checkedAt)<10*60e3)return old;
 const sha=await syncCopy(repo,dir,branch);
 const commitAt=(await git(dir,['show','-s','--format=%cI',sha])).trim();
 branch||=(await git(dir,['symbolic-ref','--short','HEAD']).catch(()=>'')).trim();
 if(old&&old.sha===sha){const kept={...old,checkedAt:new Date().toISOString()};await writeFile(cache,JSON.stringify(kept));return kept;}
 const tree=(await git(dir,['ls-tree','-r','--full-tree',sha])).split('\n').map(l=>/^\d+ blob (\w+)\t(.+)$/.exec(l)).filter(Boolean).map(m=>({oid:m[1],path:m[2]}));
 const src=tree.filter(t=>isSource(t.path)),texts=await readBlobs(dir,src);
 const extra=await readBlobs(dir,tree.filter(t=>t.path==='go.mod'||/(?:^|\/)tsconfig[^/]*\.json$/.test(t.path)));
 const goModule=/^module\s+(\S+)/m.exec(extra.get('go.mod')||'')?.[1]||'';
 const outDirs=tsOutDirs([...extra].filter(([p])=>p!=='go.mod').map(([path,text])=>({path,text})));
 const files=src.filter(t=>texts.has(t.path)).map(t=>({path:t.path,text:texts.get(t.path)}));
 const paths=new Set(tree.map(t=>t.path));
 const map=layoutMap(buildMap(files,{goModule,tree:paths,outDirs}));
 const large=src.filter(t=>!texts.has(t.path)).map(t=>t.path);
 const out={version:MAP_VERSION,repo,sha,branch,commitAt,checkedAt:new Date().toISOString(),builtAt:new Date().toISOString(),treeFiles:tree.length,sourceFiles:files.length,
  vendored:tree.filter(t=>SOURCE.test(t.path)&&VENDORED.test(t.path)).length,large,...map};
 await writeFile(treeCache,JSON.stringify({sha,paths:[...paths]}));
 await writeFile(cache,JSON.stringify(out));
 return out;
}
/* How often each file changed on the default branch in the last days, and by how many people. History comes from a
   second copy holding commits and folder listings only, no file contents, so it stays small. Renames are not followed:
   following them needs file contents. */
const churnCache=new Map();
export async function readChurn(repo,dataDir,{days=90,branch=''}={}){
 const id=ids(repo,branch),dir=join(dataDir,'codemap',`${id}.history`),key=`${id}:${days}`;
 const hit=churnCache.get(key);if(hit&&Date.now()-hit.at<60*60e3)return hit.data;
 /* The oldest commit fetched has no parent here, so git would list every file as added by it. History is fetched a
    week past the window and those boundary commits are skipped. */
 const since=new Date(Date.now()-days*864e5).toISOString().slice(0,10),reach=new Date(Date.now()-(days+7)*864e5).toISOString().slice(0,10),url=`https://github.com/${repo}.git`;
 try{await stat(join(dir,'HEAD'));await git(dir,['fetch','--quiet','--filter=blob:none',`--shallow-since=${reach}`,'origin',`+${branch||'HEAD'}:refs/heads/warpspeed-history`]);}
 catch(e){
  if(e.code&&e.code!=='ENOENT'&&!/No such file|not a git/i.test(String(e.stderr||e.message)))throw e;
  await mkdir(dirname(dir),{recursive:true});
  await git('',['clone','--quiet','--bare','--single-branch','--filter=blob:none',`--shallow-since=${reach}`,...(branch?['--branch',branch]:[]),url,dir]);
  await git(dir,['update-ref','refs/heads/warpspeed-history','HEAD']);
 }
 const log=await git(dir,['log','refs/heads/warpspeed-history',`--since=${since}`,'--no-renames','--no-merges','--name-only','--format=%x00%H%x09%aE%x09%cI'],{env:{...process.env,GIT_NO_LAZY_FETCH:'1'}});
 const shallow=new Set((await readFile(join(dir,'shallow'),'utf8').catch(()=>'')).split('\n').filter(Boolean));
 const files={},people=new Set();let commits=0,first=null,last=null;
 for(const chunk of log.split('\0').slice(1)){
  const [head,...names]=chunk.split('\n'),[sha,author,at]=head.split('\t');if(shallow.has(sha))continue;commits++;people.add(author);
  if(!last)last=at;first=at;
  for(const n of names.filter(Boolean)){const f=files[n]||(files[n]={commits:0,authors:new Set()});f.commits++;f.authors.add(author);}
 }
 const data={days,since,commits,people:people.size,first,last,files:Object.fromEntries(Object.entries(files).map(([p,f])=>[p,[f.commits,f.authors.size]]))};
 churnCache.set(key,{at:Date.now(),data});
 return data;
}
export async function readCodeTree(repo,dataDir,{branch=''}={}){
 try{return JSON.parse(await readFile(join(dataDir,'codemap',`${ids(repo,branch)}.tree.json`),'utf8'));}catch{return null;}
}
