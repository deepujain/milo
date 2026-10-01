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
test('a user-picked issue counts as the user\'s own claim but waives no gate',()=>{
 const implement=commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url]},projects);
 const prompt=commandPrompt(implement,'/root',{author:'me'});
 assert.match(prompt,/assigned to me is the user's own claimed work/);assert.match(prompt,/does not waive any hard gate/);
 assert.doesNotMatch(commandPrompt(implement,'/root'),/own claimed work/);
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
