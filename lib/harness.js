import {readFile,readdir,stat} from 'node:fs/promises';
import {join,relative,sep,dirname} from 'node:path';

export function frontMatter(text=''){
 const front=/^---\n([\s\S]*?)\n---\n?/.exec(text),meta=front?.[1]||'';
 const field=k=>{
  const m=new RegExp(`^${k}:[ \\t]*(.*)$`,'m').exec(meta);if(!m)return '';
  let v=m[1].trim();
  if(/^[>|]-?$/.test(v)){const rest=meta.slice(m.index+m[0].length).split('\n');const lines=[];for(const l of rest.slice(1)){if(!/^\s+\S/.test(l))break;lines.push(l.trim());}v=lines.join(' ');}
  return v.replace(/^["']|["']$/g,'');
 };
 const title=/^#\s+(.+)$/m.exec(front?text.slice(front[0].length):text)?.[1]?.trim()||'';
 return {name:field('name'),description:field('description'),title};
}
const brief=(s,n=170)=>{const t=String(s||'').replace(/\s+/g,' ').trim();if(t.length<=n)return t;const cut=t.slice(0,n);return cut.slice(0,cut.lastIndexOf(' ')>n*.6?cut.lastIndexOf(' '):n).replace(/[,;:.]$/,'')+'…';};
const posix=p=>p.split(sep).join('/');

async function libraryDoc(library,path){
 const [text,info]=await Promise.all([readFile(path,'utf8'),stat(path)]);
 const f=frontMatter(text);
 return {id:posix(relative(library,path)),path,name:f.name||f.title,title:f.title,description:brief(f.description),updatedAt:info.mtime.toISOString()};
}
async function mdFiles(dir){
 const out=[];
 for(const e of await readdir(dir,{withFileTypes:true}).catch(()=>[])){
  if(e.isSymbolicLink())continue;
  const p=join(dir,e.name);
  if(e.isDirectory())out.push(...await mdFiles(p));else if(e.isFile()&&e.name.endsWith('.md'))out.push(p);
 }
 return out;
}

// Names the adapter routes to are the inherited skills a run is told to load; the rest are available only.
export function routedNames(adapterText,names){
 const t=adapterText.toLowerCase();
 return new Set(names.filter(n=>n&&new RegExp(`(^|[^\\w-])${n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}([^\\w-]|$)`).test(t)));
}

async function localRepoSkills(checkout){
 const agents=await stat(join(checkout,'AGENTS.md')).then(()=>true,()=>false);
 const skills=[];
 for(const dir of ['.agents/skills','.claude/skills']){
  for(const e of await readdir(join(checkout,dir),{withFileTypes:true}).catch(()=>[])){
   if(!e.isDirectory())continue;
   const text=await readFile(join(checkout,dir,e.name,'SKILL.md'),'utf8').catch(()=>null);if(text==null)continue;
   const f=frontMatter(text);
   if(!skills.some(s=>s.name===(f.name||e.name)))skills.push({name:f.name||e.name,description:brief(f.description,140),path:`${dir}/${e.name}/SKILL.md`});
  }
  if(skills.length)break;
 }
 return {agents,skills};
}
async function githubRepoSkills(repo,gh){
 const list=async path=>JSON.parse(await gh(['api',`repos/${repo}/contents/${path}`]).catch(()=>'[]'));
 const [root,dir]=await Promise.all([list(''),list('.agents/skills')]);
 return {agents:Array.isArray(root)&&root.some(e=>e.name==='AGENTS.md'),skills:(Array.isArray(dir)?dir:[]).filter(e=>e.type==='dir').map(e=>({name:e.name,description:'',path:`.agents/skills/${e.name}/SKILL.md`}))};
}

export async function projectHarness({library,project,checkout,gh}){
 const pulsar=await libraryDoc(library,join(library,'pulsar/SKILL.md')).catch(()=>null);
 let adapter=null,adapterText='',references=0;
 if(project?.adapter){
  adapter=await libraryDoc(library,project.adapter).catch(()=>null);
  const files=await mdFiles(dirname(project.adapter));
  references=files.length-1;
  adapterText=(await Promise.all(files.map(f=>readFile(f,'utf8').catch(()=>'')))).join('\n');
 }
 if(adapter)adapter.references=Math.max(0,references);
 let repo={agents:false,skills:[]},source='';
 if(checkout){repo=await localRepoSkills(checkout);source='Local checkout';}
 if(!repo.agents&&!repo.skills.length&&project?.provider==='github'&&gh){repo=await githubRepoSkills(project.repo,gh).catch(()=>repo);source=`${project.repo} default branch`;}
 const routed=routedNames(adapterText,repo.skills.map(s=>s.name));
 const skills=repo.skills.map(s=>({...s,routed:routed.has(s.name)})).sort((a,b)=>b.routed-a.routed||a.name.localeCompare(b.name));
 const base=project?.provider==='github'?`https://github.com/${project.repo}/blob/HEAD/`:'';
 return {
  pulsar,adapter,
  inherited:{repo:project?.repo||'',source,agents:repo.agents?{path:'AGENTS.md',url:base&&base+'AGENTS.md'}:null,skills:skills.map(s=>({...s,url:base&&base+s.path}))},
  observedAt:new Date().toISOString()
 };
}
