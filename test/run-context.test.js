// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {measureContext,classify,recentCodexAccess,observeCodexAccess} from '../lib/run-context.js';
import {contextHealth,contextSeries,contextView} from '../public/run-context-view.js';

let n=0;
const at=()=>new Date(Date.UTC(2026,9,8,10,0,n++)).toISOString();
const item=payload=>JSON.stringify({timestamp:at(),type:'response_item',payload});
const tokens=(input,output,window=100000)=>JSON.stringify({timestamp:at(),type:'event_msg',payload:{type:'token_count',info:{last_token_usage:{input_tokens:input,output_tokens:output},model_context_window:window}}});
const call=(id,cmds)=>item({type:'custom_tool_call',call_id:id,name:'exec',input:cmds.map(([c,cap])=>`text(await tools.exec_command({cmd:${JSON.stringify(c)},"max_output_tokens":${cap}}));`).join('\n')});
const output=(id,parts)=>item({type:'custom_tool_call_output',call_id:id,output:[{type:'input_text',text:'Script completed\nWall time 0.1 seconds\nOutput:\n'},...parts.map(([chars,original])=>({type:'input_text',text:JSON.stringify({exit_code:0,original_token_count:original,output:'x'.repeat(chars)})}))]});

const session=()=>[
 JSON.stringify({timestamp:at(),type:'session_meta',payload:{}}),
 item({type:'message',role:'user',content:[{type:'input_text',text:'p'.repeat(4000)}]}),
 call('a',[['cat library/milo/SKILL.md',5000],['gh pr view 1 --json body',5000]]),
 output('a',[[3000,700],[1000,250]]),
 tokens(3000,100),
 call('b',[['npm run typecheck',2000]]),
 output('b',[[8000,9000]]),
 tokens(7100,200),
 call('c',[['npm run typecheck',2000]]),
 output('c',[[8000,9000]]),
 tokens(12300,100),
 tokens(12300,100),
 tokens(6000,50),
].join('\n');

test('a command output is charged to the request that first carries it, split by output size',()=>{
 const c=measureContext(session());
 assert.equal(c.window,100000);
 assert.deepEqual(c.boot,{codex:2000,prompt:1000});
 assert.deepEqual(c.steps[0].by,{milo:3000,github:1000,agent:100});
 assert.deepEqual(c.steps[1].by,{checks:5000,agent:200});
 assert.equal(c.steps.length,3,'a repeated token count for the same request is ignored');
 assert.equal(c.peak,12300);
 assert.equal(c.compactions,1,'a drop in input tokens is a compaction');
 assert.equal(Object.values(c.totals).reduce((a,b)=>a+b,0),c.peak);
});

test('cuts and repeated commands are reported',()=>{
 const c=measureContext(session());
 assert.deepEqual(c.cuts.map(x=>[x.original,x.kept]),[[9000,2000],[9000,2000]]);
 assert.deepEqual(c.repeats.map(x=>[x.cmd,x.count,x.tokens]),[['npm run typecheck',2,2000]]);
});

test('commands are classified by what they read',()=>{
 assert.equal(classify('cat library/projects/nemoclaw/SKILL.md'),'adapter');
 assert.equal(classify('sed -n 1,80p library/references/commands.md'),'milo');
 assert.equal(classify('cat repo/AGENTS.md'),'project');
 assert.equal(classify('gh api repos/o/r/pulls/1'),'github');
 assert.equal(classify('npx tsc --noEmit'),'checks');
 assert.equal(classify('apply_patch'),'edit');
 assert.equal(classify('rg -n foo src'),'code');
});

test('the view draws one column per request and flags a cut output',()=>{
 const c=measureContext(session());
 assert.equal(contextSeries(c).length,c.steps.length+1);
 assert.equal(contextHealth(c).find(h=>h.title==='Cut outputs').tone,'warn');
 const html=contextView(c,{});
 assert.equal((html.match(/class="ctx-col"/g)||[]).length,c.steps.length);
 assert.doesNotMatch(html,/\u2014/);
 assert.match(contextView({error:'Only Codex runs record a context log.'}),/Only Codex runs/);
});

test('only actual, recent local Codex write turns inform the full access fallback',async t=>{
 const base=await mkdtemp(join(tmpdir(),'milo-access-'));
 t.after(()=>rm(base,{recursive:true,force:true}));
 const dir=join(base,'2026','12','21');
 await mkdir(dir,{recursive:true});
 const now=new Date(2026,11,21,12).getTime(),startedAt=new Date(now-1000).toISOString();
 const run={agent:'codex',permissions:{fullAccess:true,publish:true},threadId:'abc',startedAt,agentInfo:{}};
 const line=(type,mode,time=now)=>JSON.stringify({type,timestamp:new Date(time).toISOString(),payload:{sandbox_policy:{type:mode}}});
 const path=join(dir,'rollout-abc.jsonl');
 await writeFile(path,[line('response_item','read-only'),line('turn_context','read-only',now-5000),'incomplete'].join('\n'));
 assert.equal(await observeCodexAccess(run,base),undefined);
 await writeFile(path,line('turn_context','read-only'));
 for(const patch of [{readOnly:true},{agent:'cursor'},{remote:{}},{permissions:{fullAccess:false}},{threadId:'absent'}]){
  assert.equal(await observeCodexAccess({...run,...patch},base),undefined);
 }
 assert.equal(await recentCodexAccess([run],base,now),'read-only');
 assert.match(run.agentInfo.access,/Read only/);
 assert.equal(run.permissions.publish,true);
 assert.equal(await recentCodexAccess([run],base,now+86400000),undefined);
 await writeFile(join(dir,'rollout-new.jsonl'),line('turn_context','danger-full-access'));
 const newer={...run,threadId:'new',codexSandbox:undefined};
 assert.equal(await recentCodexAccess([newer,run],base,now),'danger-full-access');
});
