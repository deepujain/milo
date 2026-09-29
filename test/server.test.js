import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
const sleep = ms => new Promise(r=>setTimeout(r,ms));

test('local API: exact-head worker, sandbox selection, stale protection, persistence, origin boundary',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'pulsar-server-'));
 const bin=join(temp,'bin'),workspace=join(temp,'repo');await mkdir(bin);await mkdir(workspace);
 const tool=`#!/usr/bin/env node
import {basename} from 'node:path';
import {mkdirSync,appendFileSync} from 'node:fs';
const name=basename(process.argv[1]),a=process.argv.slice(2);
appendFileSync(process.env.CALL_LOG,JSON.stringify({name,args:a})+'\\n');
if(name==='gh') {
 if(a[1]==='graphql'){console.log(JSON.stringify({data:{rateLimit:{remaining:0,resetAt:'2099-01-01T00:00:00Z'}}}));process.exit(0);}
 if(a[0]==='pr'&&a[2]==='9'){console.error('GraphQL: API rate limit already exceeded');process.exit(1);}
 if(a[0]==='api') console.log(JSON.stringify({login:'fixture'}));
 else if(a[1]==='diff') console.log('diff --git a/example.js b/example.js');
 else console.log(JSON.stringify({number:Number(a[2]),title:'Fixture PR',url:'https://github.com/example/repo/pull/7',state:'OPEN',headRefOid:a[2]==='8'?'changed':'abc123',baseRefOid:'base456',baseRefName:'main',headRefName:'feature',body:'Example',statusCheckRollup:[]}));
} else if(name==='git') {
 if(a.includes('get-url')) console.log('git@github.com:example/repo.git');
 if(a.includes('rev-parse')) console.log('abc123');
 if(a.includes('worktree')) mkdirSync(a[a.indexOf('--detach')+1],{recursive:true});
 if(a.includes('--stat')) console.log(' example.js | 1 +');
} else {
 process.stdin.resume();process.stdin.on('end',()=>setTimeout(()=>{
 console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'Fixture report: reviewed the current head.'}}));
 },80));
}
`;
 // Node treats extensionless fixture executables as ES modules because of this nearby package.
 await writeFile(join(bin,'package.json'),'{"type":"module"}');
 for(const name of ['gh','git','codex'])await writeFile(join(bin,name),tool,{mode:0o755});
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const log=join(temp,'calls.jsonl');
 const child=spawn(process.execPath,['server.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(port),PULSAR_DATA_DIR:join(temp,'data'),PATH:bin+':'+process.env.PATH,CALL_LOG:log},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
 const base=`http://127.0.0.1:${port}`;
 const request=async(path,data,headers={})=>{const r=await fetch(base+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)});return {status:r.status,data:await r.json()};};
 try {
 for(let i=0;i<100&&!output.includes('Pulsar is ready');i++)await sleep(20);
 assert.match(output,/Pulsar is ready/);
 assert.equal((await request('/api/settings',{}, {Origin:'https://untrusted.test'})).status,403);
 assert.equal((await request('/.pulsar/state.json')).status,404);
 assert.equal((await request('/api/prs',{url:'https://untrusted.test/repo/pull/7'})).status,400);
 const pr=(await request('/api/prs',{url:'https://github.com/example/repo/pull/7'})).data;
 assert.equal(pr.summary.merged,false);
 await request('/api/settings',{workspace});
 for(const action of ['review','deep','fix']){
 const started=await request(`/api/prs/${pr.id}/run`,{action});assert.equal(started.status,202);
 let run;
 for(let i=0;i<150;i++){run=(await request('/api/state')).data.runs.find(r=>r.id===started.data.id);if(run.status!=='running')break;await sleep(20);}
 assert.equal(run.status,'completed',run.error);assert.equal(run.head,'abc123');assert.match(run.output,/Fixture report/);assert.ok(run.workspace.startsWith(temp));
 if(action==='fix')assert.match(run.patch,/example.js/);
 }
 const stale=(await request('/api/prs',{url:'https://github.com/example/repo/pull/8'})).data;
 const started=await request(`/api/prs/${stale.id}/run`,{action:'review'});
 let staleRun;
 for(let i=0;i<100;i++){staleRun=(await request('/api/state')).data.runs.find(r=>r.id===started.data.id);if(staleRun.status!=='running')break;await sleep(20);}
 assert.equal(staleRun.status,'failed');assert.match(staleRun.error,/changed during preparation/);
 await request('/api/projects/discover',{});
 const command=await request('/api/commands',{command:'status',target:'all',publish:true,merge:true});
 assert.equal(command.status,202);assert.equal(command.data.permissions.publish,false);assert.equal(command.data.permissions.merge,false);
 let commandRun;for(let i=0;i<100;i++){commandRun=(await request('/api/state')).data.runs.find(r=>r.id===command.data.id);if(commandRun.status!=='running')break;await sleep(20);}
 assert.equal(commandRun.status,'completed');assert.ok(Array.isArray(commandRun.prResults));
 assert.equal((await request('/api/commands',{command:'fill',target:'all'})).status,400);
 const project=(await request('/api/state')).data.projects.find(p=>!p.contributionPaused&&p.queueTracked!==false);
 const batch=await request('/api/project-runs',{command:'status',projectIds:[project.id],publish:true});
 assert.equal(batch.status,202);assert.equal(batch.data.publish,false);assert.equal(batch.data.projects.length,1);
 let finished;for(let i=0;i<150;i++){finished=(await request('/api/state')).data.batches.find(b=>b.id===batch.data.id);if(finished.status!=='running')break;await sleep(20);}
 assert.equal(finished.status,'failed','fixture returns invalid PR list: failure is surfaced per project');
 assert.equal(finished.projects[0].status,'failed');assert.ok(finished.projects[0].runId);
 assert.equal((await request('/api/project-runs',{command:'repair',projectIds:['missing']})).status,400);
 const limited=await request('/api/prs',{url:'https://github.com/example/repo/pull/9'});
 assert.match(limited.data.error,/rate limit/);
 assert.equal((await request('/api/state')).data.syncStatus.retryAt,'2099-01-01T00:00:00Z');
 await request('/api/prs',{url:'https://github.com/example/repo/pull/9'});
 const {readFile}=await import('node:fs/promises');const calls=(await readFile(log,'utf8')).trim().split('\n').map(JSON.parse);
 assert.equal(calls.filter(c=>c.name==='gh'&&c.args[2]==='9').length,1,'quota pause prevents repeat GitHub requests');
 const workers=calls.filter(c=>c.name==='codex');assert.equal(workers.length,3);


 assert.ok(workers[0].args.includes('default_permissions="pulsar-read"'));
 assert.equal(workers[2].args[workers[2].args.indexOf('-s')+1],'workspace-write');
 assert.equal(calls.some(c=>c.args.includes('push')||c.args.includes('merge')),false);
 }finally{child.kill('SIGTERM');await new Promise(r=>child.once('close',r));await rm(temp,{recursive:true,force:true});}
});
