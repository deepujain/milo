// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzip,gunzipSync} from 'node:zlib';
import {promisify} from 'node:util';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('state reads use the current projection without rerunning repair reconciliation',()=>{
 for(const name of ['stateBody','stateDelta']){
  const body=new RegExp(`function ${name}\\([^)]*\\)\\{[\\s\\S]*?\\n\\}`).exec(server)[0];
  assert.doesNotMatch(body,/reconcilePRExecutions\(/);
 }
 assert.match(server,/updateTimer=setTimeout\(\(\)=>\{if\(executionReady&&reconcilePRExecutions\(\)\)store.save\(\);/,'mutations reconcile once per coalesced notification');
});

test('a burst of agent progress schedules only one execution reconciliation',()=>{
 const fn=/function broadcast\(\) \{[\s\S]*?\n\}/.exec(server)[0];
 let reconciles=0,saves=0,pending;
 const broadcast=new Function('reconcilePRExecutions','store','clients','setTimeout',`const executionReady=true,UPDATE_GAP=2000;let updateTimer=null,updateAt=0;${fn};return broadcast;`)(()=>{reconciles++;return true;},{save(){saves++;}},[],cb=>{pending=cb;return {unref(){}};});
 for(let n=0;n<100;n++)broadcast();
 assert.equal(reconciles,0);pending();assert.equal(reconciles,1);assert.equal(saves,1);
});

test('the full state is compressed once per version and served gzipped to pages that accept it',async()=>{
 const fn=/function gzippedState\(body\)\{[\s\S]*?\n\}/.exec(server)[0];
 let calls=0;const counted=(text,opts)=>{calls++;return promisify(gzip)(text,opts);};
 const gzippedState=new Function('gzipAsync',`let stateGzip=null;${fn};return gzippedState;`)(counted);
 const body={etag:'"a"',text:JSON.stringify({runs:Array(2000).fill({status:'completed'})})};
 const [one,two]=await Promise.all([gzippedState(body),gzippedState(body)]);
 assert.equal(calls,1,'concurrent page loads share one compression');
 assert.equal(gunzipSync(one).toString(),body.text);assert.equal(one,two);
 await gzippedState({etag:'"b"',text:'{}'});assert.equal(calls,2,'a new state version is compressed again');
 assert.match(server,/if\(\/\\bgzip\\b\/\.test\(req\.headers\['accept-encoding'\]\|\|''\)&&body\.text\.length>1<<20\)\{/);
 assert.match(server,/'Content-Encoding':'gzip',Vary:'Accept-Encoding'/);
});

test('delta refreshes do not hash the full snapshot and full readers share one hash',()=>{
 const body=/function stateBody\(\)\{[\s\S]*?\n\}/.exec(server)[0];
 const store={version:1,rev:7,serialized:()=>'{"runs":[]}'};
 let hashes=0,slots=2;
 const stateBody=new Function('store','diskAdmission','stateExtras','createHash',`let stateCache=null;${body};return stateBody;`)(
  store,{},()=>JSON.stringify({slots}),()=>{hashes++;return {update:()=>({digest:()=>'etag'})};});
 const first=stateBody();
 slots=3;store.version++;
 const second=stateBody();
 assert.equal(hashes,0);
 assert.equal(JSON.parse(first.text).slots,2);
 assert.equal(JSON.parse(second.text).slots,3);
 assert.equal(second.etag,stateBody().etag);assert.equal(hashes,1);
});
