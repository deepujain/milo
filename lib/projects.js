import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
export async function discoverProjects(root) {
  const projects = new Map();
  const untracked = new Set();
  let registry='';
  try { registry=await readFile(join(root,'references/project-contribution-limits.md'),'utf8'); } catch {}
  for(const line of registry.split('\n')) {
    const cells=line.split('|').map(x=>x.trim());
    if(cells.length<5 || !/^[\w.-]+\/[\w.-]+$/.test(cells[2]))continue;
    const repo=cells[2];
    if (/^untracked$/i.test(cells[3]) && !/dashboard visible/i.test(line)) { untracked.add(repo.toLowerCase()); continue; }
    projects.set(repo.toLowerCase(),{id:repo.toLowerCase().replaceAll('/','--'),name:cells[1],queueTracked:true,contributionLimit:/^\d+$/.test(cells[3])?Number(cells[3]):null,repo,provider:'github',url:`https://github.com/${repo}`,repairOnly:/repair only|cold vault/i.test(line),contributionPaused:/^untracked$/i.test(cells[3]),adapter:null});
  }
  async function walk(dir,depth=0){
    if(depth>3)return;
    const entries=await readdir(dir,{withFileTypes:true});
    const isProjectRoot=entries.some(entry=>entry.isFile()&&entry.name==='SKILL.md');
    for(const entry of entries){
      if(entry.isDirectory() && !isProjectRoot && !['references','agents'].includes(entry.name))await walk(join(dir,entry.name),depth+1);
      if(entry.isFile()&&entry.name==='SKILL.md'){
        const file=join(dir,entry.name),text=await readFile(file,'utf8');
        const slug=relative(join(root,'projects'),dir);
        if(slug==='oss-contribution-readme')continue;
        const canonical=/(?:Canonical repository|Upstream repo|\*\*Repo:\*\*)[^\n]*?(https:\/\/[^\s)\]`]+|`?[\w.-]+\/[\w.-]+`?)/i.exec(text);
        const github=canonical?.[1]?.replaceAll('`','') || /https:\/\/github\.com\/[\w.-]+\/[\w.-]+/.exec(text)?.[0];
        if(!github)continue;
        const isGitlab=github.startsWith('https://')&&!github.startsWith('https://github.com/');
        const repo=github.replace(/^https:\/\/[^/]+\//,'').replace(/\.git$/,'').replace(/\/$/,'');
        if(!/^[\w.-]+\/[\w.-]+$/.test(repo))continue;
        if (untracked.has(repo.toLowerCase())) continue;
        const old=projects.get(repo.toLowerCase());
        const name=old?.name || slug.split('/').pop().split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');
        projects.set(repo.toLowerCase(),{...old,queueTracked:old?.queueTracked===true,id:repo.toLowerCase().replaceAll('/','--'),name,repo,provider:isGitlab?'gitlab':'github',url:isGitlab?github:`https://github.com/${repo}`,repairOnly:old?.repairOnly||/## (?:Cold vault|Active scope): repair only/i.test(text),draftExitOptIn:/^[-*]?\s*Draft exit: eligible for opt-in automation after a clean repair\b/mi.test(text),adapter:file});
      }
    }
  }
  await walk(join(root,'projects'));
  return [...projects.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
