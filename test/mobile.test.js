// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {once} from 'node:events';
import {mobileGateway} from '../scripts/mobile.mjs';
import {mobileSnapshot} from '../lib/mobile.js';
import {mergeTracker} from '../mobile/alerts.js';
import {executionFacts,EXECUTION_VERSION} from '../public/pr-status.js';

test('mobile view exposes only repo and PR identifiers, status, merge time and global switches',()=>{
 const pr={repo:'org/alpha',number:1,state:'OPEN',title:'PRIVATE',comments:[{body:'PRIVATE'}]};
 pr.execution={version:EXECUTION_VERSION,head:'',base:'',facts:executionFacts(pr),state:'ready',label:'PRIVATE'};
 const state={settings:{token:'PRIVATE',automation:{repairs:false}},runs:[{status:'running',output:'PRIVATE'},{status:'running',goal:{state:'waiting'}}],
  prs:[pr,{repo:'org/repo',number:2,state:'MERGED',mergedAt:'2026-03-03T00:00:00Z'},{repo:'org/repo',number:3,state:'CLOSED'}]};
 const result=mobileSnapshot(state);
 assert.equal(JSON.stringify(result).includes('PRIVATE'),false);
 assert.equal(result.active,1);
 assert.equal(result.automation.repairs,false);
 assert.deepEqual(result.open,[{repo:'org/alpha',number:1,status:'Ready for review'}]);
 assert.deepEqual(result.merged,[{repo:'org/repo',number:2,at:Date.parse('2026-03-03T00:00:00Z')}]);
});
test('merge alerts ignore initial history, duplicates and older backfills',()=>{
 const next=mergeTracker(),first={repo:'a/b',number:2,at:10},second={...first,repo:'c/d'};
 assert.deepEqual(next([first]),[]);
 assert.deepEqual(next([first,second,{...first,number:1,at:7}]),[second]);
 assert.deepEqual(next([second,first]),[]);
});
test('gateway pairs one device, enforces origin and exposes only fixed controls',async t=>{
 const origin='https://mobile.example.test';
 assert.throws(()=>mobileGateway({origin:'http://mobile.example.test'}));
 const calls=[];
 async function listen(server){
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections();});
  return server.address().port;
 }
 const miloPort=await listen(createServer(async(req,res)=>{
  let body='';
  for await(const data of req)body+=data;
  calls.push([req.url,body&&JSON.parse(body),req.headers.cookie]);
  res.end(req.url==='/api/mobile/status'?JSON.stringify({active:2}):JSON.stringify({token:'PRIVATE'}));
 }));
 const {server,code}=mobileGateway({origin,miloPort});
 const port=await listen(server);
 const send=(path,method='GET',headers={})=>new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port,path,method,headers:{host:new URL(origin).host,origin,'x-milo-action':'1',...headers}},async res=>{
   let body='';
   for await(const chunk of res)body+=chunk;
   resolve({status:res.statusCode,body,cookie:res.headers['set-cookie']?.[0]});
  });
  req.on('error',reject);
  req.end(method==='POST'?'{"automation":{"contributions":true}}':'');
 });
 for(const file of ['/','/app.js','/style.css','/manifest.webmanifest','/alerts.js','/sw.js','/icon.svg'])assert.equal((await send(file)).status,200);
 assert.equal((await send('/status')).status,401);
 assert.equal((await send('/pair','POST',{'x-milo-code':'bad'})).status,401);
 const pair=await send('/pair','POST',{'x-milo-code':code});
 assert.match(pair.cookie,/Secure; HttpOnly; SameSite=Strict/);
 const cookie=pair.cookie.split(';')[0];
 assert.equal((await send('/pause','POST',{cookie,origin:'https://other.example'})).status,403);
 assert.equal((await send('/pause','POST',{cookie,'x-milo-action':''})).status,403);
 assert.equal((await send('/status','GET',{cookie,host:'evil.example'})).status,403);
 assert.equal((await send('/api/state','GET',{cookie})).status,404);
 assert.equal((await send('/api/settings','POST',{cookie})).status,404);
 assert.equal((await send('/repairs','GET',{cookie})).status,404);
 assert.equal((await send('/status','GET',{cookie})).body,'{"active":2}');
 for(const path of ['/pause','/repairs'])assert.equal((await send(path,'POST',{cookie})).body,'{}');
 assert.deepEqual(calls,[['/api/mobile/status','',undefined],
  ['/api/settings',{automation:{monitorOnly:true}},undefined],
  ['/api/settings',{automation:{monitorOnly:false,repairs:true,shepherd:true,contributions:false,rsi:false}},undefined]]);
 assert.equal((await send('/disconnect','POST',{cookie})).status,200);
 assert.equal((await send('/status','GET',{cookie})).status,401);
});
