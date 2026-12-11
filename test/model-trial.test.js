// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startModel,checkFactory} from '../lib/factory.js';
import {trialSummary} from '../lib/cost.js';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const f={version:1,routing:{triage:{cursorModel:'claude-sonnet-5-5-medium'}},trial:{cursorModel:'claude-opus-5-5-high',kinds:['conflict','ci'],share:0.5}};

test('triage starts on its own Cursor model, and a trial splits conflict and failing-CI Goals by run id',()=>{
 assert.deepEqual(checkFactory(f),[]);
 assert.deepEqual(startModel(f,{kind:'triage'}),{model:'claude-sonnet-5-5-medium'});
 assert.deepEqual(startModel(f,{kind:'review',runId:'x'}),{},'other kinds keep the settings model');
 const arms=Array.from({length:400},(_,i)=>startModel(f,{kind:'repair',trouble:'ci',runId:`run-${i}-${i*7919}`}));
 const trial=arms.filter(a=>a.trial.arm==='trial');
 assert.ok(trial.length>120&&trial.length<280,'about half the runs');
 assert.ok(trial.every(a=>a.model==='claude-opus-5-5-high')&&arms.filter(a=>a.trial.arm==='base').every(a=>a.model===''));
 assert.deepEqual(startModel(f,{kind:'repair',trouble:'ci',runId:'same'}),startModel(f,{kind:'repair',trouble:'ci',runId:'same'}),'one run never changes arm');
 const best={...f,routing:{...f.routing,build:{cursorModel:'claude-opus-5-5-xhigh'},repair:{cursorModel:'claude-opus-5-5-xhigh'}}};
 assert.deepEqual(checkFactory(best),[]);
 assert.deepEqual([startModel(best,{kind:'build'}),startModel(best,{kind:'repair',trouble:'ci',runId:'x'})],[{model:'claude-opus-5-5-xhigh'},{model:'claude-opus-5-5-xhigh'}],'a repair route takes every Goal, so no trial splits it');
 assert.ok(checkFactory({...f,trial:{cursorModel:'x',kinds:['review']}}).some(e=>/trial\.kinds/.test(e)));
 assert.ok(checkFactory({...f,routing:{triage:{cursorModel:'bad id!'}}}).some(e=>/cursorModel/.test(e)));
});

test('Tokenomics compares the trial arms by runs that reached ready for review and spend',()=>{
 const at='2026-11-02T00:00:00Z',from=Date.parse('2026-11-01T00:00:00Z'),to=Date.parse('2026-11-03T00:00:00Z');
 const run=(arm,end)=>({status:'completed',finishedAt:at,trial:{kind:'ci',arm,model:'claude-opus-5-5-high',base:'claude-sonnet-5-5-high'},goal:{end:{kind:end}},spend:{measured:true,model:'m',tokens:{input:1e6,cached:0,output:0}}});
 const s=trialSummary({runs:[run('base','rfr'),run('base','blocked'),run('trial','merged')],from,to,prices:{'*':{input:1,cachedInput:0.1,output:10}}});
 assert.deepEqual(s.arms.map(a=>[a.arm,a.model,a.runs,a.rfr,a.usd]),[['base','Claude Sonnet 5.5',2,1,2],['trial','Claude Opus 5.5',1,1,1]]);
});

test('the run start applies the route and trial on Cursor only, and Shepherd restarts no longer inherit the last agent',()=>{
 assert.match(server,/if\(!waited&&!resumed&&worker\.agent==='cursor'\)\{[\s\S]*?const trouble=pr\?\.mergeable==='CONFLICTING'\?'conflict':pr&&failedChecks\(pr\)\.length\?'ci':'';/);
 assert.doesNotMatch(server,/next:true,agent:last\?\.agent,direction:`Warp Speed's Shepherd/);
 assert.doesNotMatch(server,/runAgent\(last\?\.agent\)/,'Shepherd\'s diagnosis is a fresh read on the settings agent too');
 assert.match(server,/trial:trialSummary\(\{runs:store\.state\.runs/);
});

test('Settings lists the model for each stage and saves the Triage, Build and Repair routes to the factory file',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/<section class="panel" id="settings-agent"><header class="panel-head"><h3>AI agent<\/h3><\/header>\s*\$\{agentRows\(\)\}/);
 assert.match(app,/row\('Default model','Every stage below without its own model uses this\.',modelPick\(\)\)/);
 assert.doesNotMatch(app,/function agentCard\(/,'the agent is a switch, not a card per agent');
 for(const s of ['triage','build','repair'])assert.match(app,new RegExp(`pick\\('${s}'\\)`));
 assert.match(app,/stageModel:async t=>\{[\s\S]*?api\('\/api\/factory\/routing',\{stage,cursorModel:t\.value\}\);factoryCache\.delete\('\/api\/factory'\)/);
 assert.match(server,/if\(!\['triage','build','repair'\]\.includes\(stage\)\)return json\(res,400/);
 assert.match(server,/const problems=checkFactory\(data\);if\(problems\.length\)return json\(res,400/);
});
