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
import {commitMessageProblems} from '../public/commit-message.js';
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
 const report=v=>'```kokoro-issues\n'+JSON.stringify({error:null,summary:'s',issues:[{url:'https://github.com/o/r/issues/7',title:'t',status:'blocked',reason:'Needs a human-written commit message.',...v}]})+'\n```';
 assert.deepEqual(parseShortlist(report({handover:{kind:'commit-message',path:'/w/o/r/issue-7'}}),'o/r').issues[0].handover,{kind:'commit-message',path:'/w/o/r/issue-7'});
 assert.equal(parseShortlist(report({handover:{kind:'commit-message',path:'issue-7'}}),'o/r').issues[0].handover,undefined,'a relative path is not a worktree');
 assert.equal(parseShortlist(report({handover:{kind:'pr-body',path:'/w'}}),'o/r').issues[0].handover,undefined,'only the commit-message handover exists');
});

const helpers=/const handoversOf=[^\n]*\nconst commitRunFor=[^\n]*\nconst commitHandover=[^\n]*\n/.exec(app)[0];
const own=state=>new Function('state',helpers+';return commitHandover;')(state);
const u=n=>`https://github.com/o/r/issues/${n}`;

test('each issue of a launch waits for its own commit message',()=>{
 const run={id:'a',status:'completed',issueUrls:[u(1),u(2),u(3)],handovers:[{kind:'commit-message',issueUrl:u(1),path:'/w/issue-1'},{kind:'commit-message',issueUrl:u(2),path:'/w/issue-2'}]};
 const waits=runs=>[1,2,3].filter(n=>own({runs:[run,...runs]})(run,u(n)));
 assert.deepEqual(waits([]),[1,2],'an issue with no waiting worktree gets no button');
 assert.deepEqual(waits([{resumeRunId:'a',userCommitMessage:'m',commitIssueUrl:u(1),status:'running'}]),[2],'committing one issue leaves the other waiting');
 assert.deepEqual(waits([{resumeRunId:'a',userCommitMessage:'m',commitIssueUrl:u(1),status:'completed',savedWork:{path:'/w/issue-1'}}]),[2]);
 assert.deepEqual(waits([{resumeRunId:'a',userCommitMessage:'m',commitIssueUrl:u(2),status:'failed'}]),[1,2],'a failed commit asks again');
 assert.deepEqual([1,2].filter(n=>own({runs:[run]})({...run,savedWork:{path:'/w/issue-2'}},u(n))),[1],'saved work hides only its own issue');
 assert.deepEqual([1,2].filter(n=>own({runs:[run]})({...run,abandonedAt:'x'},u(n))),[]);
});

test('a run from before per-issue handovers still offers its one handover',()=>{
 const run={id:'a',status:'completed',issueUrls:[u(1),u(2)],handover:{kind:'commit-message',issueUrl:u(1)}};
 assert.ok(own({runs:[run]})(run,u(1)));
 assert.ok(!own({runs:[run]})(run,u(2)));
 assert.ok(!own({runs:[run,{resumeRunId:'a',userCommitMessage:'m',status:'completed'}]})(run,u(1)),'an older resume that named no issue took the one handover');
 assert.ok(!own({runs:[run]})({...run,savedWork:{commit:'abc'}},u(1)),'once committed, the run is saved work');
});

test('the dashboard lists every issue with its own state and button',()=>{
 const list=/function commitResults[\s\S]*?\n}\n/.exec(app)[0];
 assert.match(list,/data-do="issueCommit" data-id="\$\{esc\(run\.id\)\}" data-issue="\$\{esc\(u\)\}"[^`]*Write commit message for \$\{esc\(num\(u\)\)\}/);
 assert.match(list,/issues need`:`\$\{esc\(num\(waiting\[0\]\)\)\} needs`\} your commit message/);
 assert.match(list,/Kokoro is committing \$\{busyIssue\}\. Wait for it to finish\./,'other buttons say why they are off while one commit runs');
 assert.match(app,/if\(handoversOf\(run\)\.length&&run\.status==='completed'&&!run\.abandonedAt&&!\(run\.issueUrls\?\.length===1&&prs\.length\)\)return commitResults\(run,p\);\n if\(prs\.length\)/,'one published issue does not hide the others');
 assert.doesNotMatch(app,/data-do="issueCommit" data-id="\$\{esc\(r\.id\)\}"/,'no single button for the whole launch');
 assert.match(app,/'issue-commit-form':form=>submitForm\(form,async\(\)=>\{[^\n]*commitMessageProblems\(commitMessage\);if\(problems\.length\)throw new Error/);
 assert.match(app,/resumeConversation:form\.dataset\.resume==='true',commitMessage,commitIssueUrl:form\.dataset\.issue\|\|undefined,publish:d\.has\('publish'\)/);
 const dialog=/ issueCommit:t=>\{[\s\S]*? \},\n/.exec(app)[0];
 assert.match(dialog,/h=waits\.find\(x=>x\.issueUrl===t\.dataset\.issue\)/,'the dialog opens for the clicked issue');
 assert.match(dialog,/data-issue="\$\{esc\(h\.issueUrl\|\|''\)\}"/);
 assert.match(dialog,/What Kokoro changed/);
 assert.match(dialog,/\['Launch report',issue\.reason\]/);
 assert.doesNotMatch(dialog,/tidyDraft|suggest/i,'no AI rewrite or suggestion of the commit message is offered');
 assert.doesNotMatch(list+dialog,/\u2014/);
});

test('the server rechecks the message and hands it to git exactly as written',()=>{
 assert.match(server,/const problems=commitMessageProblems\(commitMessage\);if\(problems\.length\)throw new Error\(problems\.join\(' '\)\);/);
 assert.match(server,/publish:commitMessage\?data\.publish===true:true/,'committing alone never publishes');
 assert.match(server,/issueUrls:handover\?\[handover\.issueUrl\]:previous\.issueUrls/,'a commit run works on its one issue');
 assert.match(server,/if\(busy\)throw busyError\(`Kokoro is committing/,'one commit at a time per launch');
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
 const temp=await mkdtemp(join(tmpdir(),'kokoro-handover-')),home=join(temp,'wt','kubernetes','kubernetes'),k=n=>`https://github.com/kubernetes/kubernetes/issues/${n}`;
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
  {id:'took',kind:'command',issueTask:'implement',status:'completed',scope:['kubernetes/kubernetes'],issueUrls:[k(2)],resumeRunId:'multi',userCommitMessage:'Fix two',commitIssueUrl:k(2),startedAt:'2026-01-02T00:00:00Z',output:''}];
 await mkdir(join(temp,'data'),{recursive:true});
 await writeFile(join(temp,'data','state.json'),JSON.stringify({settings:{worktreeRoot:join(temp,'wt')},runs}));
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,['server.js'],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,PORT:String(port),KOKORO_SETUP:'off',KOKORO_DATA_DIR:join(temp,'data')},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
 const base=`http://127.0.0.1:${port}`,post=(path,body)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(async r=>({status:r.status,data:await r.json()}));
 try{
  for(let i=0;i<150&&!output.includes('Kokoro is ready');i++)await new Promise(r=>setTimeout(r,20));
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
 }finally{child.kill();await rm(temp,{recursive:true,force:true});}
});
