// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {COMMAND_MAILBOX_VERSION} from './command-mailbox.js';
import {copyFile,lstat,mkdir,mkdtemp,open,readdir,readFile,rename,rm,stat,utimes} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {prArchiveDir} from './run-archive.js';
import {keptShot,shotFile} from './evidence.js';
import {handoffClear} from '../public/pr-status.js';
import {e2eScenarios} from '../public/readiness.js';
import {testingComment} from '../public/public-text.js';
import {joinSides} from './png-join.js';
export {testingComment};

// Before and after pictures, the problem the PR solves in plain words, and the comment that goes with them live in the PR's archive, under testing/, named
// <pr>-before.png and <pr>-after.png, so a download keeps a name that says which PR and which side it is.
export const TESTING_IMAGE=/^[\w.-]+\.(?:png|jpe?g|webp|gif)$/i;
export const TESTING_COMMENT='comment.md',TESTING_PROBLEM='problem.md';
const TRANSIENT_TEST_ERROR=/502 Bad Gateway|503 Service Unavailable|504 Gateway Timeout|upstream provider transport failure|client error \(Connect\)|ECONNRESET|ETIMEDOUT|socket hang up/i;
const transientTestRetry=(pr,runs,run)=>Boolean(run?.status==='failed'&&TRANSIENT_TEST_ERROR.test(String(run.error||''))&&runs.filter(r=>r.intent==='testing'&&r.prIds?.includes(pr.id)&&(r.head||r.prHeads?.[pr.id])===pr.headRefOid&&r.status==='failed').length<=2);
// A pre-upgrade tooling failure never ran the comparison. Treat it as
// retryable once, on the same head, under the normal spare-worker policy.
function registrationRetry(pr,run){
 const result=run?.prNext?.[pr.number];
 if(run?.status==='completed'&&!run.nativeTestingCards&&result?.outcome==='tooling'&&
    /macOS|sandbox/i.test(result.reason)&&/browser/i.test(result.reason)&&/evidence cards?|terminal (?:output|transcript)/i.test(result.reason))return true;
 return run?.status==='completed'&&((run.commandMailboxVersion||0)<COMMAND_MAILBOX_VERSION||
  run.codexSandbox==='read-only'&&run.permissions?.fullAccess===true)&&result?.outcome==='tooling'&&
  /worker registration|register the command|worker pool/i.test(result.reason)&&
  /sandbox|EPERM|EACCES|operation not permitted/i.test(result.reason);
}
// A restart or transient provider transport error (502/503/504/connect) that cut the test short failed nothing, so it retries (up to twice on transport errors).
export function retryAutoTest(pr,runs){
 const saved=pr.autoTest;
 if(saved?.head!==pr.headRefOid||!saved.runId)return false;
 const cut=runs.find(r=>r.id===saved.runId&&r.intent==='testing'&&r.prIds?.includes(pr.id));
 return Boolean(cut&&((cut.status==='interrupted'&&!cut.resumeTest)||registrationRetry(pr,cut)||transientTestRetry(pr,runs,cut)));
}
// The newest test of this head that ended, completed, failed or stopped, so the scheduler never starts it again (unless it failed on a retryable transport error).
export const testedHead=(pr,runs)=>(r=>r&&['completed','failed','stopped'].includes(r.status)&&!registrationRetry(pr,r)&&!transientTestRetry(pr,runs,r)?r:null)(runs.find(r=>r.intent==='testing'&&r.prIds?.includes(pr.id)&&(r.head||r.prHeads?.[pr.id])===pr.headRefOid));
/* Idle time for the test: the PR only waits on others, ready for review, at review or at a maintainer's approval. A draft is
   idle only at a maintainer's approval; otherwise its own work is not done. */
export function autoTestIdle(pr,{entry=null,approval=null,approvalWait=()=>false}={}){
 if(approval)return true;
 if(pr.isDraft)return false;
 const waiting=entry?.state==='waiting'&&['reviewers','maintainer'].includes(entry.owner);
 return (waiting||pr.readiness?.head===pr.headRefOid&&pr.readiness?.state==='handoff')&&handoffClear(pr)||Boolean(approvalWait());
}
const TYPES={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif'};
export const testingDir=(dataDir,pr,projects)=>join(prArchiveDir(dataDir,pr,projects),'testing');
export const testingType=name=>TYPES[String(name).split('.').pop().toLowerCase()]||'application/octet-stream';
export const testingNextDir=(dataDir,pr,projects)=>join(prArchiveDir(dataDir,pr,projects),'testing-next');

// Testing evidence lives outside the checkout. Keep its timestamps for
// publication checks and never replace a newer local report.
export async function restoreTestingPair(source,dest,number){
 if(!Number.isSafeInteger(number)||number<1||source===dest)return false;
 const exists=path=>lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
 if(await exists(dest)||!(await exists(source))?.isDirectory())return false;
 const names=[number+'-before.png',number+'-after.png',TESTING_COMMENT,TESTING_PROBLEM];
 const files=[];
 for(const name of names){
  const from=join(source,name),s=await exists(from);
  if(!s&&name.endsWith('.md'))continue;
  if(!s?.isFile()||!s.size||s.nlink!==1||s.size>10*1024*1024)return false;
  files.push({name,from,s});
 }
 await mkdir(dirname(dest),{recursive:true});
 const stage=await mkdtemp(dest+'-restore-');
 try{
  for(const {name,from,s} of files){
   const to=join(stage,name);
   await copyFile(from,to);
   await utimes(to,s.atime,s.mtime);
  }
  if(await exists(dest))return false;
  await rename(stage,dest);
  return true;
 }finally{await rm(stage,{recursive:true,force:true});}
}

// A run writes into testing-next; a run that ends without pictures must not wipe pictures an earlier run saved.
export async function settleTesting(next,dir){
 const files=await readdir(next).catch(()=>[]);
 // Redirecting a renderer's stdout creates a file even when the renderer fails.
 // An empty or half-rendered comparison must never displace a usable pair.
 for(const name of files.filter(n=>TESTING_IMAGE.test(n))){
  const path=join(next,name),s=await lstat(path);
  if(s.isSymbolicLink()||s.isFile()&&!s.size)await rm(path);
 }
 const fresh=await readdir(next).catch(()=>[]),prior=await readdir(dir).catch(()=>[]);
 const pics=names=>names.some(n=>TESTING_IMAGE.test(n));
 if(fresh.length&&(pics(fresh)||!pics(prior))&&(!testingPairs(prior).length||testingPairs(fresh).length)){
  await rm(dir,{recursive:true,force:true});await rename(next,dir);return true;
 }
 await rm(next,{recursive:true,force:true});return false;
}

// The agent's sandbox cannot write brev's sign-in, so Milo creates the instance, waits for it and deletes it; the agent only uses ssh.
export const brevName=(n,now=Date.now())=>`ws-${n}-test-${now.toString(36)}`;
export function brevReady(ls,name){
 const row=String(ls).split('\n').map(l=>l.trim().split(/\s+/)).find(c=>c[0]===name);
 return row?{running:row[1]==='RUNNING',ready:row[1]==='RUNNING'&&row[3]==='READY',status:row[1]}:null;
}

/* The agent's sandbox cannot reach Brev either, so Milo reads `brev search gpu --json` for it: the cheapest type of each
   GPU shape under the hourly cap, one line each, cheapest first. */
export function brevCatalog(json,max,limit=40){
 let rows;try{rows=JSON.parse(String(json||'[]'));}catch{return [];}
 if(!Array.isArray(rows))return [];
 const best=new Map();
 for(const r of rows){
  const price=Number(r?.price_per_hour);if(!r?.type||!/^[\w.:-]+$/.test(r.type)||!(price>0&&price<=max))continue;
  const key=[r.gpu_name,r.gpu_count,r.vram_per_gpu_gb,r.arch].join('|');
  if(!best.has(key)||price<best.get(key).price)best.set(key,{...r,price});
 }
 return [...best.values()].sort((a,b)=>a.price-b.price).slice(0,limit).map(r=>`${r.type}: ${r.gpu_count}x ${r.gpu_name}, ${r.vram_per_gpu_gb} GB each${r.capability?`, compute ${Number(r.capability).toFixed(1)}`:''}, ${r.arch||'x86_64'}, $${r.price.toFixed(2)}/hr`);
}

/* One provider can be out of the approved type for a long time, so the create also tries up to two types with the same GPU
   count, memory and architecture, no lower compute capability, under the same hourly cap, cheapest first. */
// brev create ends every failed type with a stack frame and then the reason, such as "Credits are exhausted.".
export function brevCreateReason(out){
 const reasons=[...String(out||'').matchAll(/Failed:[\s\S]*?\n:\s*([^\n]{3,300})/g)].map(m=>m[1].trim().replace(/\.$/,''));
 return [...new Set(reasons)].join('; ')+(reasons.length?'.':'');
}
export function brevFallbacks(json,type,max,limit=2,known=[]){
 let rows;try{rows=JSON.parse(String(json||'[]'));}catch{return [type];}
 if(!Array.isArray(rows))return [type];
 // A type with no capacity drops out of the catalog, so its shape comes from the last time it was listed.
 const base=rows.find(r=>r?.type===type)||known.find(r=>r?.type===type);if(!base)return [type];
 const cap=r=>Number(r.capability)||0;
 const same=rows.filter(r=>r?.type!==type&&/^[\w.:-]+$/.test(r?.type||'')&&r.gpu_count===base.gpu_count&&Number(r.vram_per_gpu_gb)>=Number(base.vram_per_gpu_gb)&&(r.arch||'x86_64')===(base.arch||'x86_64')&&!(cap(r)&&cap(base)&&cap(r)<cap(base))&&Number(r.price_per_hour)>0&&Number(r.price_per_hour)<=max)
  .sort((a,b)=>a.price_per_hour-b.price_per_hour).slice(0,limit).map(r=>r.type);
 return [type,...same];
}

const SIDE=['before','after'];
const sideOf=name=>SIDE.find(s=>new RegExp(`(?:^|[-_.])${s}(?:[-_.]|$)`,'i').test(name))||'';
const order=f=>{const i=SIDE.indexOf(f.side);return i<0?SIDE.length:i;};

/* <pr>-before-after.png is not saved: it is joined on request from the saved pairs, matched by name the way the Testing
   window pairs them (14127-before-2.png with 14127-after-2.png), so the evidence goes on GitHub as one upload. */
export const combinedName=n=>`${n}-before-after.png`;
export function testingPairs(names){
 const key=n=>n.replace(/-(before|after)(?=[-.])/i,''),rows=new Map();
 for(const name of names){if(!/\.png$/i.test(name)||name===combinedName(name.split('-')[0]))continue;const side=sideOf(name);if(!side)continue;const k=key(name);rows.set(k,{...rows.get(k),[side]:name});}
 return [...rows].filter(([,r])=>r.before&&r.after).sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true})).map(([,r])=>[r.before,r.after]);
}
export async function combinedTesting(dir){
 const pairs=testingPairs(await readdir(dir).catch(()=>[]));
 if(!pairs.length)return null;
 return joinSides(await Promise.all(pairs.map(p=>Promise.all(p.map(n=>readFile(join(dir,n)))))));
}

// A PNG's width and height from its header, so the window can lay the pictures out before they load.
export function pngSize(buf){
 if(buf.length<24||buf.readUInt32BE(0)!==0x89504e47||buf.toString('latin1',12,16)!=='IHDR')return null;
 return {width:buf.readUInt32BE(16),height:buf.readUInt32BE(20)};
}
async function sizeOf(path){
 const f=await open(path,'r').catch(()=>null);if(!f)return null;
 try{const buf=Buffer.alloc(24);await f.read(buf,0,24,0);return pngSize(buf);}finally{await f.close();}
}
export async function readTesting(dir){
 const names=await readdir(dir).catch(()=>[]);
 const images=(await Promise.all(names.filter(n=>TESTING_IMAGE.test(n)).map(async name=>{const s=await stat(join(dir,name)),px=await sizeOf(join(dir,name));return {name,side:sideOf(name),size:s.size,...(px&&{width:px.width,height:px.height}),at:s.mtime.toISOString()};})))
  .filter(image=>image.size>0).sort((a,b)=>order(a)-order(b)||a.name.localeCompare(b.name));
 const text=async name=>names.includes(name)?{body:(await readFile(join(dir,name),'utf8')).trim(),at:(await stat(join(dir,name))).mtime.toISOString()}:{body:'',at:null};
 const [comment,problem]=await Promise.all([text(TESTING_COMMENT),text(TESTING_PROBLEM)]);
 const at=[...images.map(f=>f.at),comment.at,problem.at].filter(Boolean).sort().at(-1)||null;
 return {dir,images,problem:problem.body,comment:testingComment(comment.body),commentAt:comment.at,at};
}

// A completed build or repair may already have captured both sides for this exact PR head.
export async function savedTestingComparison(dataDir,pr,runs){
 const head=pr.headRefOid;
 if(!/^[0-9a-f]{40}$/i.test(head||''))return null;
 for(const run of runs){
  const pack=run.evidence?.[head];
  if(run.status!=='completed'||!run.prIds?.includes(pr.id)||!pack?.shots?.length)continue;
  const shotSide=shot=>/^(before|after)\b/i.exec(shot.label||'')?.[1].toLowerCase()||sideOf(String(shot.path||'').split('/').at(-1));
  const pair=SIDE.map(side=>pack.shots.find(shot=>shotSide(shot)===side));
  if(pair.some(shot=>!shot)||pair[0]===pair[1])continue;
  const files=await Promise.all(pair.map(shot=>keptShot(join(dataDir,'evidence',run.id),shot).then(file=>file||shotFile(shot.path))));
  if(files.some(file=>!file)||files[0].body.equals(files[1].body))continue;
  const at=pack.at||run.finishedAt;
  return {head,at,runId:run.id,images:files.map(({body,type},i)=>({
   name:`${pr.number}-${SIDE[i]}.${{ 'image/png':'png','image/jpeg':'jpg','image/webp':'webp' }[type]}`,
   side:SIDE[i],label:pair[i].label,size:body.length,...pngSize(body),at,body,type
  }))};
 }
 return null;
}

/* When a test saved no pictures, the PR still shows what was tested on its head: the scenario runs dispatched for it
   (live E2E in the project's own CI) and the agent's reproduction. Check status is already on the PR and an excuse is not
   a test, so neither is posted; with nothing tested on the head there is no comment at all. */
const plain=s=>String(s||'').replace(/\s*[\u2014\u2013]\s*/g,', ').replace(/\s+/g,' ').trim();
const FAILED_BEFORE=/fail|error|exit(?:ed)? (?:code )?[1-9]|crash|throw|reject|denied|timed? ?out/i;
const REGRESSION_FAILED=/^(?:fail(?:ed)?|error)\b|\b(?:assertion failed|[1-9]\d* (?:tests? )?failed|exit(?:ed)?[ =]+[1-9]\d*)\b/i;
const REGRESSION_PASSED=/^(?:pass(?:ed)?|ok|success)\b|\b(?:all (?:tests? )?pass(?:ed)?|[1-9]\d* (?:tests? )?passed|exit(?:ed)?[ =]+0)\b/i;
const INCOMPLETE=/\b(?:not|never)\s+(?:run|tested|verified|pass(?:ed|es)?)\b|\b(?:blocked|skipped|permission denied|could not run)\b/i;
const HEAD_FAILED=/\b(?:[1-9]\d* (?:tests? )?(?:failed|failures?)|assertion failed|exit(?:ed)?[ =]+[1-9]\d*)\b|\bfailed\s*:/i;

export async function savedTestingPlan(dataDir,pr,runs){
 const head=pr.headRefOid;
 if(!/^[0-9a-f]{40}$/i.test(head||''))return null;
 const comparison=await savedTestingComparison(dataDir,pr,runs);
 const candidates=runs.filter(r=>r.status==='completed'&&r.prIds?.includes(pr.id)&&r.evidence?.[head]?.repro);
 const receipt=r=>{
  const repro=r.evidence[head].repro;
  const proof=r.prNext?.[pr.number]?.proof||[];
  const passed=step=>proof.some(p=>p.step===step&&p.state==='passed');
  return repro.command&&repro.before&&repro.after&&repro.before!==repro.after&&!INCOMPLETE.test(repro.before)&&!INCOMPLETE.test(repro.after)&&
   !REGRESSION_PASSED.test(repro.before)&&!HEAD_FAILED.test(repro.after)&&
   (REGRESSION_FAILED.test(repro.before)||passed('reproduce'))&&(REGRESSION_PASSED.test(repro.after)||passed('fixed'));
 };
 const run=candidates.find(r=>r.id===comparison?.runId&&receipt(r))||candidates.find(receipt);
 if(!run)return null;
 const {command,before,after}=run.evidence[head].repro;
 const gaps=(run.prNext?.[pr.number]?.proof||[]).filter(p=>['failed','env-blocked','not-run'].includes(p.state)).map(p=>p.detail||p.step);
 const paired=run.id===comparison?.runId;
 if(paired&&!gaps.length)return {head,covered:true};
 return {head,followUp:{head,regression:{command,before,after},comparison:paired,gaps}};
}

export function testingDraft({pr,runs=[],explain=null}){
 const head=String(pr?.headRefOid||'');if(!head)return null;
 const lines=[];
 const ev=pr.evidence?.head===head?pr.evidence:null;
 for(const r of (ev?.dispatched||[]).filter(r=>!r.earlier&&r.status==='completed')){
  const ran=(r.list||[]).filter(j=>j.phase==='runtime'&&['passed','failed'].includes(j.state));if(!ran.length)continue;
  const groups=e2eScenarios(ran),n=groups.reduce((k,g)=>k+g.items.length,0),failed=groups.reduce((k,g)=>k+g.items.filter(i=>i.failed).length,0);
  const why=explain?.head===head?explain:null;
  // Scenarios that never reach the fix show nothing about it, so they are not posted as its testing.
  if(why&&why.covers===false)continue;
  lines.push(`The E2E dispatched for this change ran ${n} scenario${n===1?'':'s'} in GitHub Actions${failed?`; ${failed} failed`:' and all passed'} ([run](${r.url})).${why?.summary?` ${plain(why.summary)}`:''}`,'');
  for(const g of groups){lines.push(`**${plain(g.area)}**`);for(const i of g.items){const w=why?.scenarios?.[i.what];lines.push(`- ${plain(i.what)}${i.tags.length||i.when.length?` (${[i.tags.map(plain).join(', '),i.when.map(plain).join(', ')].filter(Boolean).join('; ')})`:''}${i.failed?': failed':''}${w?`. ${plain(w)}`:''}`);}lines.push('');}
 }
 const packs=runs.flatMap(r=>Object.entries(r.evidence||{})).filter(([c])=>c&&(head.startsWith(c)||c.startsWith(head))).map(([,p])=>p);
 const repro=packs.map(p=>p.repro).filter(Boolean).at(-1);
 if(repro?.after)lines.push(`Reproduced locally with \`${plain(repro.command)}\`: ${FAILED_BEFORE.test(repro.before||'')?`before the change, ${plain(repro.before)}; after it, `:''}${plain(repro.after)}`);
 if(!lines.length)return null;
 return {head,body:`Testing on ${head.slice(0,7)}:\n\n${lines.join('\n').trim()}`};
}

/* Why the scenarios that ran test this PR: a read-only turn ties the change to what each scenario exercises, so the
   comment says what was proven, not only what ran. It reads the diff and the PR's own account, never invents results. */
export function explainPrompt({pr,diff,problem,groups}){
 const list=groups.flatMap(g=>g.items.map(i=>`- ${i.what}${i.failed?' (failed)':''}`)).join('\n');
 return `You are writing two short parts of a testing comment for ${pr.repo} pull request #${pr.number}, "${pr.title||''}". Read only what is below; do not run commands.

What the PR fixes, in plain words:
${String(problem||pr.body||'').slice(0,3000)}

The PR's diff (it may be cut short):
${String(diff||'').slice(0,40000)}

The live E2E scenarios that ran on its head:
${list}

Return one fenced json block and nothing else:
\`\`\`json
{"covers":<true only when at least one scenario runs the changed code on the path the PR fixes, so it would fail without the fix; false when they only show the surrounding flow still works>,"summary":"<one or two sentences: the problem this PR fixes and how these scenarios test it>","scenarios":{"<scenario text exactly as listed>":"<one sentence: what that scenario exercises in this change, naming the code path or behavior from the diff>"}}
\`\`\`
Write for the project's reviewers in plain sentences: no em dashes, no headings, no claims about results beyond what is listed. Say which part of the fix each scenario reaches; when one only reaches it indirectly, say so. Leave out a scenario you cannot tie to the diff.`;
}
export function parseExplain(text,groups){
 const m=/```json\s*\n([\s\S]*?)```/.exec(String(text||''))||/(\{[\s\S]*\})/.exec(String(text||''));if(!m)return null;
 let v;try{v=JSON.parse(m[1]);}catch{return null;}
 const names=new Set(groups.flatMap(g=>g.items.map(i=>i.what))),scenarios={};
 for(const [k,w] of Object.entries(v?.scenarios||{}))if(names.has(k)&&typeof w==='string'&&w.trim())scenarios[k]=plain(w).slice(0,400);
 const summary=plain(v?.summary).slice(0,600);
 return summary||Object.keys(scenarios).length?{covers:v?.covers===true,summary,scenarios}:null;
}
