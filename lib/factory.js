// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {checkLane} from './lane.js';
import {codexExecutionModel} from './agent-models.js';
import {readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {checkDone} from './done.js';
import {checkBudget} from './budget.js';
import {checkMemory} from './memory.js';
import {checkSecrets} from './secrets.js';

/* A project's factory: the one versioned file that says how Warp Speed runs its PRs. factory/default.json holds the shared
   settings and factory/<project id>.json overrides any of them for one project; objects merge key by key, anything
   else replaces. Every key is checked here, so a typo fails loudly instead of silently changing nothing. */
export const ROUND_KINDS=['conflict','ci','review','e2e','local','default'];
// Routes read when a run starts rather than per Goal round: triage screens issues, build opens the PR, repair runs a Goal.
const START_KINDS=['triage','build','repair'];
const TRIAL_KINDS=['conflict','ci'];
const EFFORTS=['high','xhigh','max','ultra'];
const SCORERS=['minor-bot-round','rerun-repeat','silent-wait','outside-claim','ceremony','round-cap','cost-heavy'];
const PRIORITIES=['normal','low','background'];

const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
export function mergeFactory(base,over){
 if(!isObj(over))return over===undefined?base:over;
 const out={...(isObj(base)?base:{})};
 for(const [k,v] of Object.entries(over))out[k]=isObj(v)&&isObj(out[k])?mergeFactory(out[k],v):v;
 return out;
}

const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function checkFactory(f){
 const errors=[],bad=(path,why)=>errors.push(`${path}: ${why}`);
 const known=(o,keys,path)=>{for(const k of Object.keys(o||{}))if(!keys.includes(k))bad(`${path}.${k}`,'unknown key');};
 if(!isObj(f))return ['the factory must be a JSON object'];
 known(f,['version','rounds','prices','routing','trial','compute','scorers','improve','benchmark','done','budget','memory','secrets','lane'],'factory');
 if(f.lane!==undefined)checkLane(f.lane,bad);
 if(f.done!==undefined)checkDone(f.done,bad);
 if(f.secrets!==undefined)checkSecrets(f.secrets,bad);
 if(f.budget!==undefined)checkBudget(f.budget,bad);
 if(f.memory!==undefined)checkMemory(f.memory,bad);
 if(f.version!==1)bad('factory.version','must be 1');
 if(f.rounds!==undefined){known(f.rounds,['max','perDay'],'rounds');if(f.rounds.max!==undefined&&!(Number.isInteger(f.rounds.max)&&num(f.rounds.max,1,50)))bad('rounds.max','a whole number from 1 to 50');if(f.rounds.perDay!==undefined&&!(Number.isInteger(f.rounds.perDay)&&num(f.rounds.perDay,1,200)))bad('rounds.perDay','a whole number from 1 to 200');}
 for(const [model,p] of Object.entries(f.prices||{})){
  if(!isObj(p)){bad(`prices.${model}`,'an object of US dollars per million tokens');continue;}
  known(p,['input','cachedInput','output'],`prices.${model}`);
  for(const k of ['input','cachedInput','output'])if(!num(p[k],0,1000))bad(`prices.${model}.${k}`,'US dollars per million tokens, 0 to 1000');
 }
 for(const [kind,r] of Object.entries(f.routing||{})){
  if(![...ROUND_KINDS,...START_KINDS].includes(kind)){bad(`routing.${kind}`,`one of ${[...ROUND_KINDS,...START_KINDS].join(', ')}`);continue;}
  if(!isObj(r)){bad(`routing.${kind}`,'an object');continue;}
  known(r,['model','effort','cursorModel'],`routing.${kind}`);
  if(r.cursorModel!==undefined&&!(typeof r.cursorModel==='string'&&/^[\w.:/-]{1,100}$/.test(r.cursorModel)))bad(`routing.${kind}.cursorModel`,'a Cursor model id');
  if(r.effort!==undefined&&!EFFORTS.includes(r.effort))bad(`routing.${kind}.effort`,`one of ${EFFORTS.join(', ')}`);
  if(r.model!==undefined&&!(typeof r.model==='string'&&/^[\w.:/-]{0,100}$/.test(r.model)))bad(`routing.${kind}.model`,'a model id');
 }
 if(f.trial!==undefined){
  const t=f.trial;
  if(!isObj(t))bad('trial','an object');
  else{known(t,['cursorModel','kinds','share'],'trial');
   if(!(typeof t.cursorModel==='string'&&/^[\w.:/-]{1,100}$/.test(t.cursorModel)))bad('trial.cursorModel','a Cursor model id');
   if(!(Array.isArray(t.kinds)&&t.kinds.length&&t.kinds.every(k=>TRIAL_KINDS.includes(k))))bad('trial.kinds',`a list of ${TRIAL_KINDS.join(', ')}`);
   if(t.share!==undefined&&!num(t.share,0,1))bad('trial.share','a share from 0 to 1');}
 }
 if(f.compute!==undefined){
  known(f.compute,['priority','maxAgents','remote'],'compute');
  if(f.compute.priority!==undefined&&!PRIORITIES.includes(f.compute.priority))bad('compute.priority',`one of ${PRIORITIES.join(', ')}`);
  if(f.compute.maxAgents!==undefined&&!(Number.isInteger(f.compute.maxAgents)&&num(f.compute.maxAgents,1,16)))bad('compute.maxAgents','a whole number from 1 to 16');
  const r=f.compute.remote;
  if(r!==undefined&&r!==null){
   known(r,['host','root','enabled'],'compute.remote');
   if(!(typeof r.host==='string'&&/^[\w.@-]{1,120}$/.test(r.host)))bad('compute.remote.host','an SSH host name, such as one from ~/.ssh/config');
   if(!(typeof r.root==='string'&&/^(?:~|\/)[\w./~-]{0,200}$/.test(r.root)))bad('compute.remote.root','an absolute or ~ path on the remote machine');
   if(r.enabled!==undefined&&typeof r.enabled!=='boolean')bad('compute.remote.enabled','true or false');
  }
 }
 if(f.scorers!==undefined){
  known(f.scorers,['rules','judge'],'scorers');
  for(const s of f.scorers.rules||[])if(!SCORERS.includes(s))bad(`scorers.rules`,`unknown scorer ${s}; known: ${SCORERS.join(', ')}`);
  const j=f.scorers.judge;
  if(j!==undefined){known(j,['enabled','sample','maxRuns','effort'],'scorers.judge');if(j.enabled!==undefined&&typeof j.enabled!=='boolean')bad('scorers.judge.enabled','true or false');if(j.sample!==undefined&&!num(j.sample,0,1))bad('scorers.judge.sample','a share of runs from 0 to 1');if(j.maxRuns!==undefined&&!(Number.isInteger(j.maxRuns)&&num(j.maxRuns,1,100)))bad('scorers.judge.maxRuns','a whole number from 1 to 100');if(j.effort!==undefined&&!EFFORTS.includes(j.effort))bad('scorers.judge.effort',`one of ${EFFORTS.join(', ')}`);}
 }
 if(f.improve!==undefined){known(f.improve,['afterLand','weekly','prune','autoApply','hourly'],'improve');for(const k of ['afterLand','weekly','prune','autoApply','hourly'])if(f.improve[k]!==undefined&&typeof f.improve[k]!=='boolean')bad(`improve.${k}`,'true or false');}
 if(f.benchmark!==undefined){known(f.benchmark,['configs'],'benchmark');for(const [i,c] of (f.benchmark.configs||[]).entries()){if(!isObj(c)){bad(`benchmark.configs[${i}]`,'an object');continue;}known(c,['name','model','effort'],`benchmark.configs[${i}]`);if(!(typeof c.name==='string'&&c.name.trim()))bad(`benchmark.configs[${i}].name`,'a name');if(c.effort!==undefined&&!EFFORTS.includes(c.effort))bad(`benchmark.configs[${i}].effort`,`one of ${EFFORTS.join(', ')}`);}}
 return errors;
}

const cache=new Map();
async function readJSON(file){
 const s=await stat(file).catch(()=>null);if(!s)return {missing:true};
 const hit=cache.get(file);if(hit?.mtimeMs===s.mtimeMs)return hit.value;
 let value;try{value={data:JSON.parse(await readFile(file,'utf8'))};}catch(e){value={error:`${file}: ${e.message}`};}
 cache.set(file,{mtimeMs:s.mtimeMs,value});return value;
}

// The file without the keys this build does not know, or null when anything else is wrong with it.
function withoutUnknown(data,problems){
 const paths=problems.map(p=>/^([\w.]+): unknown key$/.exec(p)?.[1]);
 if(paths.some(p=>!p))return null;
 const out=structuredClone(data);
 for(const p of paths){const keys=p.split('.'),last=keys.pop();let o=out;for(const k of keys)o=o?.[k];if(o&&typeof o==='object')delete o[last];}
 return out;
}

/* The project's factory with its sources. A file that does not parse or check is reported and left out, so Warp Speed keeps
   running on the last good layer instead of stopping every PR. A key this build does not know yet (a settings file read
   before the server restarted onto the code that reads it) is reported and skipped on its own, so the rest of the file
   still applies. */
export async function loadFactory(root,projectId){
 const dir=process.env.WARPSPEED_FACTORY_DIR||join(root,'factory');
 const files=[join(dir,'default.json'),...(projectId&&/^[\w.-]+$/.test(projectId)?[join(dir,`${projectId}.json`)]:[])];
 let config={version:1};const sources=[],errors=[];
 for(const file of files){
  const r=await readJSON(file);if(r.missing)continue;
  if(r.error){errors.push(r.error);continue;}
  let next=mergeFactory(config,r.data),problems=checkFactory(next);
  if(problems.length){errors.push(...problems.map(p=>`${file}: ${p}`));
   const kept=withoutUnknown(r.data,problems);if(!kept)continue;
   next=mergeFactory(config,kept);if(checkFactory(next).length)continue;}
  config=next;sources.push(file);
 }
 return {config,sources,errors};
}

export const roundsMax=(f,fallback)=>f?.rounds?.max??fallback;
export const routeFor=(f,kind)=>({...(f?.routing?.default||{}),...(f?.routing?.[kind]||{})});

/* What a Goal round is for, read from what started it: a merge conflict, a local review or test run before the push,
   an E2E failure, review comments or the PR Advisor, or failing CI checks. A round started by several kinds of things
   takes the first that matches in that order, since a conflict blocks everything after it. */
const REVIEWISH=/\[bot\]:|:review|:comment|review thread|Advisor|reviewer/i;
export function roundKind(signature,{local=false}={}){
 const s=String(signature||'');
 if(/merge conflict/i.test(s))return 'conflict';
 if(local||/^local (?:review|tests|push) of /.test(s))return 'local';
 if(/^E2E fails|\bE2E for\b/.test(s))return 'e2e';
 const parts=s.split(/,\s*(?![^()]*\))/).map(x=>x.trim()).filter(Boolean);
 if(parts.length&&parts.every(p=>REVIEWISH.test(p)))return 'review';
 return parts.length?'ci':'default';
}
/* The worker for one round: the factory's route for the round kind on top of the run's agent, model and effort. A model
   is a Codex model id, so it routes Codex rounds only. A resumed conversation keeps the model and effort it started
   with: switching either makes the provider drop its prompt cache and read the whole conversation again. */
/* The Cursor model a run starts on. A route's cursorModel names one for the run's kind (triage, build, repair); without
   one, a trial sends its share of runs that start on its trouble (conflict, ci) to another model, picked from the run
   id so one run never changes arm, and records the arm on the run. */
export function startModel(f,{kind,trouble='',runId=''}){
 const own=f?.routing?.[kind]?.cursorModel;if(own)return {model:own};
 const t=f?.trial;if(!t?.cursorModel||!t.kinds?.includes(trouble))return {};
 const h=[...String(runId)].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7)%1000,arm=h<1000*(t.share??0.5)?'trial':'base';
 return {model:arm==='trial'?t.cursorModel:'',trial:{kind:trouble,arm,model:t.cursorModel}};
}
export function routedWorker(worker,f,kind,{resumed=null}={}){
 const r=resumed?{model:resumed.model,effort:resumed.effort}:routeFor(f,kind),model=worker.agent==='codex'?codexExecutionModel(r.model||worker.model):worker.model,effort=r.effort||worker.effort;
 return {...worker,model,effort,route:{kind,model:model||'',effort:effort||''}};
}
