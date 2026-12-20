// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Each commit Milo pushes carries the proof behind it, kept by commit on the run: what the preflight ran, whether
   the tests CI failed now pass, the local review's verdict, the agent's own reproduction before and after the fix, and
   screenshots when the change touches a screen. A reviewer reads that instead of rerunning the work. */
import {mkdir,open,readFile,realpath,writeFile} from 'node:fs/promises';
import {extname,join} from 'node:path';

export const EVIDENCE_MAX=12,SHOTS_MAX=6,SHOT_BYTES=8*1024*1024;
const clip=(s,n)=>String(s||'').replace(/\s+/g,' ').trim().slice(0,n);

// The pack for one commit, made on first use; the run keeps the newest few.
export function evidenceFor(run,commit){
 const all=run.evidence||={};
 if(!all[commit]){all[commit]={at:new Date().toISOString()};for(const k of Object.keys(all).sort((a,b)=>Date.parse(all[a].at)-Date.parse(all[b].at)).slice(0,-EVIDENCE_MAX))delete all[k];}
 return all[commit];
}

// A timestamp or permission to publish cannot tell us who updated a fork.
// Only the host publisher writes these receipts, after Git accepts its push.
export function publishedByRun(run,pr){
 const receipt=run?.evidence?.[pr.headRefOid];
 return Boolean(pr.headRefOid&&run?.permissions?.publish&&receipt?.pushed&&receipt.repo===pr.repo&&receipt.pr===pr.number);
}

// A local result belongs to the head the worker examined. If someone else
// updates the branch, retain the candidate for review, never silently retarget it.
export function supersededRepair(run,pr){
 const entry=run.prNext?.[pr.number];
 const from=run.goal?.rounds?.at(-1)?.head||run.prHeads?.[pr.id];
 if(!from||!pr.headRefOid||from===pr.headRefOid||publishedByRun(run,pr)||
    !['local','tooling','blocked','nothing-to-fix'].includes(entry?.outcome))return;
 (run.supersededRepairs||={})[pr.id]={head:from,entry};
 delete run.prNext[pr.number];
 if(pr.agentNext?.runId===run.id)delete pr.agentNext;
 if(run.goal?.savedPublication?.head===from)delete run.goal.savedPublication;
 return from;
}

// The agent's fenced milo-evidence block, or null when it gave none in the expected form.
export function parseEvidence(text){
 const m=[...String(text||'').matchAll(/```milo-evidence\s*\n([\s\S]*?)```/g)].at(-1);if(!m)return null;
 let v;try{v=JSON.parse(m[1]);}catch{return null;}
 const commit=/^[0-9a-f]{7,40}$/i.test(String(v?.commit||''))?String(v.commit).toLowerCase():'';if(!commit)return null;
 const repro=v.repro?.command?{command:clip(v.repro.command,300),before:clip(v.repro.before,300),after:clip(v.repro.after,300)}:null;
 const shots=(Array.isArray(v.shots)?v.shots:[]).filter(s=>typeof s?.path==='string'&&s.path.startsWith('/')&&/\.(?:png|jpe?g|webp)$/i.test(s.path)).slice(0,SHOTS_MAX).map(s=>({path:s.path,label:clip(s.label,120)}));
 return repro||shots.length?{commit,...(repro?{repro}:{}),...(shots.length?{shots}:{})}:null;
}

// The agent names a commit by a prefix; the pack it belongs to is the one whose commit starts with it.
export function attachEvidence(run,found){
 if(!found)return false;
 const key=Object.keys(run.evidence||{}).find(k=>k.startsWith(found.commit)||found.commit.startsWith(k))||found.commit;
 Object.assign(evidenceFor(run,key),{...(found.repro?{repro:found.repro}:{}),...(found.shots?{shots:found.shots}:{})});
 return true;
}

/* A screenshot is served only when it is a real image under a worktree's scratch folder, named in a pack. */
const MAGIC=[[0x89,0x50,0x4e,0x47],[0xff,0xd8,0xff],[0x52,0x49,0x46,0x46]];
export async function shotFile(path,{scratch='.ws-tmp'}={}){
 if(typeof path!=='string'||!path.startsWith('/')||!path.split('/').includes(scratch))return null;
 let real;try{real=await realpath(path);}catch{return null;}
 if(!real.split('/').includes(scratch)||!/\.(?:png|jpe?g|webp)$/i.test(real))return null;
 const fh=await open(real,'r').catch(()=>null);if(!fh)return null;
 try{
  const {size}=await fh.stat();if(size>SHOT_BYTES||size<8)return null;
  const head=Buffer.alloc(4);await fh.read(head,0,4,0);
  if(!MAGIC.some(m=>m.every((b,i)=>head[i]===b)))return null;
  const body=Buffer.alloc(size);await fh.read(body,0,size,0);
  return {body,type:{'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'}[extname(real).toLowerCase()]};
 }finally{await fh.close();}
}

// Worktrees come and go, so each screenshot is copied into Milo's own folder for the run once it checks out.
export async function keepShots(run,dir){
 let kept=0;
 for(const [commit,pack] of Object.entries(run.evidence||{}))for(const [i,s] of (pack.shots||[]).entries()){
  if(s.kept)continue;const f=await shotFile(s.path);if(!f)continue;
  const name=`${commit.slice(0,12)}-${i}${{'image/png':'.png','image/jpeg':'.jpg','image/webp':'.webp'}[f.type]}`;
  await mkdir(dir,{recursive:true});await writeFile(join(dir,name),f.body);s.kept=name;kept++;
 }
 return kept;
}
export async function keptShot(dir,shot){
 if(!/^[0-9a-f]{7,12}-\d+\.(?:png|jpg|webp)$/.test(String(shot?.kept||'')))return null;
 const body=await readFile(join(dir,shot.kept)).catch(()=>null);
 return body&&{body,type:{png:'image/png',jpg:'image/jpeg',webp:'image/webp'}[shot.kept.split('.').pop()]};
}

export const EVIDENCE_PROMPT=`\nEvidence: for every commit you leave for Milo to push, end that turn with one fenced milo-evidence block, {"commit":"<sha>","repro":{"command":"<the narrowest command that showed the problem>","before":"<what it showed before the fix, one line>","after":"<what it shows now, one line>"},"shots":[{"path":"<absolute path>","label":"<before or after, and which screen>"}]}. When the change touches what a user sees (files such as .tsx, .jsx, .vue, .css or .html), start the app, capture the changed screen before and after the fix with Playwright as PNG files under .ws-tmp/evidence/ at the top of your checkout, and list their absolute paths in shots; leave shots out otherwise. Milo adds its own preflight, test and review results to the same commit.`;
