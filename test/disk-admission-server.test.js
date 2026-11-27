import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';

test('API defers low-space jobs before cloning or spawning and accepts the same request after recovery',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-disk-api-')),bin=join(dir,'bin'),data=join(dir,'data'),workspace=join(dir,'repo');
 await Promise.all([mkdir(bin),mkdir(data),mkdir(workspace)]);
 const free=join(dir,'free'),calls=join(dir,'calls'),preload=join(dir,'preload.mjs');
 await writeFile(free,String(21*2**30));
 await writeFile(preload,`import fs from 'node:fs/promises';fs.statfs=async()=>({bavail:Number(await fs.readFile(process.env.DISK_FIXTURE,'utf8')),bsize:1});`);
 await writeFile(join(bin,'package.json'),'{}');
 const tool=`#!/usr/bin/env node
const fs=require('node:fs'),p=require('node:path'),name=p.basename(process.argv[1]),a=process.argv.slice(2);
fs.appendFileSync(process.env.CALL_LOG,JSON.stringify({name,args:a})+'\\n');
if(name==='gh'){
 if(a[0]==='api')console.log(JSON.stringify({login:'fixture'}));
 else if(a[1]==='diff')console.log('diff --git a/a.js b/a.js');
 else console.log(JSON.stringify({number:7,url:'https://github.com/example/repo/pull/7',title:'Fixture',author:{login:'fixture'},state:'OPEN',headRefOid:'abc123',baseRefOid:'base456',baseRefName:'main',headRefName:'feature',body:'Fixture',statusCheckRollup:[]}));
}else if(name==='git'){
 if(a.includes('get-url'))console.log('https://github.com/example/repo.git');
 if(a.includes('rev-parse'))console.log('abc123');
 if(a.includes('worktree')&&a.includes('--detach'))fs.mkdirSync(a[a.indexOf('--detach')+1],{recursive:true});
}else if(a.includes('--version')||a[0]==='login'){console.log('Fixture signed in');}
else{process.stdin.resume();process.stdin.on('end',()=>setTimeout(()=>console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'Fixture review complete.'}})),120));}
`;
 for(const name of ['gh','git','codex'])await writeFile(join(bin,name),tool,{mode:0o755});
 const project={id:'example--repo',name:'Fixture',repo:'example/repo',provider:'github'};
 const pr={id:'p',repo:project.repo,number:7,url:'https://github.com/example/repo/pull/7',state:'OPEN',author:{login:'fixture'},headRefOid:'abc123',baseRefName:'main',body:'Fixture',statusCheckRollup:[]};
 const other={id:'other--repo',repo:'other/repo',name:'Other',provider:'github'};
 await writeFile(join(data,'state.json'),JSON.stringify({projects:[project,other],prs:[pr,{...pr,id:'p2',number:8,url:'https://github.com/example/repo/pull/8'},{...pr,id:'other',repo:other.repo,url:'https://github.com/other/repo/pull/7'}],runs:[],settings:{workspaces:{'example/repo':workspace},externalStorage:{volume:'/fixture/disconnected',root:'/fixture/disconnected/WarpSpeed',id:'fixture'},projectStorage:{[other.repo]:{location:'external'}}}}));
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,['--import',preload,'server.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(port),WARPSPEED_SETUP:'off',WARPSPEED_DATA_DIR:data,PATH:bin+':'+process.env.PATH,DISK_FIXTURE:free,CALL_LOG:calls},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
 try{
  for(let i=0;i<500&&!output.includes('Warp Speed is ready');i++)await new Promise(r=>setTimeout(r,20));
  assert.match(output,/Warp Speed is ready/);
  const request=async(path,body)=>{const r=await fetch(`http://127.0.0.1:${port}${path}`,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});return {status:r.status,data:await r.json()};};
  for(const [path,body] of [['/api/commands',{command:'goal',target:project.id,prIds:['p']}],['/api/prs/p/run',{action:'review'}]]){
   const r=await request(path,body);assert.equal(r.status,507,JSON.stringify(r.data));assert.equal(r.data.deferred,true);assert.match(r.data.error,/disk space/i);
  }
  const blocked=(await request('/api/state')).data;assert.equal(blocked.runs.length,0);assert.equal(blocked.diskPressure.blocked,true);
  assert.equal((await request('/api/settings',{priorityRepairOnly:'yes'})).status,400);
  for(const n of [0,31,7.5,'7'])assert.equal((await request('/api/settings',{projectActivityDays:n})).status,400);
  assert.equal((await request('/api/settings',{projectActivityDays:7})).data.projectActivityDays,7);
  const focused=await request('/api/settings',{priorityRepairOnly:true,quotaProtection:{priorityProjects:[project.id]}});
  assert.equal(focused.status,200);assert.equal(focused.data.priorityRepairOnly,true);
  for(const [path,body] of [
   ['/api/commands',{command:'status',target:project.id,issueTask:'discover',issueUrls:[]}],
   ['/api/commands',{command:'launch',target:project.id}],
   ['/api/commands',{command:'train',target:project.id}],
   ['/api/commands',{command:'goal',target:other.id,prIds:['other']}],
   ['/api/prs/other/run',{action:'review'}]
  ]){const r=await request(path,body);assert.equal(r.status,409,JSON.stringify(r.data));assert.match(r.data.error,/Priority PR repair focus/);}
  await request('/api/settings',{priorityRepairOnly:false});
  const offline=await request('/api/commands',{command:'goal',target:other.id,prIds:['other']});
  assert.equal(offline.status,409);assert.match(offline.data.error,/External project storage is unavailable/);
  await request('/api/settings',{priorityRepairOnly:true});
  const schedule=await request('/api/schedules',{projectId:project.id,kind:'triage',cadence:{every:'hours',hours:1}});
  assert.equal(schedule.status,200,JSON.stringify(schedule.data));
  const scheduled=await request(`/api/schedules/${schedule.data.id}/run`,{});
  assert.equal(scheduled.status,409);assert.match(scheduled.data.error,/Priority PR repair focus/,'scheduled work uses the same gate');
  await writeFile(free,String(50*2**30));
  const sweep=await request('/api/commands',{command:'repair',target:project.id});
  assert.equal(sweep.status,507,'a project repair reserves both worktrees, not only its first PR');
  const invoked=(await readFile(calls,'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(invoked.some(c=>c.name==='codex'||c.name==='git'&&c.args.some(a=>['clone','fetch','worktree'].includes(a))),false,'nothing heavy ran before admission');
  await writeFile(free,String(80*2**30));
  const started=await request('/api/prs/p/run',{action:'review'});assert.equal(started.status,202,JSON.stringify(started.data));
  let state;
  for(let i=0;i<400;i++){state=(await request('/api/state')).data;if(state.runs.find(r=>r.id===started.data.id)?.finishedAt)break;await new Promise(r=>setTimeout(r,20));}
  const run=state.runs.find(r=>r.id===started.data.id);assert.equal(run.status,'completed',JSON.stringify(run));
  assert.equal(state.diskPressure.reservedBytes,0);assert.equal(state.diskPressure.blocked,false);
  await writeFile(join(data,'disk-usage.json'),JSON.stringify({projects:[{repo:project.repo,checkout:2**30,trees:[{number:7,bytes:2*2**30},{number:99,bytes:80*2**30}]}]}));
  await writeFile(free,String(44*2**30));
  const repair=await request('/api/commands',{command:'goal',target:project.id,prIds:['p']});
  assert.equal(repair.status,202,JSON.stringify(repair.data));
  const recovering=(await request('/api/state')).data;
  assert.equal(recovering.diskPressure.reservedBytes,12*2**30,'the existing PR repair fits while preserving the 20 GiB reserve');
 }finally{
  const ended=once(child,'close');child.kill('SIGTERM');await ended;await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
 }
});
