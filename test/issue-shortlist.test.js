import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {parseShortlist} from '../lib/issue-shortlist.js';
import {commandSpec,commandPrompt} from '../lib/commands.js';
const projects=[{id:'p',name:'Project',repo:'owner/repo'}];
const issue={url:'https://github.com/owner/repo/issues/1',title:'Fix bug',status:'blocked',reason:'Already claimed'};
const block=issues=>'```pulsar-issues\n'+JSON.stringify({summary:'No ready issues',issues})+'\n```';
test('shortlist preserves blockers and rejects PR or other repository links',()=>{
 assert.equal(parseShortlist(block([issue]),'owner/repo').issues[0].status,'blocked');
 for(const url of ['https://github.com/owner/repo/pull/1','https://github.com/other/repo/issues/1','javascript:alert(1)'])assert.throws(()=>parseShortlist(block([{...issue,url}]),'owner/repo'));
 assert.equal(parseShortlist('No report','owner/repo'),null);
});
test('discovery and assessment are read-only; implementation is restricted to selected issues',()=>{
 const discover=commandSpec({command:'status',target:'p',issueTask:'discover',publish:true},projects);
 assert.equal(discover.readOnly,true);assert.equal(discover.publish,false);assert.match(commandPrompt(discover,'/root'),/Do not implement anything/);
 const implement=commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url]},projects);
 assert.match(commandPrompt(implement,'/root'),/Only these selected issues/);assert.match(commandPrompt(implement,'/root'),/Local implementation only/);
 assert.throws(()=>commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[]},projects),/Select issues/);
 assert.throws(()=>commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:['https://github.com/other/repo/issues/1']},projects),/this project/);
});
test('runs that write PR text use the explain and humanizer skills; read-only runs do not',()=>{
 const implement=commandPrompt(commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url],publish:true},projects),'/root');
 assert.match(implement,/explain-product-impact skill at \/root\/library\/skills\/explain-product-impact\/SKILL\.md/);
 assert.match(implement,/humanizer skill at \/root\/library\/skills\/humanizer\/SKILL\.md/);
 assert.match(commandPrompt(commandSpec({command:'repair',target:'p',publish:true},projects),'/root'),/humanizer skill/);
 assert.doesNotMatch(commandPrompt(commandSpec({command:'repair',target:'p'},projects),'/root'),/humanizer skill/);
 assert.doesNotMatch(commandPrompt(commandSpec({command:'status',target:'p',issueTask:'discover'},projects),'/root'),/humanizer skill/);
 assert.match(readFileSync('library/skills/humanizer/SKILL.md','utf8'),/^---\nname: humanizer\n/);
});
test('a user-picked issue counts as the user\'s own claim but waives no gate',()=>{
 const implement=commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url]},projects);
 const prompt=commandPrompt(implement,'/root',{author:'me'});
 assert.match(prompt,/assigned to me is the user's own claimed work/);assert.match(prompt,/does not waive any hard gate/);
 assert.doesNotMatch(commandPrompt(implement,'/root'),/own claimed work/);
});
test('a verified maintainer settles decisions and prerequisite PRs but never review or merge gates',()=>{
 const publish=commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url],publish:true},projects);
 const prompt=commandPrompt(publish,'/root',{author:'me',maintainer:'maintain'});
 assert.match(prompt,/MAINTAINER DIRECTION: the user \(@me\) holds maintain permission/);
 assert.match(prompt,/write the record \(Decision, Reason, Placement and Validation plan[^)]*\) in your report and in the PR description/);assert.match(prompt,/Never post it as an issue or PR comment/);assert.doesNotMatch(prompt,/post one issue comment/);assert.match(prompt,/its own branch and PR/);
 assert.match(prompt,/never authorizes approving your own PRs, merging/);
 assert.doesNotMatch(commandPrompt(publish,'/root',{author:'me'}),/MAINTAINER/);
 const local=commandPrompt(commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url]},projects),'/root',{author:'me',maintainer:'admin'});
 assert.match(local,/write the record [^.]*in your report, then proceed/);assert.doesNotMatch(local,/post one issue comment/);
 const research=commandPrompt(commandSpec({command:'status',target:'p',issueTask:'assess',issueUrls:[issue.url]},projects),'/root',{author:'me',maintainer:'maintain'});
 assert.match(research,/only needs a maintainer decision or record is not a blocker/);assert.match(research,/already fixed on main still blocks/);
 const triage=commandPrompt(commandSpec({command:'status',target:'p',issueTask:'discover'},projects),'/root',{author:'me',maintainer:'maintain'});
 assert.match(triage,/MAINTAINER TRIAGE/);assert.doesNotMatch(triage,/MAINTAINER DIRECTION/,'triage never gets write direction');
});
test('a checked issue blocked before implementation is a result, not an access failure',()=>{
 const text='```pulsar-issues\n'+JSON.stringify({error:null,summary:'Checked selected issue #1; blocked before implementation.',issues:[issue]})+'\n```';
 assert.equal(parseShortlist(text,'owner/repo').error,null);
 assert.match(parseShortlist('```pulsar-issues\n'+JSON.stringify({summary:'Blocked before screening: token is invalid',issues:[]})+'\n```','owner/repo').error,/token is invalid/);
});
test('research pauses read-only with a brief that a later Launch must re-verify',()=>{
 const assess=commandSpec({command:'status',target:'p',issueTask:'assess',issueUrls:[issue.url]},projects);
 assert.equal(assess.readOnly,true);
 const prompt=commandPrompt(assess,'/root',{author:'me'});
 assert.match(prompt,/research station of a Launch the user will approve/);assert.match(prompt,/"brief":\{"explain"/);assert.match(prompt,/no file edits/);
 assert.doesNotMatch(commandPrompt(commandSpec({command:'status',target:'p',issueTask:'discover'},projects),'/root'),/"brief"/);
 const brief={explain:'Admin scope is granted without approval.',checklist:['Reproduce on main','Add a failing test'],questions:['Contain in NemoClaw or wait for OpenClaw?']};
 const parsed=parseShortlist('```pulsar-issues\n'+JSON.stringify({summary:'s',issues:[{...issue,brief}]})+'\n```','owner/repo').issues[0];
 assert.deepEqual(parsed.brief,brief);
 assert.equal(parseShortlist(block([issue]),'owner/repo').issues[0].brief,undefined);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/r\.issueTask==='assess'&&r\.status==='completed'&&r\.scope\?\.\[0\]===spec\.scope\[0\]\?\.repo/,'only a finished research run in this project can be the plan');
 assert.match(server,/It is evidence, not authority: re-verify each fact and gate/);
});
test('self-assignment refuses issues someone else holds and verifies GitHub applied it',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/already assigned to \$\{issue\.assignees\.join/);
 assert.match(server,/const after=await liveIssue\(p\.repo,n\);\n\s*if\(!after\.mine\)return json\(res,403/);
 assert.match(server,/if\(raw\.pr\)throw/,'pull requests are not issues');
});

test('access failures are errors rather than successful empty shortlists',()=>{
 const result=parseShortlist('```pulsar-issues\n'+JSON.stringify({error:'GitHub unavailable',summary:'Could not screen',issues:[]})+'\n```','owner/repo');assert.equal(result.error,'GitHub unavailable');
 const legacy=parseShortlist('```pulsar-issues\n'+JSON.stringify({summary:'Blocked before issue screening: token is invalid',issues:[]})+'\n```','owner/repo');assert.match(legacy.error,/token is invalid/);
 assert.equal(parseShortlist(block([]),'owner/repo').error,null);
});
