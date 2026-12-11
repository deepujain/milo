// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {REPO_BATCH,DETAIL_PAGE,LIGHT_PAGE,mergedWindow,mergedSearch,mergedQuery,parseMerged,closedSearch,parseClosed,reviewedSearch,reviewedQuery,parseReviewed,createMergedReceipts,githubFailure,isTestPath,isDocPath} from '../lib/merged.js';
import {WIDTH,receiptRows,rowsText,rowText,itemType,itemStats,storeIdentity,barcode,share} from '../public/receipt.js';

const since='2026-09-29T07:00:00.000Z',now=Date.parse('2026-09-29T20:00:00Z');
const rollup={state:'SUCCESS',contexts:{checkRunCount:84,checkRunCountsByState:[{state:'SUCCESS',count:63},{state:'SKIPPED',count:21},{state:'FAILURE',count:0}]}};
const node=(n,extra={})=>({number:n,title:`fix(tunnel): validate cloudflared PID identity ${n}`,url:`https://github.com/NVIDIA/NemoClaw/pull/${n}`,mergedAt:'2026-09-29T18:00:00Z',
  additions:120,deletions:34,changedFiles:2,baseRefName:'main',headRefOid:'abcdef1234567890',mergeCommit:{oid:'77e166aa99'},author:{login:'monalisa'},
  files:{nodes:[{path:'src/tunnel.ts',additions:100,deletions:30},{path:'test/tunnel.test.ts',additions:20,deletions:4}]},
  commits:{totalCount:4},lastCommit:{nodes:[{commit:{statusCheckRollup:rollup}}]},
  reviews:{totalCount:3,nodes:[{state:'COMMENTED',author:{login:'coderabbitai'}},{state:'CHANGES_REQUESTED',author:{login:'bob'}},{state:'APPROVED',author:{login:'alice'}}]},
  closingIssuesReferences:{nodes:[{number:12405,url:'https://github.com/NVIDIA/NemoClaw/issues/12405'}]},...extra});

test('merged search is scoped to author, repo and the local-midnight window',()=>{
  const w=mergedWindow(since,null,now);
  assert.equal(mergedSearch('NVIDIA/NemoClaw','monalisa',w),'is:pr is:merged author:monalisa repo:NVIDIA/NemoClaw merged:>=2026-09-29T07:00:00+00:00');
  const y=mergedWindow('2026-09-28T07:00:00Z','2026-09-29T07:00:00Z',now);
  assert.match(mergedSearch('a/b','me',y),/merged:2026-09-28T07:00:00\+00:00\.\.2026-09-29T06:59:59\+00:00$/);
  assert.throws(()=>mergedWindow('nope',null,now));
  assert.throws(()=>mergedWindow('2007-06-01T00:00:00Z',null,now),/2008/);
  assert.equal(w.long,undefined);
  const month=mergedWindow('2026-08-31T07:00:00Z',null,now);assert.equal(month.long,undefined);
  const year=mergedWindow('2025-01-01T08:00:00Z','2026-01-01T08:00:00Z',now);assert.equal(year.long,true);
  assert.match(mergedSearch('a/b','me',year),/merged:2025-01-01T08:00:00\+00:00\.\.2026-01-01T07:59:59\+00:00 sort:created-desc$/);
  assert.equal(mergedWindow('2026-07-02T07:00:00Z',null,now).long,true);
  const q=mergedQuery(['NVIDIA/NemoClaw','apache/airflow'],'monalisa',w);
  assert.match(q,/rateLimit\{remaining resetAt cost\}/);
  assert.match(q,/r0:search\(type:ISSUE,first:100,query:"is:pr is:merged author:monalisa repo:NVIDIA\/NemoClaw/);
  assert.match(q,/pageInfo\{hasNextPage endCursor\}/);
  assert.match(q,/r1:search/);assert.match(q,/closingIssuesReferences/);
  assert.match(q,/statusCheckRollup\{state contexts\(first:1\)\{checkRunCount checkRunCountsByState\{state count\}\}\}/);
  assert.throws(()=>mergedQuery(['bad repo'],'me',w));assert.throws(()=>mergedQuery(['a/b'],'me"}',w));
});

test('parsing keeps real numbers, drops bots and PRs outside the window, and only counts complete file lists',()=>{
  const w=mergedWindow(since,null,now);
  const {items,incomplete}=parseMerged(['NVIDIA/NemoClaw'],{r0:{issueCount:3,nodes:[node(12491),node(12490,{mergedAt:'2026-09-28T10:00:00Z'}),node(12488,{changedFiles:250})]}},w);
  assert.equal(incomplete,false);
  assert.deepEqual(items.map(i=>i.number),[12488,12491]);
  const [b,a]=items;
  assert.deepEqual(a.reviewers,['alice','bob']);assert.equal(a.approvals,1);assert.equal(a.changesRequested,1);
  assert.equal(a.commits,4);assert.equal(a.changedFiles,2);assert.equal(a.ci,'SUCCESS');assert.equal(a.fixes[0].number,12405);
  assert.deepEqual(a.checks,{total:84,passed:84,waiting:0,failed:0},'counted like the PR Checks tab: every check run, skipped ones pass');
  const failing={state:'FAILURE',contexts:{checkRunCount:84,checkRunCountsByState:[{state:'SUCCESS',count:80},{state:'FAILURE',count:2},{state:'IN_PROGRESS',count:2}]}};
  assert.deepEqual(parseMerged(['a/b'],{r0:{issueCount:1,nodes:[node(1,{lastCommit:{nodes:[{commit:{statusCheckRollup:failing}}]}})]}},w).items[0].checks,{total:84,passed:80,waiting:2,failed:2});
  assert.equal(parseMerged(['a/b'],{r0:{issueCount:1,nodes:[node(1,{lastCommit:{nodes:[{commit:{statusCheckRollup:{state:'SUCCESS'}}}]}})]}},w).items[0].checks,null,'an older query without counts reports nothing');
  assert.equal(a.testLines,24);assert.equal(a.docLines,0);
  assert.equal(b.testLines,null,'250 changed files but only 100 listed: no share is claimed');
  assert.ok(isTestPath('pkg/foo_test.go')&&isTestPath('src/a.spec.ts')&&isTestPath('tests/x.py')&&!isTestPath('src/latest.ts'));
  assert.ok(isDocPath('docs/guide.md')&&isDocPath('README.md')&&!isDocPath('test/README.md'));
  assert.equal(parseMerged(['a/b'],{r0:{issueCount:60,nodes:[node(1)]}},w).incomplete,true);
});

function fakeGh(remaining=4000){
  const calls=[];
  return {calls,gh:async args=>{
    const q=args.find(a=>a.startsWith('query='));if(/is:unmerged|reviewed-by:/.test(q))return JSON.stringify({data:{}});const n=(q.match(/ r\d+:search/g)||[]).length;calls.push(n);
    const data={rateLimit:{remaining,resetAt:new Date(now+3600e3).toISOString(),cost:1}};
    for(let i=0;i<n;i++)data[`r${i}`]={issueCount:1,nodes:[node(100+i)]};
    return JSON.stringify({data});
  }};
}

test('receipts are batched, cached two minutes and shared across tabs',async()=>{
  let t=now;const {gh,calls}=fakeGh();
  const r=createMergedReceipts({gh,now:()=>t});
  const repos=Array.from({length:REPO_BATCH+2},(_,i)=>`org/repo${i}`);
  const [a,b]=await Promise.all([r.get({login:'me',repos,since}),r.get({login:'me',repos,since})]);
  assert.deepEqual(calls,[REPO_BATCH,2],'12 repositories take two queries; concurrent callers share them');
  assert.equal(a.items.length,12);assert.equal(b.items.length,12);
  t+=60000;await r.get({login:'me',repos,since});assert.equal(calls.length,2,'cached inside the TTL');
  t+=61000;await r.get({login:'me',repos,since});assert.equal(calls.length,4,'refreshes after two minutes');
});

test('low quota backs off and a failed refresh serves the saved receipt',async()=>{
  let t=now,fail=false;const {gh,calls}=fakeGh(100);
  const r=createMergedReceipts({gh:async a=>{if(fail)throw new Error('GitHub rate limit reached.');return gh(a);},now:()=>t,lowWater:500,backoffMs:300000});
  const first=await r.get({login:'me',repos:['a/b'],since});
  assert.ok(first.backoff);assert.equal(first.remaining,100);
  t+=200000;await r.get({login:'me',repos:['a/b'],since});assert.equal(calls.length,1,'no request during backoff');
  await assert.rejects(r.get({login:'me',repos:['c/d'],since}),/quota is low/);
  t+=400000;fail=true;
  const stale=await r.get({login:'me',repos:['a/b'],since});
  assert.equal(stale.stale,true);assert.match(stale.error,/rate limit/);assert.equal(stale.items.length,1);
});

test('the All range searches every merge, newest first, and continues with cursors',()=>{
  const w=mergedWindow('all',null,now);
  assert.deepEqual(w,{since:null,until:null,all:true});
  const s=mergedSearch('NVIDIA/NemoClaw','monalisa',w);
  assert.equal(s,'is:pr is:merged author:monalisa repo:NVIDIA/NemoClaw sort:created-desc');assert.doesNotMatch(s,/merged:/);
  const q=mergedQuery(['a/b','c/d'],'me',w,[null,'Y3Vyc29yOjEwMA=='],{sizes:[DETAIL_PAGE,LIGHT_PAGE]});
  assert.match(q,/r0:search\(type:ISSUE,first:30,query:/);assert.match(q,/r1:search\(type:ISSUE,first:50,after:"Y3Vyc29yOjEwMA==",query:/);
  assert.match(q,/statusCheckRollup/);assert.match(q,/files\(first:100\)/);
  const light=mergedQuery(['a/b'],'me',w,[],{detail:false});
  assert.doesNotMatch(light,/statusCheckRollup|files\(/,'older pages leave out the heavy fields');
  const lightItem=parseMerged(['a/b'],{r0:{issueCount:1,nodes:[node(1,{files:undefined,lastCommit:undefined})]}},w).items[0];
  assert.equal(lightItem.checks,null);assert.equal(lightItem.testLines,null,'and nothing is invented for them');
  const old=node(1,{mergedAt:'2019-01-01T00:00:00Z'});
  assert.equal(parseMerged(['a/b'],{r0:{issueCount:1,nodes:[old]}},w).items.length,1,'no date floor');
});

// total merged PRs per repo, served with cursors at the requested page size. fail(n,q) may throw on call n.
function pagedGh(total,{remaining=4000,fail=()=>{}}={}){
  const calls=[];
  return {calls,gh:async args=>{
    const q=args.find(a=>a.startsWith('query='));if(/is:unmerged|reviewed-by:/.test(q))return JSON.stringify({data:{}});calls.push(q);fail(calls.length,q);
    const data={rateLimit:{remaining,resetAt:new Date(now+3600e3).toISOString(),cost:2}};
    for(const m of q.matchAll(/ r(\d+):search\(type:ISSUE,first:(\d+)(?:,after:"(\d+)")?,query:"[^"]*repo:([\w./-]+)/g)){
      const from=Number(m[3]||0),count=Math.max(0,Math.min(Number(m[2]),total-from));
      const heavy=/statusCheckRollup/.test(q)?{}:{files:undefined,lastCommit:undefined};
      const nodes=Array.from({length:count},(_,k)=>node(from+k+1,{mergedAt:new Date(Date.parse('2025-03-01T00:00:00Z')+(from+k)*3600e3).toISOString(),...heavy}));
      data[`r${m[1]}`]={issueCount:total,pageInfo:{hasNextPage:from+count<total,endCursor:String(from+count)},nodes};
    }
    return JSON.stringify({data});
  }};
}

test('All pages through every merge, caps at 1000, caches ten minutes and shares in-flight work',async()=>{
  let t=now;const {gh,calls}=pagedGh(250);
  const r=createMergedReceipts({gh,now:()=>t});
  const [a,b]=await Promise.all([r.get({login:'me',repos:['a/b'],since:'all'}),r.get({login:'me',repos:['a/b'],since:'all'})]);
  assert.equal(calls.length,6,'30 detailed, then 50 per light page; concurrent callers share them');
  assert.match(calls[0],/first:30,query/);assert.match(calls[1],/first:50,after:"30"/);assert.doesNotMatch(calls[1],/statusCheckRollup/);
  assert.equal(a.items.length,250);assert.equal(b.items.length,250);assert.equal(a.truncated,false);assert.equal(a.incomplete,false);
  assert.equal(a.items.filter(i=>i.checks).length,DETAIL_PAGE,'check runs only for the newest 30');
  assert.equal(a.detailed,DETAIL_PAGE);assert.equal(a.requests,8,'six merged pages plus one returns and one reviews search');assert.equal(a.cost,12);
  t+=9*60000;await r.get({login:'me',repos:['a/b'],since:'all'});assert.equal(calls.length,6,'cached for ten minutes');
  t+=2*60000;await r.get({login:'me',repos:['a/b'],since:'all'});assert.equal(calls.length,12,'refreshed after ten minutes');
  const big=pagedGh(1500),rb=createMergedReceipts({gh:big.gh,now:()=>now});
  const capped=await rb.get({login:'me',repos:['a/b'],since:'all'});
  assert.equal(capped.items.length,1000);assert.equal(capped.truncated,true);assert.equal(capped.incomplete,false);assert.match(big.calls.at(-1),/first:20,/,'the last page stops exactly at the search cap');
  const low=pagedGh(500,{remaining:100}),rl=createMergedReceipts({gh:low.gh,now:()=>now,lowWater:500});
  const part=await rl.get({login:'me',repos:['a/b'],since:'all'});
  assert.equal(low.calls.length,1,'a low quota stops paging');assert.equal(part.incomplete,true);assert.equal(part.truncated,false);
});

const timeout=()=>Object.assign(new Error('Command failed: gh api graphql'),{code:1,stderr:"gh: We couldn't respond to your request in time. Sorry about that. (HTTP 504)\n"});

test('a GitHub timeout is retried with backoff, splitting the batch and then shrinking the page',async()=>{
  const waits=[];let failing=2;
  const f=pagedGh(40,{fail:()=>{if(failing>0){failing--;throw timeout();}}});
  const r=createMergedReceipts({gh:f.gh,now:()=>now,sleep:async ms=>waits.push(ms)});
  const out=await r.get({login:'me',repos:['a/b','c/d','e/f'],since:'all'});
  assert.deepEqual(waits,[1000,2000],'waits 1 s, then 2 s');
  assert.equal((f.calls[1].match(/ r\d+:search/g)||[]).length,1,'the retry asks for one repository');
  assert.match(f.calls[2],/first:15,/,'and then for half the page');
  assert.equal(out.items.length,120);assert.equal(out.incomplete,false);
  let always=pagedGh(10,{fail:()=>{throw timeout();}});
  await assert.rejects(createMergedReceipts({gh:always.gh,now:()=>now,sleep:async()=>{}}).get({login:'me',repos:['a/b'],since:'all'}),e=>{
    assert.equal(e.message,'GitHub took too long to answer. Press PRINT again in a moment.');assert.doesNotMatch(e.message,/start time|authentication/i);return true;});
  const some=pagedGh(10,{fail:(k,q)=>{if(/repo:c\/d/.test(q))throw timeout();}});
  const partial=await createMergedReceipts({gh:some.gh,now:()=>now,sleep:async()=>{}}).get({login:'me',repos:['a/b','c/d'],since:'all'});
  assert.equal(partial.incomplete,true,'a repository that never answers is reported, not fatal');assert.ok(partial.items.length>=10);assert.match(partial.failures[0],/too long/);
});

test('partial GraphQL errors keep their data, and errors are named for what went wrong',async()=>{
  const body={data:{rateLimit:{remaining:4000,resetAt:new Date(now+3600e3).toISOString(),cost:1},r0:{issueCount:1,pageInfo:{hasNextPage:false},nodes:[node(7)]}},errors:[{message:'Something went wrong while executing your query.'}]};
  const r=createMergedReceipts({gh:async()=>{throw Object.assign(new Error('Command failed: gh'),{code:1,stdout:JSON.stringify(body),stderr:'gh: Something went wrong'});},now:()=>now});
  const out=await r.get({login:'me',repos:['a/b','c/d'],since:'all'});
  assert.equal(out.items.length,1,'gh exits 1 but the data is used');assert.equal(out.incomplete,true);
  assert.equal(githubFailure({stderr:'gh: HTTP 401: Bad credentials'}).message,'GitHub rejected the sign-in. Run gh auth login, then press PRINT.');
  assert.equal(githubFailure(timeout()).transient,true);
  assert.equal(githubFailure({message:'GitHub rate limit reached. Saved data is shown; sync will resume automatically.'}).transient,false);
  assert.match(githubFailure({stderr:'gh: Could not resolve to a Repository with the name x/y.'}).message,/^GitHub could not complete the search: Could not resolve/);
  assert.throws(()=>mergedWindow('nope',null,now),e=>e.input===true&&/valid start time/.test(e.message),'only bad input says start time');
  assert.equal(mergedWindow('all',null,now).all,true);
});

const model=(items,extra={})=>({store:storeIdentity({name:'NemoClaw',repo:'NVIDIA/NemoClaw'}),contributor:'MONALISA',date:'09/29/2026',time:'19:26',shift:'TODAY',
  grouped:false,empty:['Nothing merged yet today.'],notes:[],items,...extra});
const parsed=()=>parseMerged(['NVIDIA/NemoClaw'],{r0:{issueCount:1,nodes:[node(12491)]}},mergedWindow(since,null,now)).items.map(i=>({...i,repoLabel:'NemoClaw',time:'TUE 11:00 AM'}));
const FABRICATED=/ACCOUNT #|TERMINAL #|TC#|ST# |OP# |TE# |TR# |MAINTAINER|MERGE-IT|\(\d{3}\)|\*{4} \*{4}/;

test('receipt rows print real values in a fixed-width supermarket layout',()=>{
  const items=parsed(),rows=receiptRows(model(items)),text=rowsText(rows);
  for(const r of rows.filter(r=>r.kind==='text'&&r.size===1))assert.ok([...rowText(r)].length<=WIDTH,`row fits: ${rowText(r)}`);
  assert.match(text,/NEMOCLAW MERGE MART/);assert.match(text,/^ +CONTRIBUTOR MONALISA$/m);assert.match(text,/github\.com\/NVIDIA\/NemoClaw/);
  assert.match(text,/^FIX ISSUE#12405 PR#12491 {10}\+120\/-34$/m);
  assert.match(text,/^2 FILES  84 CHECKS OK  4 COMMITS\nBAGGED \u2713 BY @ALICE {12}TUE 11:00 AM$/m,'the time moves to the BAGGED BY row when the numbers fill theirs; only approvers are bagged');
  const noApprover=rowsText(receiptRows(model(items.map(i=>({...i,approvals:0})))));
  assert.match(noApprover,/^2 FILES  84 CHECKS OK  4 COMMITS\n {30}TUE 11:00 AM$/m,'without approvers the time gets its own row');
  assert.doesNotMatch(noApprover,/BAGGED|\u2713/,'no approving review, no check');
  assert.match(text,/^ +SUBTOTAL +\+120$/m);assert.match(text,/^ {4}TAX 1 +TESTS 15\.58% +24$/m);assert.match(text,/^ {4}TAX 2 +DOCS 0\.00% +0$/m);
  assert.match(text,/ TOTAL +154$/m);assert.match(text,/CI TEND +1\/1$/m);assert.match(text,/CHANGE DUE +1$/m);
  assert.match(text,/^ +YOU SAVED 34 LINES$/m);assert.doesNotMatch(text,/RETURNS/);
  assert.match(text,/^APPROVAL # 77E166A +MERGE OF PR#12491$/m,'the real merge commit');
  assert.match(text,/^REF # ABCDEF1 +HEAD OF PR#12491$/m,'the real head commit');
  assert.match(text,/# ITEMS SOLD 1/);assert.match(text,/^ +#12491$/m,'the barcode is labelled with the PR numbers it encodes');
  assert.doesNotMatch(text,/https:/,'URLs live in the links, not in printed text');
  assert.doesNotMatch(text,/warpspeed/i);assert.doesNotMatch(text,/\u2014/);
  const item=rows.find(r=>rowText(r).startsWith('FIX ISSUE'));
  assert.deepEqual(item.segs.filter(s=>s.href).map(s=>s.href),['https://github.com/NVIDIA/NemoClaw/issues/12405','https://github.com/NVIDIA/NemoClaw/pull/12491']);
  assert.deepEqual(item.segs.filter(s=>/add|del/.test(s.cls)).map(s=>s.t),['+120','-34']);
  const code=rows.find(r=>r.kind==='barcode');assert.equal(code.seed,'#12491');assert.ok(barcode(code.seed).bars.length>10);
  assert.equal(itemType('feat(ui)!: add receipt'),'FEAT');assert.equal(itemType('Revert "x"'),'RETURN');assert.equal(itemType('Bump deps'),'PR');
});

test('an approving review prints a green check between BAGGED and BY that reads as approved',()=>{
  const items=parsed(),bagged=rows=>rows.filter(r=>rowText(r).startsWith('BAGGED'));
  const [one]=bagged(receiptRows(model(items.map(i=>({...i,reviewers:['rsliter'],approvals:1,changedFiles:18,commits:15,time:'MON 2:33 PM'})))));
  assert.equal(rowText(one),'BAGGED \u2713 BY @RSLITER           MON 2:33 PM');
  assert.equal([...rowText(one)].length,WIDTH,'the check takes one cell and the time stays right-aligned');
  assert.deepEqual(one.segs.slice(0,3).map(s=>[s.t,s.cls]),[['BAGGED ',''],['\u2713','check'],[' BY @RSLITER','']]);
  assert.equal(one.cls,'fine');assert.equal(one.sr,'Bagged, approved, by @rsliter, MON 2:33 PM');
  const longRows=receiptRows(model(items.map(i=>({...i,reviewers:['a-really-long-reviewer-login'],approvals:1}))));
  for(const r of longRows.filter(r=>r.kind==='text'&&r.size===1))assert.ok([...rowText(r)].length<=WIDTH,`row fits: ${rowText(r)}`);
  assert.match(rowsText(longRows),/^ {30}TUE 11:00 AM\nBAGGED \u2713 BY @A-REALLY-LONG-REVIEWER-LOGIN$/m,'a long name keeps the time right-aligned on its own row');
  assert.equal(bagged(longRows)[0].sr,'Bagged, approved, by @a-really-long-reviewer-login');
  const many=['reviewer-one','reviewer-two','reviewer-three','reviewer-four'];
  const [crowd]=bagged(receiptRows(model(items.map(i=>({...i,reviewers:many,approvals:4})))));
  assert.equal(rowText(crowd),'BAGGED \u2713 BY @REVIEWER-ONE @REVIEWER-TWO +2');
  assert.equal(crowd.sr,'Bagged, approved, by @reviewer-one @reviewer-two and 2 more');
  const unapproved=receiptRows(model(items.map(i=>({...i,reviewers:['bob'],approvals:0}))));
  assert.equal(bagged(unapproved).length,0,'a change request or comment is never bagged');
  assert.ok(unapproved.every(r=>!r.sr&&!(r.segs||[]).some(s=>s.cls==='check')),'the check is never invented');
});

test('store terms carry real values and fabricated fields never print',()=>{
  const items=parsed();
  const two=[...items,{...items[0],number:12492,title:'Revert "fix(tunnel): x"',additions:300,deletions:700,testLines:0,docLines:250,mergedAt:'2026-09-29T19:00:00Z',mergeSha:'f8dbc3fe17',headSha:'1f19393a96'}];
  const text=rowsText(receiptRows(model(two)));
  const changed=two.reduce((n,i)=>n+i.additions+i.deletions,0),tests=two.reduce((n,i)=>n+i.testLines,0),docs=two.reduce((n,i)=>n+i.docLines,0);
  assert.equal(changed,1154);
  assert.equal(text.match(/TAX 1 +TESTS ([\d.]+%) +([\d,]+)$/m).slice(1).join(' '),`${share(tests,changed)} ${tests}`,'TAX 1 is the real test share');
  assert.equal(text.match(/TAX 2 +DOCS ([\d.]+%) +([\d,]+)$/m).slice(1).join(' '),`${share(docs,changed)} ${docs}`,'TAX 2 is the real docs share');
  assert.match(text,/ TOTAL +1,154$/m);assert.match(text,/SUBTOTAL +\+420$/m);assert.match(text,/YOU SAVED 734 LINES/);
  assert.match(text,/RETURNS +1$/m);assert.match(text,/^RETURN ISSUE#12405 PR#12492 +\+300\/-700$/m);
  assert.match(text,/^APPROVAL # F8DBC3F +MERGE OF PR#12492$/m,'the latest merge');
  for(const m of [model(items),model([]),model([],{void:{title:'** VOID **',lines:['THIS REGISTER NEEDS A RESTART.']}}),{...model(items),grouped:true}]){
    const rows=receiptRows(m),text=rowsText(rows);
    assert.doesNotMatch(text,FABRICATED);
    for(const r of rows.filter(r=>r.kind==='text'))assert.doesNotMatch(r.segs.map(s=>s.t).join(''),FABRICATED,'paper rows too');
  }
  const bare=rowsText(receiptRows(model(items.map(i=>({...i,title:'Bump deps',fixes:[{number:1,url:'u1'},{number:2,url:'u2'}],checks:null,ci:null,approvals:0,changedFiles:0,commits:0,testLines:null})),{contributor:''})));
  assert.match(bare,/^PR ISSUE#1 \+1 PR#12491 +\+120\/-34$/m);assert.match(bare,/^ {30}TUE 11:00 AM$/m);
  assert.doesNotMatch(bare,/CHECKS|BAGGED BY|CONTRIBUTOR|FILES|COMMITS|TEST LINES/,'missing data is omitted, not invented');
  const failing={...items[0],checks:{total:84,passed:82,waiting:0,failed:2}};
  assert.equal(itemStats(failing).segs.map(s=>s.t).join(''),'2 FILES  82/84 CHECKS  4 COMMITS');
  assert.match(rowsText(receiptRows(model([failing]))),/CI TEND +0\/1$/m);
  assert.equal(itemStats({changedFiles:18,commits:5,checks:{total:84,passed:84,waiting:0,failed:0}},8).segs.map(s=>s.t).join(''),'18 FILES  84 CHECKS OK  5 CMTS','shortens to share a row with a short time');
});

test('empty and void receipts',()=>{
  const empty=rowsText(receiptRows(model([])));
  assert.match(empty,/\*\*\* NO SALE \*\*\*/);assert.match(empty,/# ITEMS SOLD 0/);assert.match(empty,/Nothing merged yet today/);assert.match(empty,/ TOTAL +0$/m);
  assert.equal(receiptRows(model([])).some(r=>r.kind==='barcode'),false,'no barcode without PRs');
  const all=storeIdentity(null,3);assert.equal(all.name,'MAIN STREET MERGES');assert.deepEqual(all.address,['3 STORES ON GITHUB.COM']);
  const voided=rowsText(receiptRows(model([],{void:{title:'** VOID **',lines:['THIS REGISTER NEEDS A RESTART.']}})));
  assert.match(voided,/VOID/);assert.doesNotMatch(voided,/NO SALE|warpspeed/i);
});

test('PRs closed without merging print as returns and never change the totals',()=>{
  const w=mergedWindow(since,null,now);
  assert.match(closedSearch('a/b','me',w),/^is:pr is:closed is:unmerged author:me repo:a\/b updated:>=/);
  const got=parseClosed(['a/b'],{c0:{issueCount:2,nodes:[{number:631,title:'fix(baseline): x',url:'u',closedAt:new Date(now-3600e3).toISOString(),merged:false,additions:49,deletions:1},{number:9,closedAt:new Date(now-3600e3).toISOString(),merged:true}]}},w);
  assert.deepEqual(got.items.map(i=>i.number),[631],'a merged PR is never a return');
  const base={store:{name:'X MERGE MART',address:['github.com/a/b']},shift:'TODAY',date:'d',time:'t',empty:['none'],
    items:[{number:1,title:'fix: y',url:'u1',additions:10,deletions:2,mergedAt:new Date(now).toISOString(),time:'MON 1:00 PM'}]};
  const plain=rowsText(receiptRows(base)),withReturn=rowsText(receiptRows({...base,returned:[{...got.items[0],time:'THU 7:12 AM'}]}));
  assert.match(withReturn,/\*\* RETURNED UNMERGED \*\*\n *FIX PR#631 +\+49\/-1\nCLOSED UNMERGED +THU 7:12 AM/);
  assert.match(withReturn,/# ITEMS SOLD 1\n *# ITEMS RETURNED 1/);
  const totals=t=>t.split('\n').filter(l=>/SUBTOTAL|TOTAL|YOU SAVED|ITEMS SOLD/.test(l));
  assert.deepEqual(totals(withReturn),totals(plain),'returns leave every total unchanged');
  assert.match(rowsText(receiptRows({...base,items:[],returned:[{...got.items[0],time:'THU'}]})),/NO SALE[\s\S]*RETURNED UNMERGED[\s\S]*SUBTOTAL +0/);
});

test('reviews you gave print in their own section, only when submitted in the window, and never change the totals',()=>{
  const w=mergedWindow(since,null,now),inside=new Date(now-3600e3).toISOString(),before=new Date(Date.parse(since)-864e5).toISOString();
  assert.match(reviewedSearch('NVIDIA/NemoClaw','me',w),/^is:pr reviewed-by:me -author:me repo:NVIDIA\/NemoClaw updated:>=/);
  assert.match(reviewedQuery(['a/b'],'me',w),/v0:search\(type:ISSUE,first:50,query:"is:pr reviewed-by:me[\s\S]*reviews\(first:30,author:"me"\)/);
  assert.throws(()=>reviewedQuery(['a/b'],'me"x',w),/login/);
  const got=parseReviewed(['a/b'],{v0:{issueCount:3,nodes:[
    {number:5,title:'fix: a',url:'u5',merged:true,author:{login:'alice'},reviews:{nodes:[{state:'CHANGES_REQUESTED',submittedAt:inside},{state:'APPROVED',submittedAt:inside}]}},
    {number:6,title:'feat: b',url:'u6',merged:false,author:{login:'bob'},reviews:{nodes:[{state:'COMMENTED',submittedAt:before}]}},
    {number:7,title:'docs: c',url:'u7',merged:false,author:{login:'carol'},reviews:{nodes:[{state:'PENDING',submittedAt:inside}]}}]}},w);
  assert.deepEqual(got.items.map(i=>[i.number,i.verdict,i.rounds,i.author,i.merged]),[[5,'APPROVED',2,'alice',true]],'older and pending reviews are left out');
  assert.equal(got.incomplete,false);
  const base={store:{name:'X MERGE MART',address:['github.com/a/b']},shift:'TODAY',date:'d',time:'t',empty:['none'],
    items:[{number:1,title:'fix: y',url:'u1',additions:10,deletions:2,mergedAt:new Date(now).toISOString(),time:'MON 1:00 PM'}]};
  const plain=rowsText(receiptRows(base)),withReviews=rowsText(receiptRows({...base,reviewed:[{...got.items[0],time:'THU 7:12 AM'}]}));
  assert.match(withReviews,/\*\* REVIEWS GIVEN \*\*\nAPPROVED PR#5 +@ALICE\n2 REVIEWS  MERGED +THU 7:12 AM/);
  assert.match(withReviews,/# ITEMS SOLD 1\n *# REVIEWS GIVEN 1/);
  const totals=t=>t.split('\n').filter(l=>/SUBTOTAL|TOTAL|YOU SAVED|ITEMS SOLD/.test(l));
  assert.deepEqual(totals(withReviews),totals(plain),'reviews leave every total unchanged');
  assert.doesNotMatch(plain,/REVIEWS GIVEN/,'no reviews, no section');
  assert.match(rowsText(receiptRows({...base,items:[],reviewed:[{...got.items[0],time:'THU'}]})),/NO SALE[\s\S]*REVIEWS GIVEN[\s\S]*SUBTOTAL +0/);
});

test('a PR a maintainer landed by closing it joins the receipt from its recorded credit', async () => {
  const {creditedItems}=await import('../lib/merged.js');
  const pr={repo:'apache/spark',number:59028,title:'[SPARK-43253][SQL] Report unresolved MapObjects as an internal error',url:'https://github.com/apache/spark/pull/59028',state:'CLOSED',mergedAt:null,closedAt:'2026-10-12T08:50:11Z',baseRefName:'master',headRefOid:'f585364',author:{login:'monalisa'},additions:16,deletions:7,changedFiles:1,
    files:[{path:'sql/x.scala',additions:16,deletions:7}],recentCommits:{total:1},reviews:[{state:'APPROVED',author:{login:'uros-b'}}],
    acceptance:{kind:'maintainer-comment',commitUrl:'https://github.com/apache/spark/commit/13f7d1ecd08ca9750f4fd9e1307c616d48de1027'}};
  const win={login:'monalisa',repos:['apache/spark'],since:'2026-10-12T00:00:00Z',until:null};
  const [item]=creditedItems([pr,{...pr,number:1,url:'u1',acceptance:null},{...pr,number:2,url:'u2',author:{login:'someone'}}],win);
  assert.equal(creditedItems([pr],win).length,1,'only credited PRs by the receipt owner count');
  assert.equal(item.mergedAt,pr.closedAt);
  assert.equal(item.mergeSha,'13f7d1ecd08ca9750f4fd9e1307c616d48de1027');
  assert.equal(item.approvals,1);assert.equal(item.commits,1);assert.equal(item.credited,true);
  assert.equal(creditedItems([pr],{...win,since:'2026-10-13T00:00:00Z'}).length,0,'outside the window it stays out');
});
