import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transientAgentError,AGENT_RETRY_MINUTES} from '../lib/agent-runtime.js';

test('a model service outage is worth another try; a failure of the work is not', () => {
  assert.equal(transientAgentError('Selected model is at capacity. Please try a different model.'),true);
  for(const t of ['Overloaded','429 Too Many Requests','HTTP 503 Service Unavailable','stream disconnected before completion','read ECONNRESET'])assert.equal(transientAgentError(t),true,t);
  for(const t of ['Run timed out after 60 minutes.','The agent did not return a decision.','HTTP 403 listing repository runners',''])assert.equal(transientAgentError(t),false,t);
  assert.ok(AGENT_RETRY_MINUTES.reduce((a,b)=>a+b,0)>=90,'tries span well over an hour');
});

test('an agent turn cut off by the model service resumes the same conversation after a wait', () => {
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/if\(code===0\|\|run\.status==='stopped'\|\|shuttingDown\|\|!transientAgentError\(why\)\|\|n>=AGENT_RETRY_MINUTES\.length\)return code;/);
  assert.match(server,/if\(run\.threadId\)c=agentResumeCommand\(/);
});

test('a Goal or Launch that ended on an error is carried on by Kokoro, a few times a day at most', () => {
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/const CARRY_MAX = 3, CARRY_DAY = 864e5;/);
  assert.match(server,/if \(!atDependency && \(!last \|\| !\(last\.status === 'failed' \|\| atDraft \|\| atCap \|\| atBudget \|\| atSandbox \|\| atReview\) \|\| last\.carriedOn \|\| last\.resumeGoal/,'an error, a draft stop or the round limit, once per run');
  assert.match(server,/const atCap = last\?\.goal\?\.end\?\.kind === 'cap';/,'a Goal that used all its rounds carries on');
  assert.match(server,/atCap \? `The previous Repair on this PR used all its rounds without finishing\./,'and the new Goal is told where the last one stopped');
  assert.match(server,/const atSandbox = last\?\.goal\?\.end\?\.kind === 'blocked' && SANDBOX_BLOCK\.test/,'a Goal blocked by kokoro\'s sandbox carries on');
  assert.match(server,/atSandbox \? `The previous Repair could not write the PR worktree's git metadata/,'and is told its repair is still uncommitted');
  assert.match(server,/!dirs\.some\(x=>w===x\|\|w\.startsWith\(x\+'\/'\)\)/,'a worktree inside a writable checkout is not listed as its own root');
  assert.match(server,/const atDraft = last\?\.goal\?\.end\?\.kind === 'draft' && pr\.isDraft && exits && last\.permissions\?\.publish;/,'a Goal that stopped at draft carries on once the project lets Kokoro take the PR out');
  assert.match(server,/setInterval\(\(\) => \{ void carryOnGoals\(\); \}, 120000\)/);
});

test('a green draft in a project that lets Kokoro leave draft is promoted by Kokoro after a live gate check', () => {
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/const autoDraftExit = \(pr, me\) => Boolean\(pr\.state === 'OPEN' && pr\.isDraft && !pr\.watch && prProject\(pr\)\?\.draftExitOptIn/,'only open drafts of opted-in projects, never watched ones');
  assert.match(server,/if \(!before\.readiness\.canMarkReady\) \{ latest\.draftExitTried = /,'gates read live on GitHub decide, and a blocked draft is not retried every pass');
  assert.match(server,/await gh\(\['pr', 'ready', String\(pr\.number\), '-R', pr\.repo\]\);/);
  assert.match(server,/setInterval\(\(\) => \{ void promoteGreenDrafts\(\); \}, 120000\)/);
});

test('an E2E setup failure says what to do in one short sentence', () => {
  const src=readFileSync(new URL('../public/pr-status.js',import.meta.url),'utf8');
  assert.match(src,/label:'E2E setup failed',detail:'Its setup failed before its tests started; rerun it or fix the setup\.'/);
});

test('capacity recovery executes the saved-session retry and reconciles completed publication',async()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const body=server.slice(server.indexOf('   const once=async(c,label)=>{'),server.indexOf('   const turn=async(c,label)=>{'));
 const {agentResumeCommand}=await import('../lib/agent-runtime.js');
 for(const agent of ['codex','cursor']){
  const run={threadId:'published-session',status:'running'},calls=[];
  let clock=0;
  const turn=async c=>{calls.push(c);if(calls.length===1){run.error='Selected model is at capacity.';return 1;}return 0;};
  // Execute the server's retry closure, advancing its wait without wall-clock delay.
  const once=new Function('turn','run','shuttingDown','transientAgentError','AGENT_RETRY_MINUTES','addProgress','worker','store','broadcast','Date','setTimeout','agentResumeCommand','spec','dirs','root','saved','homes','gitDirs',body+'return once;')(
   turn,run,false,transientAgentError,[1],()=>{},{agent,label:agent},{save(){}},()=>{},{now:()=>clock},cb=>{clock+=60000;cb();},agentResumeCommand,{},[],'/p',[],[],[]);
  assert.equal(await once({args:['first'],input:'initial'},'start'),0);
  assert.equal(calls.length,2);
  assert.ok(calls[1].args.includes('published-session'));
  const prompt=agent==='codex'?calls[1].input:calls[1].args.at(-1);
  assert.match(prompt,/git status, the PR head, what already ran and was pushed/);
  assert.match(prompt,/do not repeat a step that already completed/);
  assert.equal(run.error,undefined);
 }
});
