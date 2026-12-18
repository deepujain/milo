#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Runs a project's checks from its checks.json in the current worktree, the same commands Warp Speed runs before a push.
     node scripts/ws-check.mjs <project> list
     node scripts/ws-check.mjs <project> preflight [--base main]
     node scripts/ws-check.mjs <project> station "<CI check name>" [--tests a.test.ts,b.test.ts] [--base main]
   <project> is a project id, repository or adapter folder. --title and --body-file fill PR_TITLE and PR_BODY.
   Exits 1 when a check fails, 2 when the request cannot be served. */
import {execFile,spawn} from 'node:child_process';
import {readFileSync,writeFileSync,openSync,fchmodSync,closeSync} from 'node:fs';
import {dirname,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {discoverProjects} from '../lib/projects.js';
import {checkoutBase,preflightPlan,stationCommand,stationFor,titlePlan} from '../lib/preflight.js';
import {requirementsFor,verifyRequirements,runComparison} from '../lib/verification.js';

const root=dirname(dirname(fileURLToPath(import.meta.url))),library=join(root,'library');
const [who,what,...rest]=process.argv.slice(2);
const flag=n=>{const i=rest.indexOf(`--${n}`);return i>=0?rest[i+1]:undefined;};
const say=t=>process.stdout.write(`${t}\n`),stop=(t,code=2)=>{process.stderr.write(`${t}\n`);process.exit(code);};

if(!who||!['list','preflight','station','doctor','compare'].includes(what))stop('Usage: ws-check <project> list | doctor [--station name] | preflight | station "<check name>" | compare "<check name>" --before path --after path [--tests a,b] [--output receipt.json]');
const projects=await discoverProjects(library);
const key=who.toLowerCase(),project=projects.find(p=>p.id===key||p.repo.toLowerCase()===key||(p.adapter&&relative(join(library,'projects'),dirname(p.adapter)).toLowerCase()===key));
if(!project)stop(`No project matches ${who}. Known: ${projects.map(p=>p.id).join(', ')}`);
const checks=project.checks;
if(!checks)stop(`${project.name} has no checks.json beside its adapter.`);
const execute=promisify(execFile);
const base=flag('base')||project.branch||await checkoutBase(execute)||'main';
if(checks.issues?.length)stop(`Invalid verification contract: ${checks.issues.join('; ')}`);

if(what==='doctor'){
 const name=flag('station'),station=name&&stationFor(checks,name);
 if(name&&!station)stop(`No verification station matches ${name}.`);
 const result=await verifyRequirements({dir:process.cwd(),requirements:requirementsFor(checks,station||{}),exec:execute});
 if(rest.includes('--json'))say(JSON.stringify(result));
 else if(!result.results.length)say('No shared prerequisites. Select --station "<check name>" to check the tools for that recipe.');
 else for(const r of result.results)say(`${r.state==='passed'?'Ready':'Unavailable'}  ${r.name}${r.reason?`: ${r.reason}`:''}`);
 process.exit(result.unavailable.length?2:0);
}
if(what==='compare'){
 const name=rest[0],station=stationFor(checks,name),before=flag('before'),after=flag('after');
 if(!station||!before||!after)stop('Compare needs a declared station and --before / --after checkouts.');
 try{
  const receipt=await runComparison({before,after,plan:{name:station.check,command:stationCommand(station,{tests:(flag('tests')||'').split(',').filter(Boolean),base}),requirements:requirementsFor(checks,station)},exec:execute,provenance:checks.provenance});
  if(flag('output')){const fd=openSync(flag('output'),'w',0o600);try{fchmodSync(fd,0o600);writeFileSync(fd,JSON.stringify(receipt,null,2)+'\n');}finally{closeSync(fd);}}
  if(rest.includes('--json'))say(JSON.stringify(receipt));
  else{say(`Before ${receipt.before.head.slice(0,8)||'unknown'}: ${receipt.before.state}`);say(`After ${receipt.after.head.slice(0,8)||'unknown'}: ${receipt.after.state}`);say(`Comparison: ${receipt.outcome}${receipt.demonstrated?' (verified on both commits)':''}`);}
  process.exit(receipt.exactHeads&&['fixed','both-pass'].includes(receipt.outcome)?0:receipt.outcome==='unavailable'||!receipt.exactHeads?2:1);
 }catch(error){stop(error.message);}
}

if(what==='list'){
 say(`${project.name} (${project.repo})`);
 for(const r of checks.requirements||[])say(`requires   ${r.id}: ${r.run}${r.optional?' (when selected)':''}`);
 for(const c of checks.preflight)say(`preflight  ${c.name}: ${c.run}${c.files?`  [files ${c.files}]`:''}`);
 for(const s of checks.stations||[])say(`station    ${s.check}: ${s.run}`);
 if(checks.title)say(`title      ${checks.title.run||checks.title.pattern}`);
 if(checks.body)say(`body       ${checks.body.run||checks.body.pattern}`);
 process.exit(0);
}

let plan;
if(what==='preflight'){
 const changed=(await promisify(execFile)('git',['diff','--name-only','--diff-filter=d',`origin/${base}...HEAD`]).catch(e=>stop(`git diff against origin/${base} failed: ${e.message}`))).stdout.split('\n').filter(Boolean);
 plan=[...preflightPlan(checks,changed,{base}),...(flag('title')||flag('body-file')?titlePlan(checks):[])];
 if(!plan.length){say(`No preflight check applies to the ${changed.length} changed files.`);process.exit(0);}
}else{
 const name=rest.find(a=>!a.startsWith('--')&&rest[rest.indexOf(a)-1]?.startsWith('--')!==true);
 if(!name)stop('Name the CI check, for example station "cli-test-shards (3)".');
 const station=stationFor(checks,name);
 if(!station)stop(`${project.name} has no station for "${name}". Stations: ${(checks.stations||[]).map(s=>s.check).join(', ')||'none'}.`);
 plan=[{name:station.check,command:stationCommand(station,{tests:(flag('tests')||'').split(',').filter(Boolean),base}),requirements:requirementsFor(checks,station)}];
}

const env={...process.env,...(flag('title')?{PR_TITLE:flag('title')}:{}),...(flag('body-file')?{PR_BODY:readFileSync(flag('body-file'),'utf8')}:{})};
let failed=0;const prerequisiteCache=new Map();
for(const c of plan){
 const prerequisites=await verifyRequirements({dir:process.cwd(),requirements:c.requirements,exec:execute,env,cache:prerequisiteCache});
 if(c.unavailable||prerequisites.unavailable.length)stop(c.unavailable||prerequisites.unavailable.map(r=>r.reason).join(' '));
 say(`\n== ${c.name}\n$ ${c.command}`);
 const code=await new Promise(r=>spawn('sh',['-c',c.command],{stdio:'inherit',env}).on('close',r));
 say(code===0?`== ${c.name}: passed`:`== ${c.name}: failed (exit ${code})`);
 if(code!==0)failed++;
}
process.exit(failed?1:0);
