import test from 'node:test';import assert from 'node:assert/strict';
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

test('access failures are errors rather than successful empty shortlists',()=>{
 const result=parseShortlist('```pulsar-issues\n'+JSON.stringify({error:'GitHub unavailable',summary:'Could not screen',issues:[]})+'\n```','owner/repo');assert.equal(result.error,'GitHub unavailable');
 const legacy=parseShortlist('```pulsar-issues\n'+JSON.stringify({summary:'Blocked before issue screening: token is invalid',issues:[]})+'\n```','owner/repo');assert.match(legacy.error,/token is invalid/);
 assert.equal(parseShortlist(block([]),'owner/repo').error,null);
});
