// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir,mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import net from 'node:net';
import {commitMessageProblems,commitMessageChecks} from '../public/commit-message.js';
import {policyLabels} from '../lib/policy.js';
import {parseShortlist} from '../lib/issue-shortlist.js';

const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
const exec=promisify(execFile);

test('a commit message the user wrote is checked against the project rules and never changed',()=>{
 const good='topologymanager: skip merges that cannot win\n\nThe merge tried every hint combination when none was preferred.\nIt now stops on an empty or repeated prefix.\n\nSigned-off-by: Dev Person <dev@example.com>';
 assert.deepEqual(commitMessageProblems(good),[],'an email in the sign-off is not an @mention');
 assert.deepEqual(commitMessageProblems('Skip merges that cannot win'),[],'a one-line message is fine');
 assert.deepEqual(commitMessageProblems('  \n'),['Write the commit message first.']);
 const said=m=>commitMessageProblems(m).join(' ');
 assert.match(said('x'.repeat(73)),/72 characters or fewer\. It has 73/);
 assert.match(said('Skip merges.'),/without a period/);
 assert.match(said('Skip merges\nbody right away'),/one blank line/);
 assert.match(said(`Skip merges\n\n${'y'.repeat(73)}`),/Wrap the body at 72 characters\. One line is longer/);
 assert.match(said('Skip merges\n\nFixes #137700'),/GitHub keywords/);
 assert.match(said('Skip merges\n\nCloses kubernetes/kubernetes#1'),/GitHub keywords/);
 assert.match(said('Skip merges\n\nThanks @someone'),/@mentions/);
 assert.match(said('Skip merges\n\nCo-authored-by: Bot <b@x>'),/co-author/);
 assert.match(said('Skip merges\n\nAssisted-by: model'),/assisted-by/);
});

test('only an adapter that forbids AI-written commit messages turns the handover on',async()=>{
 const label=policyLabels('Use AI tools if you disclose them. AI generated commit messages are not allowed.').find(l=>l.id==='ai-own-commit');
 assert.equal(label?.label,'Commit message by you');
 assert.equal(label.evidence,'AI generated commit messages are not allowed.');
 assert.ok(!policyLabels('Commit messages must explain why.').some(l=>l.id==='ai-own-commit'));
 const root=new URL('../library/projects/',import.meta.url),on=[];
 for(const d of await readdir(root)){const f=new URL(`${d}/SKILL.md`,root);if(existsSync(f)&&policyLabels(await readFile(f,'utf8')).some(l=>l.id==='ai-own-commit'))on.push(d);}
 assert.deepEqual(on,['kubernetes']);
});

test('a launch report names the worktree that waits for the commit message',()=>{
 const report=v=>'```warpspeed-issues\n'+JSON.stringify({error:null,summary:'s',issues:[{url:'https://github.com/o/r/issues/7',title:'t',status:'blocked',reason:'Needs a human-written commit message.',...v}]})+'\n```';
 assert.deepEqual(parseShortlist(report({handover:{kind:'commit-message',path:'/w/o/r/issue-7'}}),'o/r').issues[0].handover,{kind:'commit-message',path:'/w/o/r/issue-7'});
 assert.equal(parseShortlist(report({handover:{kind:'commit-message',path:'issue-7'}}),'o/r').issues[0].handover,undefined,'a relative path is not a worktree');
 assert.equal(parseShortlist(report({handover:{kind:'pr-body',path:'/w'}}),'o/r').issues[0].handover,undefined,'only the commit-message handover exists');
});

const helpers=/const handoversOf=[^\n]*\n\/\/[^\n]*\nconst commitTries=[^\n]*\nconst uncommitted=[^\n]*\nconst commitRunFor=[^\n]*\nconst lastTry=[^\n]*\nconst commitHandover=[^\n]*\n/.exec(app)[0];
const own=state=>new Function('state',helpers+';return commitHandover;')(state);
const tried=state=>new Function('state',helpers+';return lastTry;')(state);
const u=n=>`https://github.com/o/r/issues/${n}`;

test('each issue of a launch waits for its own commit message',()=>{
 const run={id:'a',status:'completed',issueUrls:[u(1),u(2),u(3)],handovers:[{kind:'commit-message',issueUrl:u(1),path:'/w/issue-1'},{kind:'commit-message',issueUrl:u(2),path:'/w/issue-2'}]};
 const waits=runs=>[1,2,3].filter(n=>own({runs:[run,...runs]})(run,u(n)));
 assert.deepEqual(waits([]),[1,2],'an issue with no waiting worktree gets no button');
 assert.deepEqual(waits([{resumeRunId:'a',userCommitMessage:'m',commitIssueUrl:u(1),status:'running'}]),[2],'committing one issue leaves the other waiting');
 assert.deepEqual(waits([{resumeRunId:'a',userCommitMessage:'m',commitIssueUrl:u(1),status:'completed',savedWork:{path:'/w/issue-1'}}]),[2]);
 assert.deepEqual(waits([{resumeRunId:'a',userCommitMessage:'m',commitIssueUrl:u(2),status:'failed'}]),[1,2],'a failed commit asks again');
 const stopped={resumeRunId:'a',userCommitMessage:'Keep me\n\nBody.',commitIssueUrl:u(2),status:'completed',startedAt:'2026-01-02',issueShortlist:{issues:[{url:u(2),status:'blocked',reason:'Overlapping open PR #9 does the same.'}]}};
 assert.deepEqual(waits([stopped]),[1,2],'a commit turn the agent stopped without committing asks again');
 const last=tried({runs:[run,stopped]})(run,u(2));
 assert.equal(last.why,'Overlapping open PR #9 does the same.','the agent\'s reason is shown, not a generic line');
 assert.equal(last.run.userCommitMessage,'Keep me\n\nBody.','the message the user wrote is kept for the retry');
 assert.equal(tried({runs:[run,{...stopped,openedPRs:[5]}]})(run,u(2)),null,'a turn that opened a PR committed');
 assert.deepEqual([1,2].filter(n=>own({runs:[run]})({...run,savedWork:{path:'/w/issue-2'}},u(n))),[1],'saved work hides only its own issue');
 assert.deepEqual([1,2].filter(n=>own({runs:[run]})({...run,abandonedAt:'x'},u(n))),[]);
});

test('a run from before per-issue handovers still offers its one handover',()=>{
 const run={id:'a',status:'completed',issueUrls:[u(1),u(2)],handover:{kind:'commit-message',issueUrl:u(1)}};
 assert.ok(own({runs:[run]})(run,u(1)));
 assert.ok(!own({runs:[run]})(run,u(2)));
 assert.ok(!own({runs:[run,{resumeRunId:'a',userCommitMessage:'m',status:'completed',savedWork:{commit:'abc'}}]})(run,u(1)),'an older resume that named no issue took the one handover');
 assert.ok(!own({runs:[run]})({...run,savedWork:{commit:'abc'}},u(1)),'once committed, the run is saved work');
});

test('the dashboard lists every issue with its own state, and its action in the action bar',()=>{
 const list=/function issueLine[\s\S]*?\n}\n/.exec(app)[0],board=/function launchBoard[\s\S]*?\n}\n/.exec(app)[0],dock=/function launchDock[\s\S]*?\n}\n/.exec(app)[0];
 assert.match(list,/act:\{kind:'commit',retry:Boolean\(last\),off\}/);
 assert.match(dock,/data-do="issueCommit" data-id="\$\{esc\(c\.run\.id\)\}" data-issue="\$\{esc\(c\.url\)\}" aria-label="\$\{c\.s\.act\.retry\?'Review your commit message again':'Write commit message'\} for #\$\{esc\(cn\)\}"/);
 assert.match(list,/Not committed: \$\{last\.why\} Your message is kept\./,'a stopped commit says why and keeps the message');
 const sheet=app.slice(app.indexOf(' issueCommit:t=>{'),app.indexOf(' diffAll:t=>'));
 assert.match(sheet,/<details class="commit-more"><summary>/,'the long context starts folded');
 assert.ok(sheet.indexOf('<details class="commit-more">')<sheet.indexOf('<h3>What Warp Speed changed</h3>')&&sheet.indexOf('<h3>Diff</h3>')<sheet.indexOf('</details>\n   </div>'),'changes, checks and the diff sit inside the fold');
 assert.match(sheet,/querySelectorAll\('\.gate-list li'\)/,'the copy still reads the folded checks');
 assert.match(app,/placeholder="Subject line&#10;&#10;What changed and why\.">\$\{last\?esc\(last\.run\.userCommitMessage\):''\}<\/textarea>/,'the retry starts from the message the user wrote');
 assert.match(list,/Warp Speed is committing \$\{busy\.commitIssueUrl\?'#'\+busy\.commitIssueUrl\.split\('\/'\)\.pop\(\):'another issue'\}\. Wait for it to finish\./,'other buttons say why they are off while one commit runs');
 assert.ok(list.indexOf('if(pr)return')<list.indexOf('if(commitHandover(run,u))'),'a published issue shows its PR while the others still wait');
 assert.doesNotMatch(board,/class="button|row-menu|data-command-stop/,'rows carry no action buttons');
 assert.match(board,/const toggle=s\.running\?'':/,'a running row has nothing to click');
 assert.match(app,/\$\{launchDock\(work,p\)\|\|issueDock\(p\)\}/,'ticked rows raise the action bar');
 assert.match(board,/<span class="li-title" title="\$\{esc\(title\)\}">/,'a clamped title keeps the full text on hover');
 assert.doesNotMatch(board,/Not recorded/,'an empty value stays quiet');
 assert.doesNotMatch(app,/data-do="issueCommit" data-id="\$\{esc\(r\.id\)\}"/,'no single button for the whole launch');
 assert.match(app,/'issue-commit-form':form=>submitForm\(form,async\(\)=>\{[^\n]*commitMessageProblems\(commitMessage\);if\(problems\.length\)throw new Error/);
 assert.match(app,/resumeConversation:form\.dataset\.resume==='true',commitMessage,commitIssueUrl:form\.dataset\.issue\|\|undefined,publish:d\.has\('publish'\)/);
 const dialog=/ issueCommit:t=>\{[\s\S]*? \},\n/.exec(app)[0];
 assert.match(dialog,/h=waits\.find\(x=>x\.issueUrl===t\.dataset\.issue\)/,'the dialog opens for the clicked issue');
 assert.match(dialog,/data-issue="\$\{esc\(url\)\}"/);
 assert.match(dialog,/What Warp Speed changed/);
 assert.match(dialog,/\['Launch report',issue\.reason\]/);
 assert.match(dialog,/api\('\/api\/handover\/diff',\{run:run\.id,issue:url\}\)/,'the dialog shows the diff of that issue');
 assert.match(dialog,/aside class="commit-composer"/);
 assert.doesNotMatch(dialog,/tidyDraft|suggest/i,'no AI rewrite or suggestion of the commit message is offered');
 assert.doesNotMatch(list+board+dialog,/\u2014/);
});

test('the rule list turns green one rule at a time as the user writes',()=>{
 const state=m=>Object.fromEntries(commitMessageChecks(m).map(c=>[c.id,c.state]));
 assert.deepEqual(Object.values(state('')),['todo','todo','todo','todo','todo'],'nothing is red before the user writes');
 assert.deepEqual(state('Skip merges\n\nWhy.'),{subject:'ok',period:'ok',blank:'ok',wrap:'ok',clean:'ok'});
 assert.equal(state('Skip merges.').period,'bad');
 assert.equal(state('x'.repeat(73)).subject,'bad');
 assert.equal(state('Skip merges\nbody').blank,'bad');
 assert.equal(state(`Skip merges\n\n${'y'.repeat(73)}`).wrap,'bad');
 assert.equal(state('Skip merges\n\nFixes #1').clean,'bad');
 assert.equal(state('Skip merges\n\nFixes #1').subject,'ok','one broken rule leaves the others green');
});

test('the diff reads by file, numbered from its hunks, with tests and generated files folded',()=>{
 const src=/const DIFF_GENERATED=[^\n]*\nconst DIFF_TEST=[^\n]*\nfunction diffFiles[\s\S]*?\n}\n/.exec(app)[0];
 const files=new Function(src+';return diffFiles;')()([
  'diff --git a/pkg/a.go b/pkg/a.go','index 1..2 100644','--- a/pkg/a.go','+++ b/pkg/a.go','@@ -10,3 +10,3 @@ func A() {',' keep','-old','+new',' end',
  'diff --git a/pkg/a_test.go b/pkg/a_test.go','new file mode 100644','--- /dev/null','+++ b/pkg/a_test.go','@@ -0,0 +1,2 @@','+one','+two',
  'diff --git a/pkg/zz_generated.deepcopy.go b/pkg/zz_generated.deepcopy.go','--- a/pkg/zz_generated.deepcopy.go','+++ b/pkg/zz_generated.deepcopy.go','@@ -1 +1 @@','-x','+y',
  'diff --git a/pkg/mocks.go b/pkg/mocks.go','--- a/pkg/mocks.go','+++ b/pkg/mocks.go','@@ -5 +5 @@','-m','+n',''].join('\n'));
 assert.deepEqual(files.map(f=>[f.name,f.add,f.del,f.status,f.kind]),[['pkg/a.go',1,1,'',''],['pkg/a_test.go',2,0,'New','Test'],['pkg/zz_generated.deepcopy.go',1,1,'','Generated'],['pkg/mocks.go',1,1,'','Generated']]);
 assert.deepEqual(files[0].rows.map(r=>[r.k,r.o??null,r.n??null]),[['hunk',null,null],['ctx',10,10],['del',11,null],['add',null,11],['ctx',12,12]]);
 assert.match(app,/<details class="diff-file" \$\{f\.kind\?'':'open'\}>/,'only the change itself starts open');
});

test('one copy holds every fact the dialog shows, in order, with the diff verbatim and no wording',()=>{
 const src=/const DIFF_GENERATED=[^\n]*\nconst DIFF_TEST=[^\n]*\nfunction diffFiles[\s\S]*?\n}\n/.exec(app)[0]+/function commitBundle[\s\S]*?\n}\n/.exec(app)[0];
 const bundle=new Function(src+';return commitBundle;')();
 const diff='diff --git a/m.go b/m.go\n--- a/m.go\n+++ b/m.go\n@@ -1,2 +1,1 @@\n-x := "```"\n keep\ndiff --git a/m_test.go b/m_test.go\nnew file mode 100644\n--- /dev/null\n+++ b/m_test.go\n@@ -0,0 +1 @@\n+t\n';
 const base={number:'7',title:'Bound the metric',url:u(7),summary:'Labels are unbounded.',branch:'fix-7',path:'/w/issue-7',told:[['Launch report','Tests pass.'],['Research brief','Drop two labels.']],checklist:['Add a test'],prior:[{number:5,state:'closed',fixed:'Same idea'}],gates:['✓ Not claimed'],notes:['Ran go test ./pkg/... ok'],shared:true,policy:'Kubernetes does not allow AI-written commit messages.',rules:commitMessageChecks('').map(c=>c.label)};
 const text=bundle({...base,diff:{diff,truncated:false}});
 assert.deepEqual(text.split('\n').filter(l=>/^## /.test(l)),['## Issue','## Branch and worktree','## What Warp Speed changed','## Checks and tests','## Changed files','## Diff','## Commit rules']);
 assert.ok(text.includes(`#7 Bound the metric\n${u(7)}\n\nLabels are unbounded.`));
 assert.ok(text.includes('Branch: fix-7\nWorktree: /w/issue-7'));
 assert.ok(text.includes('Launch report:\nTests pass.\n\nResearch brief:\nDrop two labels.\n\nChecklist:\n1. Add a test\n\nEarlier PRs:\n- #5 closed: Same idea'));
 assert.ok(text.includes('Checks:\n- ✓ Not claimed\n\nWhat the agent recorded while it built and tested (these notes cover every issue in this launch):\n\nRan go test ./pkg/... ok'));
 assert.ok(text.includes('- m.go +0 -1\n- m_test.go +1 -0 [New] [Test]'));
 assert.ok(text.includes(`\`\`\`\`diff\n${diff}\`\`\`\``),'the diff is verbatim, fenced longer than any backticks inside it');
 assert.ok(text.endsWith('- No "Fixes #123", @mentions or co-author lines\n'));
 assert.doesNotMatch(text,/<[a-z]|&amp;|&lt;/,'plain text, no HTML');
 assert.doesNotMatch(text,/write (a|the|your) commit message|suggest|draft|\u2014/i,'facts and rules only');
 const cut=bundle({...base,gates:[],notes:[],told:[],checklist:[],prior:[],diff:{diff,truncated:true}});
 assert.match(cut,/## Diff\nThe diff is longer than 400 KB/);
 assert.doesNotMatch(cut,/## What Warp Speed changed|## Checks and tests|^0$/m,'empty parts stay out');
 assert.match(bundle({...base,diff:null,diffError:'gone'}),/## Changed files\nThe diff could not be read: gone\n\n## Commit rules/);
 const dialog=/ issueCommit:t=>\{[\s\S]*? \},\n/.exec(app)[0];
 assert.match(dialog,/data-copy-facts[^>]*>\$\{icon\('copy'\)\}<span>Copy everything for the commit message<\/span>/);
 assert.match(dialog,/if\(!loaded\)\{label\.textContent='Reading the diff…';await load\.catch/,'a click before the diff arrives waits for it');
});

test('the issue summary keeps its first two sentences and drops links, commands and markup',async()=>{
 const src=/async function issueSummary[\s\S]*?\n}\n/.exec(server)[0];
 const body='The `apiserver_request_terminations_total` metric has _unbounded_ labels:\n\nhttps://github.com/k/k/blob/x/metrics.go#L195-L202\n\nThe **RequestInfo** in metrics.go is not validated. Third sentence.\n\n/sig api-machinery\n';
 const summary=new Function('gh','issueSummaries',src+';return issueSummary;')(async()=>body,new Map());
 assert.equal(await summary('k/k',u(1)),'The apiserver_request_terminations_total metric has unbounded labels: The RequestInfo in metrics.go is not validated.');
});

test('the server rechecks the message and hands it to git exactly as written',()=>{
 assert.match(server,/const problems=commitMessageProblems\(commitMessage\);if\(problems\.length\)throw new Error\(problems\.join\(' '\)\);/);
 assert.match(server,/publish:commitMessage\?data\.publish===true:Boolean\(previous\.permissions\?\.publish\)/,'committing alone never publishes; Resume keeps its original publication permission');
 assert.match(server,/issueUrls:handover\?\[handover\.issueUrl\]:previous\.issueUrls/,'a commit run works on its one issue');
 assert.match(server,/if\(busy\)throw busyError\(`Warp Speed is committing/,'one commit at a time per launch');
 assert.match(server,/resumeLaunchPrompt\(resumed,run\.issueUrls\)/);
 const brief=new Function(/function commitMessageBrief[\s\S]*?\n}\n/.exec(server)[0]+';return commitMessageBrief;')();
 const message='Skip merges\n\nWhy it matters.';
 const stop=brief({userCommitMessage:message,commitPath:'/w/issue-7',commitIssueUrl:u(7)},false),go=brief({userCommitMessage:message},true);
 assert.match(stop,new RegExp(`for ${u(7)} in /w/issue-7\\. This turn is for that issue only\\. Do not touch the worktrees, branches or changes of the launch's other issues`));
 assert.doesNotMatch(go,/other issues/);
 assert.ok(stop.endsWith(`<<<\n${message}\n>>>`),'the message reaches the agent byte for byte');
 assert.match(stop,/git commit --cleanup=verbatim -F <file>/);
 assert.match(stop,/Do not rewrite, reflow, extend, translate or summarize the message/);
 assert.match(stop,/Do not push or open a PR/);
 assert.match(go,/push the branch and open the PR/);
 assert.doesNotMatch(stop+go,/\u2014/);
});

test('a real server finds one handover per waiting worktree and refuses a commit for the wrong issue',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'warpspeed-handover-')),home=join(temp,'wt','kubernetes','kubernetes'),k=n=>`https://github.com/kubernetes/kubernetes/issues/${n}`;
 const git=(dir,...a)=>exec('git',['-C',dir,'-c','user.name=T','-c','user.email=t@example.com','-c','commit.gpgsign=false',...a]);
 const repo=async(n,dirty)=>{const d=join(home,`issue-${n}`);await mkdir(d,{recursive:true});await git(d,'init','-q','-b',`fix-${n}`);await writeFile(join(d,'a.go'),'one\ntwo\n');await git(d,'add','.');await git(d,'commit','-qm','base');
  if(dirty){await writeFile(join(d,'a.go'),'one\nthree\nfour\n');await writeFile(join(d,'b_test.go'),'new\n');}};
 await repo(1,true);await repo(2,true);await repo(3,false);await repo(5,false);
 const asked='Publication requires a human-written commit message; tests pass locally.';
 const issue=(n,status,reason,extra)=>({url:k(n),number:n,title:`Issue ${n}`,status,reason,...extra});
 const runs=[
  {id:'multi',kind:'command',issueTask:'implement',status:'completed',scope:['kubernetes/kubernetes'],issueUrls:[k(1),k(2),k(3),k(4)],startedAt:'2026-01-01T00:00:00Z',output:'',
   handover:{kind:'commit-message',issueUrl:k(1),path:join(home,'issue-1')},
   issueShortlist:{issues:[issue(1,'blocked',asked),issue(2,'blocked','x',{handover:{kind:'commit-message',path:join(home,'issue-2')}}),issue(3,'blocked',asked),issue(4,'blocked','No reproducer yet.')]}},
  {id:'old',kind:'command',issueTask:'implement',status:'completed',scope:['kubernetes/kubernetes'],issueUrls:[k(5)],startedAt:'2026-01-01T00:00:00Z',output:'',
   handover:{kind:'commit-message',issueUrl:k(5),path:join(home,'issue-5')},issueShortlist:{issues:[issue(5,'blocked',asked)]}},
  {id:'took',kind:'command',issueTask:'implement',status:'completed',scope:['kubernetes/kubernetes'],issueUrls:[k(2)],resumeRunId:'multi',userCommitMessage:'Fix two',commitIssueUrl:k(2),startedAt:'2026-01-02T00:00:00Z',openedPRs:[7],output:''}];
 await mkdir(join(temp,'data'),{recursive:true});
 await writeFile(join(temp,'data','state.json'),JSON.stringify({assignments:{},settings:{worktreeRoot:join(temp,'wt')},runs}));
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,['server.js'],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,PORT:String(port),WARPSPEED_SETUP:'off',WARPSPEED_DATA_DIR:join(temp,'data')},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
 const base=`http://127.0.0.1:${port}`,post=(path,body)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(async r=>({status:r.status,data:await r.json()}));
 try{
  for(let i=0;i<150&&!output.includes('Warp Speed is ready');i++)await new Promise(r=>setTimeout(r,20));
  await post('/api/projects/discover',{});
  const state=await fetch(base+'/api/state').then(r=>r.json()),target=state.projects.find(p=>p.repo==='kubernetes/kubernetes'&&!p.branchOf)?.id,find=id=>state.runs.find(r=>r.id===id);
  assert.ok(target,output);
  const multi=find('multi');
  assert.deepEqual(multi.handovers.map(h=>h.issueUrl),[k(1),k(2)],'a clean worktree and a blocker of another kind get no handover');
  assert.equal(multi.handover,undefined,'the single handover becomes the list');
  assert.deepEqual(multi.handovers[0].stat,[{file:'a.go',add:2,del:1},{file:'b_test.go',new:true}]);
  assert.equal(multi.handovers[1].branch,'fix-2');
  assert.deepEqual(find('old').handovers.map(h=>h.issueUrl),[k(5)],'an older handover stays once its worktree is committed');
  const before=state.runs.length,good='Fix the thing\n\nIt now works.';
  const ask=async(body,re)=>{const r=await post('/api/commands',{target,resumeRunId:'multi',...body});assert.ok(r.status>=400,JSON.stringify(r));assert.match(r.data.error,re);};
  await ask({commitMessage:'Bad subject.',commitIssueUrl:k(1)},/without a period/);
  await ask({commitMessage:good},/Choose which issue/);
  await ask({commitMessage:good,commitIssueUrl:k(4)},/not waiting for a commit message for #4/);
  await ask({commitMessage:good,commitIssueUrl:k(2)},/#2 already has its commit message/);
  assert.equal((await fetch(base+'/api/state').then(r=>r.json())).runs.length,before,'no refused message starts a run');
  const diff=await post('/api/handover/diff',{run:'multi',issue:k(1)});
  assert.equal(diff.status,200,JSON.stringify(diff));
  assert.match(diff.data.diff,/^diff --git a\/a\.go b\/a\.go[\s\S]*^-two$[\s\S]*^\+three$/m);
  assert.match(diff.data.diff,/^diff --git a\/b_test\.go b\/b_test\.go\nnew file mode[\s\S]*^\+new$/m,'an untracked file shows as added');
  assert.equal(diff.data.branch,'fix-1');assert.equal(diff.data.truncated,false);
  assert.equal((await post('/api/handover/diff',{run:'multi',issue:k(2)})).data.branch,'fix-2','each issue reads its own worktree');
  for(const body of [{run:'multi',issue:k(4)},{run:'took',issue:k(2)},{run:'nope',issue:k(1)},{run:'multi',issue:'/etc'}])assert.equal((await post('/api/handover/diff',body)).status,404,JSON.stringify(body));
 }finally{child.kill();await rm(temp,{recursive:true,force:true});}
});
