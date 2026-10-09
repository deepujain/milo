import {copyFile,link,mkdir,readdir,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {runLogText,runReportText} from './run-log.js';
import {findSession,runContext} from './run-context.js';

// Every finished run is kept under archive/<project>/<pr>/<date>/<action>-<n>/ so the whole life of a PR, from first
// repair to landing, can be read in one place. A run that names no PR is kept under the project's "project" folder.

const PR_URL=/https:\/\/github\.com\/([^\s/]+\/[^\s/]+)\/pull\/(\d+)/g;
const safe=s=>String(s).toLowerCase().replace(/[^\w.-]+/g,'-').replace(/^-+|-+$/g,'')||'unknown';
const localDay=iso=>{const d=new Date(iso||Date.now());return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
export const runWord=run=>safe(run.kind==='review'?'review':run.intent==='self-improve'?'self-improve':run.action||run.kind||'run');

export function runTargets(run,{prs=[],projects=[]}={}){
 const byRepo=repo=>projects.find(p=>String(p.repo).toLowerCase()===String(repo).toLowerCase());
 const out=new Map(),put=(repo,number)=>{const p=byRepo(repo);out.set(`${String(repo).toLowerCase()}#${number}`,{project:safe(p?.id||repo),pr:String(number)});};
 for(const id of [run.prId,...(run.prIds||[])].filter(Boolean)){const pr=prs.find(x=>x.id===id);if(pr)put(pr.repo,pr.number);}
 for(const u of [run.command||'',...(run.reviewUrls||[])])for(const m of String(u).matchAll(PR_URL))put(m[1],m[2]);
 if(out.size)return [...out.values()];
 const repos=(run.scope||[]).filter(s=>/^[^\s/]+\/[^\s/]+$/.test(s));
 return (repos.length?repos:['unknown']).map(r=>({project:safe(byRepo(r)?.id||r),pr:'project'}));
}

async function slot(dir,word){
 const names=await readdir(dir).catch(()=>[]);
 const used=names.map(n=>n.match(new RegExp(`^${word}-(\\d+)$`))).filter(Boolean).map(m=>+m[1]);
 return join(dir,`${word}-${used.length?Math.max(...used)+1:1}`);
}

export const prArchiveDir=(dataDir,pr,projects=[])=>{const p=projects.find(x=>String(x.repo).toLowerCase()===String(pr.repo).toLowerCase());return join(dataDir,'archive',safe(p?.id||pr.repo),String(pr.number));};

export async function writePRRecord(pr,{dataDir,projects}){
 const dir=prArchiveDir(dataDir,pr,projects);
 await mkdir(dir,{recursive:true});
 await writeFile(join(dir,'pr.json'),JSON.stringify({...pr,recordedAt:new Date().toISOString()},null,1));
 return dir;
}

export const selfImprovePrompt=(dir,pr,root)=>`
SELF-IMPROVE: ${pr.url} has ${pr.state==='MERGED'?'merged':'closed without merging'}. Its full record is in ${dir}: pr.json is its final state as Pulsar last saw it, and each run on it has a folder <date>/<action>-<n>/ with agent-log.txt, report.md, run.json, context.json (what filled the context window) and session.jsonl (the Codex session). Read every run in date order, then the PR's reviews, comments and CI history on GitHub, and find where the runs cost rounds: findings reviewers raised that the runs missed, repairs repeated across runs, failing checks a local run could have caught, guidance read but never used, cut command outputs and context pressure.
Turn those into guidance with the Regularized learning rules in ${root}/library/references/continuous-learning.md: generalize or reject, at most three edits, each citing this PR's evidence, each paying for its context, and prune in the same pass. Edit only this Pulsar library (the project adapter or shared references). Never change the PR, its repository, GitHub or the archive.
Report each candidate lesson as adopted, logged only, merged or rejected with its evidence, and the net line change per file. Finally add one fenced pulsar-learn JSON block: {"pr":${pr.number},"lessons":[{"lesson":"one line","state":"adopted|logged|merged|rejected","file":"library path, for adopted or merged","evidence":"run folder, review or check that shows it"}],"netLines":{"library path":0}}`;

const meta=run=>{const {progress,output,report,diagnostics,...rest}=run;return rest;};

export async function archiveRun(run,{dataDir,root,prs,projects}){
 if(!run||run.status==='running')return run?.archive||[];
 const base=join(dataDir,'archive'),day=localDay(run.startedAt),word=runWord(run);
 const dirs=run.archive?.length?run.archive:await Promise.all(runTargets(run,{prs,projects}).map(t=>slot(join(base,t.project,t.pr,day),word)));
 const [log,report]=[await runLogText(dataDir,run),runReportText(run)];
 const ctx=run.threadId&&run.agent!=='cursor'?await runContext(run,root).catch(()=>null):null;
 const session=run.threadId&&run.agent!=='cursor'?await findSession(run.threadId,run.startedAt):null;
 for(const dir of dirs){
  await mkdir(dir,{recursive:true});
  await writeFile(join(dir,'agent-log.txt'),log);
  await writeFile(join(dir,'report.md'),report);
  await writeFile(join(dir,'run.json'),JSON.stringify(meta(run),null,1));
  if(ctx&&!ctx.error)await writeFile(join(dir,'context.json'),JSON.stringify(ctx));
  if(session){const to=join(dir,'session.jsonl');await rm(to,{force:true});await link(session,to).catch(()=>copyFile(session,to)).catch(()=>{});}
 }
 return dirs;
}
