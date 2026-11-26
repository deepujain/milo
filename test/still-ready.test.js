import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('the Ready for review box counts only PRs still open, out of draft and not stalled',()=>{
 assert.match(app,/const stillReady=p=>p\.state==='OPEN'&&!p\.isDraft&&state\.monitor\?\.prs\?\.\[p\.id\]\?\.state!=='stalled';/);
 assert.match(app,/const isReadyNow=p=>!p\.isDraft&&READY_LABELS\.has\(nextAction\(p\)\.label\)&&stillReady\(p\);/);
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
