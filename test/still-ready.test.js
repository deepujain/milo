import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('the Ready for review box excludes closed, draft, stalled and held PRs',()=>{
 const state={monitor:{prs:{p:{state:'waiting'}}}};
 const ready=new Function('shepherdView',app.match(/const stillReady=p=>[^\n]*/)[0]+';return stillReady;')(p=>state.monitor.prs[p.id]||{});
 const pr={id:'p',state:'OPEN',isDraft:false};
 assert.equal(ready(pr),true);
 for(const status of ['stalled','held','needs-you']){state.monitor.prs.p.state=status;assert.equal(ready(pr),false);}
 state.monitor.prs.p.state='waiting';assert.equal(ready({...pr,isDraft:true}),false);assert.equal(ready({...pr,state:'MERGED'}),false);
});

test('a failure the Goal traced to the base branch reads as failing there too, in amber, not red',()=>{
 assert.match(app,/:outside\?`fails on \$\{pr\.baseRefName\|\|'main'\} too`/);
 assert.match(app,/badge\(status\[0\]\.toUpperCase\(\)\+status\.slice\(1\),working\?'purple':candidate\|\|gate\|\|localBlock\|\|wait\|\|outside\?'amber':/);
});

test('the PR table shows a local tooling blocker ahead of an earlier upstream wait',()=>{
 assert.match(app,/const localBlock=end\?\.kind==='blocked'&&run\.prNext\?\.\[pr\.number\]\?\.outcome==='tooling';/);
 assert.match(app,/wait=!working&&!saved&&!localBlock&&upstreamWait\(pr,/);
 assert.match(app,/:localBlock\?'Repair blocked':wait\?wait\.label:/);
});

test('readiness re-reads a head with a station still running before the two-hourly safety reads',()=>{
 assert.match(server,/\['draft-running','review-running'\]\.includes\(pr\.readiness\.state\)\?2:3;/);
});
