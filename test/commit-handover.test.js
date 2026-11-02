import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {commitMessageProblems} from '../public/commit-message.js';
import {policyLabels} from '../lib/policy.js';
import {parseShortlist} from '../lib/issue-shortlist.js';

const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const server=await readFile(new URL('../server.js',import.meta.url),'utf8');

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

test('the dashboard asks for the message and resumes the same launch with it',()=>{
 const own=new Function('state',/const commitHandover=[^\n]*\n/.exec(app)[0]+';return commitHandover;');
 const run={id:'a',handover:{kind:'commit-message'},status:'completed'};
 assert.ok(own({runs:[run]})(run));
 assert.ok(!own({runs:[run]})({...run,savedWork:{commit:'abc'}}),'once committed, the run is saved work');
 assert.ok(!own({runs:[run,{resumeRunId:'a',userCommitMessage:'m',status:'running'}]})(run),'a resume carrying the message took over');
 assert.ok(own({runs:[run,{resumeRunId:'a',userCommitMessage:'m',status:'failed'}]})(run),'a failed commit asks again');
 assert.match(app,/data-do="issueCommit"[^`]*Write commit message/);
 assert.match(app,/'issue-commit-form':form=>submitForm\(form,async\(\)=>\{[^\n]*commitMessageProblems\(commitMessage\);if\(problems\.length\)throw new Error/);
 assert.match(app,/resumeConversation:form\.dataset\.resume==='true',commitMessage,publish:d\.has\('publish'\)/);
 const dialog=/ issueCommit:t=>\{[\s\S]*? \},\n/.exec(app)[0];
 assert.doesNotMatch(dialog,/tidyDraft/,'no AI rewrite of the commit message is offered');
});

test('the server rechecks the message and hands it to git exactly as written',()=>{
 assert.match(server,/if\(commitMessage\)\{if\(previous\.handover\?\.kind!=='commit-message'\)throw new Error\('This launch is not waiting for a commit message\.'\);const problems=commitMessageProblems\(commitMessage\);/);
 assert.match(server,/publish:commitMessage\?data\.publish===true:true/,'committing alone never publishes');
 const brief=new Function(/function commitMessageBrief[\s\S]*?\n}\n/.exec(server)[0]+';return commitMessageBrief;')();
 const message='Skip merges\n\nWhy it matters.';
 const stop=brief({userCommitMessage:message,commitPath:'/w/issue-7'},false),go=brief({userCommitMessage:message},true);
 assert.ok(stop.endsWith(`<<<\n${message}\n>>>`),'the message reaches the agent byte for byte');
 assert.match(stop,/git commit --cleanup=verbatim -F <file>/);
 assert.match(stop,/Do not rewrite, reflow, extend, translate or summarize the message/);
 assert.match(stop,/Do not push or open a PR/);
 assert.match(stop,/ in \/w\/issue-7\./);
 assert.match(go,/push the branch and open the PR/);
 assert.doesNotMatch(stop+go,/\u2014/);
});
