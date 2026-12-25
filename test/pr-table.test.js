// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readPrView,writePrView,nextSort,sortItems,filterPRs,activeFilters,prCost,costCell,costText,DEFAULT_PRS_SORT} from '../public/pr-status.js';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const params=s=>new URLSearchParams(s);

test('filters and sort read from the URL and write back only what differs from the default',()=>{
 assert.deepEqual(readPrView(params('')),{state:'open',attention:'',q:'',sort:null});
 assert.deepEqual(readPrView(params('state=merged&show=stuck&q=hermes&sort=round&dir=asc')),{state:'merged',attention:'',q:'hermes',sort:{key:'round',dir:1}},'attention describes open PRs only');
 assert.deepEqual(readPrView(params('show=quiet&sort=round')),{state:'open',attention:'quiet',q:'',sort:{key:'round',dir:-1}},'a sort without a direction takes its natural one');
 assert.deepEqual(readPrView(params('state=bogus&show=nope&sort=evil&dir=sideways')),{state:'open',attention:'',q:'',sort:null},'an unknown value falls back to the default');
 const view={state:'open',attention:'stuck',q:'fix(state)',sort:{key:'round',dir:-1}};
 const url=writePrView(view,params(''));
 assert.equal(url.toString(),'show=stuck&q=fix%28state%29&sort=round&dir=desc');
 assert.deepEqual(readPrView(url),view,'what is written reads back the same');
 assert.equal(writePrView({state:'open',attention:'',q:'',sort:DEFAULT_PRS_SORT},params('')).toString(),'','the default view keeps the URL clean');
 assert.equal(writePrView({state:'merged',attention:'quiet'},params('')).toString(),'state=merged');
 assert.equal(writePrView({sort:{key:'updated',dir:-1}},params(''),{defaultSort:null}).toString(),'sort=updated&dir=desc','a view without a default sort writes any chosen one');
});

test('a header click starts a column in its natural direction and flips it on the next click',()=>{
 assert.deepEqual(nextSort(DEFAULT_PRS_SORT,'round'),{key:'round',dir:-1},'rounds start biggest first');
 assert.deepEqual(nextSort(DEFAULT_PRS_SORT,'pr'),{key:'pr',dir:1},'text starts A to Z');
 assert.deepEqual(nextSort({key:'round',dir:-1},'round'),{key:'round',dir:1});
 assert.deepEqual(nextSort({key:'round',dir:1},'round'),{key:'round',dir:-1},'without clearable it keeps flipping');
 assert.equal(nextSort({key:'round',dir:1},'round',{clearable:true}),null,'the Workspace list goes back to its own order');
 assert.deepEqual(nextSort({},'round',{clearable:true}),{key:'round',dir:-1});
});

test('sorting is stable and rows without a value stay last in either direction',()=>{
 const rows=[{id:'a',cost:5},{id:'b',cost:null},{id:'c',cost:12},{id:'d',cost:5},{id:'e'},{id:'f',cost:0}];
 const ids=s=>sortItems(rows,s,(r,k)=>r[k]).map(r=>r.id).join('');
 assert.equal(ids({key:'cost',dir:-1}),'cadfbe','biggest first; equal costs keep their order; unknown last');
 assert.equal(ids({key:'cost',dir:1}),'fadcbe','smallest first, and unknown still last, not first');
 assert.equal(ids(null),'abcdef','no sort keeps the incoming order');
 const titles=[{t:'PR 10'},{t:'pr 9'},{t:'PR 100'}];
 assert.deepEqual(sortItems(titles,{key:'t',dir:1},(r,k)=>r[k]).map(r=>r.t),['pr 9','PR 10','PR 100'],'text compares numbers as numbers and ignores case');
 assert.deepEqual(rows.map(r=>r.id).join(''),'abcdef','the input is not reordered in place');
});

test('one view applies state, then one attention filter, then the search',()=>{
 const pr=(number,state,extra={})=>({id:`p${number}`,number,state,title:`Fix ${number}`,repo:'acme/widget',...extra});
 const prs=[pr(1,'OPEN',{you:true}),pr(2,'OPEN',{quiet:true}),pr(3,'OPEN',{stuck:true,quiet:true}),pr(4,'MERGED',{merged:true}),pr(5,'CLOSED'),pr(6,'CLOSED',{merged:true})];
 const preds={landed:p=>Boolean(p.merged),needsYou:p=>Boolean(p.you),quiet:p=>Boolean(p.quiet),stuck:p=>Boolean(p.stuck),text:p=>`${p.title} ${p.number}`};
 const n=view=>filterPRs(prs,view,preds).map(p=>p.number);
 assert.deepEqual(n({state:'open'}),[1,2,3]);
 assert.deepEqual(n({state:'merged'}),[4,6],'a closed PR that landed counts as merged');
 assert.deepEqual(n({state:'unmerged'}),[5]);
 assert.deepEqual(n({state:'open',attention:'quiet'}),[2,3]);
 assert.deepEqual(n({state:'open',attention:'stuck'}),[3]);
 assert.deepEqual(n({state:'open',attention:'needs-you'}),[1]);
 assert.deepEqual(n({state:'merged',attention:'stuck'}),[4,6],'attention filters only open PRs');
 assert.deepEqual(n({state:'open',attention:'quiet',q:' FIX 3 '}),[3],'search trims and ignores case');
 assert.deepEqual(activeFilters({state:'open',attention:'stuck',q:'x'},{attentionLabel:()=> 'Stuck 5+ rounds',projectName:'NemoClaw'}).map(f=>`${f.key}:${f.label}`),['attention:Stuck 5+ rounds','project:NemoClaw','q:“x”']);
 assert.deepEqual(activeFilters({state:'merged',attention:'stuck'}).map(f=>f.key),['state'],'only filters in force are listed');
 assert.deepEqual(activeFilters({state:'open',attention:'',q:''}),[]);
});

test('a PR costs every run that names it, not only its latest run',()=>{
 const meter=(usd,limit=100)=>({usd,limit:{usd:limit}});
 const runs=[
  {id:'r5',prIds:['p'],status:'completed',agentStartedAt:'t',spendMeter:meter(0.66)},
  {id:'r4',prIds:['p','q'],status:'completed',agentStartedAt:'t',spendMeter:meter(10)},
  {id:'r3',prIds:['p'],status:'completed',agentStartedAt:'t',spendMeter:meter(81.32)},
  {id:'r2',prIds:['p'],status:'completed',agentStartedAt:'t',agent:'cursor',spend:{v:2,measured:false}},
  {id:'r1',prIds:['p'],status:'failed'},
  {id:'scope',scope:['acme/widget'],status:'running',agentStartedAt:'t',spendMeter:meter(40)}];
 const c=prCost(runs);
 assert.equal(c.usd,86.98,'0.66 + 10/2 shared + 81.32; the project-wide running run is not this PR\'s');
 assert.equal(c.priced,3);assert.equal(c.shared,1);
 assert.deepEqual(c.latest,{usd:0.66,limit:100,stopped:false,running:false,shared:false},'the newest priced run carries the budget');
 assert.deepEqual(c.unpriced,[{why:'Cursor runs do not report token use',n:1}],'a run that never reached its agent cost nothing and is not missing');
 const cell=costCell(c);
 assert.equal(cell.text,'$86.98+','a plus says some runs could not be priced');
 assert.equal(cell.sub,'last run $0.66 of $100.00');
 assert.equal(cell.tone,'emerald');assert.equal(cell.sort,86.98);
 assert.match(cell.title,/^\$86\.98 over 3 priced agent runs, 1 shared with other PRs and split evenly\. Last run: \$0\.66 of its \$100\.00 limit\. Not included, 1 run: Cursor runs do not report token use\.$/);
});

test('every PR gets a cost cell: the amount with its budget, or a dash that says why',()=>{
 const none=costCell(prCost([]));
 assert.deepEqual([none.text,none.sub,none.sort,none.tone],['—','',null,'muted']);
 assert.equal(none.title,'No cost recorded: no Milo agent has run on this PR.');
 const unpriced=costCell(prCost([{prIds:['p'],status:'running',agentStartedAt:'t'},{prIds:['p'],status:'completed',agentStartedAt:'t',spend:{v:2,measured:true,tokens:{input:1,cached:0,output:1}}}]));
 assert.equal(unpriced.text,'—');
 assert.equal(unpriced.title,'No cost recorded. 1 run: running, spend arrives when its first turn ends; 1 run: measured, not priced yet.');
 const stopped=costCell(prCost([{prIds:['p'],status:'completed',agentStartedAt:'t',spendMeter:{usd:110,limit:{usd:100}},goal:{end:{kind:'spend'}}}]));
 assert.deepEqual([stopped.text,stopped.sub,stopped.tone],['$110.00','last run $110.00 of $100.00 · stopped','ruby']);
 assert.equal(costCell(prCost([{prIds:['p'],spendMeter:{usd:70,limit:{usd:100}}}])).tone,'topaz','nearing the limit');
 const nolimit=costCell(prCost([{prIds:['p'],status:'running',spendMeter:{usd:2.5}}]));
 assert.deepEqual([nolimit.text,nolimit.sub,nolimit.tone],['$2.50','','sapphire']);
 assert.match(nolimit.title,/Last run \(running\): \$2\.50, no limit set\./);
 assert.equal(costText(1234.5),'$1,235');assert.equal(costText(0),'$0.00');assert.equal(costText(null),'—');
});

test('the Pull requests page has one kind of filter control and both PR lists share one table',()=>{
 const page=app.slice(app.indexOf('\nfunction prsPage('),app.indexOf('\n}\n',app.indexOf('\nfunction prsPage('))+3);
 assert.doesNotMatch(page,/segmented\(|class="chip|projectSelect\(/,'no tabs, chips or a separate project dropdown');
 for(const id of ['prs-state','prs-attention','prs-project'])assert.match(page,new RegExp(`pick\\('${id}'`),`${id} uses the shared filter control`);
 assert.match(page,/data-do="clearPrFilter"/,'active filters clear from one line');
 assert.match(page,/prHead\(ui\.prsSort,'prsSort',PRS_COLS\)/);
 assert.match(app,/c:prTableCells\(pr,\{gid:at\.gid,order:at\.order,cols:WS_COLS,issues:issuesFor\(pr\)\}\)/,'the Workspace list uses the same cells');
 assert.match(app,/const PRS_COLS=\['pr','project','status','station','round','time','updated','test'\],WS_COLS=PRS_COLS\.map\(k=>k==='project'\?'issue':k\)/);
 assert.doesNotMatch(app,/toggleNeedsYou|toggleQuiet|toggleStuck|allPrSort|function prsRow|function prsLine/,'the old filters and list rows are gone');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/for \(const r of store\.state\.runs\) if \(r\.spend\?\.tokens && !r\.spendMeter && await refreshSpendMeter\(r\)\) n\+\+;/,'every measured run gets a priced meter, not only last week\'s');
});

test('Workspace matches issue titles by repository and wraps each title above its number',async()=>{
 const {linkedIssues}=await import('../public/pr-status.js');
 const {workspaceIssues,prIssueCell}=Function('linkedIssues','esc',app.slice(app.indexOf('function workspaceIssues('),app.indexOf('function prWorkspace('))+'return {workspaceIssues,prIssueCell}')(linkedIssues,String);
 const pr={repo:'o/r',number:41,url:'https://github.com/o/r/pull/41',body:'Fixes #8 and part of #9'};
 const issue=n=>({number:n,url:'https://github.com/o/r/issues/'+n,title:'Title '+n});
 const resolve=workspaceIssues([{...issue(8),prs:[pr]}],[{issueShortlist:{issues:[issue(9)]}}]);
 assert.equal(prIssueCell(resolve({...pr,body:'',url:'other'})),'');
 assert.equal(resolve({...pr,body:''})[0].number,8);
 const html=prIssueCell(resolve(pr));
 assert.match(html,/issues\/8".*pr-title">Title 8.*pr-meta">#8.*issues\/9".*Title 9.*#9/);
 assert.equal(resolve({...pr,repo:'other/repo'})[0].title,'');
 assert.deepEqual(readPrView(params('sort=issue')).sort,{key:'issue',dir:1});
});
