import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {expectedJobs} from '../lib/ci-evidence.js';
import {rememberJobs} from '../public/pr-status.js';

const H='a'.repeat(40),OLD='b'.repeat(40);
const done=(workflowName,name,conclusion='SUCCESS',startedAt='2026-10-01T10:00:00Z')=>({__typename:'CheckRun',workflowName,name,status:'COMPLETED',conclusion,startedAt});

test('jobs not created yet are read from the newest finished run of the same workflow, branch and fork',async()=>{
 const fork={full_name:'me/repo'},calls=[];
 const gh=async([,path])=>{calls.push(path);
  if(path.includes('/workflows/9/runs'))return JSON.stringify({workflow_runs:[{id:5,head_sha:H,conclusion:'success',head_repository:fork},{id:6,head_sha:OLD,conclusion:'success',head_repository:{full_name:'other/repo'}},{id:7,head_sha:OLD,conclusion:'failure',head_repository:fork}]});
  if(path.endsWith('/workflows/9'))return JSON.stringify({name:'CI / Pull Request'});
  if(path.includes('/runs/7/jobs'))return JSON.stringify({jobs:[{name:'cli-tests',workflow_name:'CI PR #7 head b'},{name:'checks',workflow_name:'CI PR #7 head b'}]});
  throw new Error(path);};
 const head=[{workflow_id:9,status:'in_progress',head_branch:'fix/x',head_repository:fork,name:'CI PR #7'},{workflow_id:3,status:'completed',conclusion:'success'}];
 assert.deepEqual(await expectedJobs('repos/o/r',head,H,gh),[['CI / Pull Request','cli-tests'],['CI / Pull Request','checks']]);
 assert.equal(calls.length,3);assert.match(calls[0],/branch=fix%2Fx&status=completed/);
});

test('a PR remembers its jobs once every check on a head finished, keeping workflows that now wait for approval',()=>{
 const pr={headRefOid:OLD,statusCheckRollup:[done('CI / Pull Request','changes'),done('Governance / Lint PR Title','lint')]};
 assert.equal(rememberJobs(pr),true);assert.equal(pr.ciShape.jobs.length,2);
 pr.headRefOid=H;pr.statusCheckRollup=[{...done('CI / Pull Request','changes'),status:'IN_PROGRESS',conclusion:null}];
 assert.equal(rememberJobs(pr),false,'a head still running is not a complete job set');
 pr.statusCheckRollup=[done('CI / Pull Request','changes')];pr.evidence={head:H,workflows:[{name:'Governance / Lint PR Title',conclusion:'action_required'}]};
 assert.equal(rememberJobs(pr),true);
 assert.deepEqual(pr.ciShape,{head:H,jobs:[['CI / Pull Request','changes'],['Governance / Lint PR Title','lint']]});
});

test('the CI and Images stations draw lanes from workflows and jobs, not keyword categories',async()=>{
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/\[JS\.ci\]:\[\.\.\.hostedLanes\(pr,false\),\.\.\.gateLanes\(pr,JS\.ci\)\],\[JS\.images\]:hostedLanes\(pr,true\)/);
 assert.match(app,/'needs approval'/);assert.match(app,/\['run','waiting'\]/);
 assert.doesNotMatch(app,/IMAGE_LANES|imagesIsland/);
});

test('a pending dispatch reads as E2E not started, and sibling job labels keep the word that names the job', async () => {
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/status:e2e\?\(dispatch==='running'\?'E2E running':'E2E not started'\)/);
  const jl=/const jobLabel=[\s\S]*?\n(?=function hostedJobs|const |function )/.exec(app.slice(app.indexOf('// Long job names')))[0];
  const labels=new Function(jl+/function siblingLabels[\s\S]*?\n}\n/.exec(app)[0]+';return siblingLabels;')();
  const got=labels(['PR build and direct managed startup (Hermes)','PR build and direct managed startup (OpenClaw)','PR exact all-agent managed runtime activation','PR exact all-agent managed runtime activation on rootless Podman']);
  assert.deepEqual([...got.values()],['PR build… startup (Hermes)','PR build… startup (OpenClaw)','PR exact… runtime activation','PR… activation on rootless Podman']);
});

test('open CodeRabbit threads show at CodeRabbit and put the trouble there; other threads stay at Review', async () => {
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const fn=new Function(/function rabbitThreads[\s\S]*?\n}\n/.exec(app)[0]+';return rabbitThreads;')();
  const row={id:'findings',name:'Open inline threads',state:'failed',owner:'You',reason:'1 open inline thread (1 from bots).',tally:{rabbit:1,others:0}};
  const [own,rest]=fn(row);
  assert.equal(own.id,'rabbit-threads');assert.equal(own.state,'failed');assert.deepEqual(own.tally,{open:1});
  assert.equal(rest.id,'findings');assert.equal(rest.state,'passed');
  assert.deepEqual(fn({...row,tally:{rabbit:1,others:2}})[1].tally,{open:2});
  assert.deepEqual(fn({...row,tally:null}),[{...row,tally:null}]);
  assert.match(app,/\['coderabbit','rabbit-threads'\]\.includes\(r\.id\)\?JS\.rabbit/);
  const {journeyTrouble}=await import('../public/pr-status.js');
  const pr={headRefOid:'h',statusCheckRollup:[],readiness:{head:'h',state:'blocked',gate:'findings',rows:[{id:'findings',state:'failed',tally:{rabbit:1,others:0}}]}};
  assert.equal(journeyTrouble(pr),'rabbit');
  assert.equal(journeyTrouble({...pr,readiness:{...pr.readiness,rows:[{id:'findings',state:'failed',tally:{rabbit:1,others:1}}]}}),'review');
});
