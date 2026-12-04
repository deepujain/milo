import test from 'node:test';
import assert from 'node:assert/strict';
import {updateRepairAuthority,repairAuthority,repairAuthorityPrompt,authorApprovalPause,descriptionAuthority,descriptionAuthorityPrompt} from '../lib/repair-authority.js';

test('the PR-description authorization reaches every publishing run once granted, and nothing else',()=>{
 const on={descriptionAuthority:true};
 for(const spec of [{command:'launch',issueTask:'implement',publish:true},{command:'goal',publish:true},{command:'repair',publish:true}])
  assert.match(descriptionAuthorityPrompt(on,spec),/adopts it as their own description/);
 assert.match(descriptionAuthorityPrompt(on,{command:'launch',publish:true}),/comments, replies and commit-message rules are unchanged/);
 for(const spec of [{command:'launch',publish:false},{command:'status',readOnly:true,publish:true}])assert.equal(descriptionAuthorityPrompt(on,spec),'');
 for(const settings of [{},{descriptionAuthority:'yes'},{descriptionAuthority:false}]){assert.equal(descriptionAuthority(settings),false);assert.equal(descriptionAuthorityPrompt(settings,{command:'launch',publish:true}),'');}
});
import {draftExitFailure} from '../lib/draft-exit.js';

test('standing approval persists reviewed heads and remains scoped to repairs of the authorized project',()=>{
 const project={id:'p',repo:'o/r'},other={id:'q',repo:'o/q'};
 const state={settings:{},projects:[project,other],prs:[{id:'a',repo:'o/r',headRefOid:'head',state:'OPEN'}]};
 state.settings.repairAuthority=updateRepairAuthority(state,{projectId:'p',enabled:true},'now');
 assert.deepEqual(state.settings.repairAuthority.p.reviewedHeads,{a:'head'});
 const spec={command:'goal',scope:[project],publish:true};
 const restored=JSON.parse(JSON.stringify(state.settings));
 assert.equal(repairAuthority(restored,spec),true);
 for(const change of [{publish:false},{publish:undefined},{command:'launch'},{command:'learn'},{issueTask:'implement'},{readOnly:true},{selfApply:true},{scope:[project,other]},{scope:[other]},{scope:[]}])assert.equal(repairAuthority(restored,{...spec,...change}),false);
 assert.match(repairAuthorityPrompt(restored,spec),/supersedes older adapter/);
 assert.match(repairAuthorityPrompt(restored,spec),/Do not claim the user reviewed a future diff/);
 assert.throws(()=>updateRepairAuthority(state,{projectId:'absent',enabled:true}));
 assert.throws(()=>updateRepairAuthority(state,{projectId:'p',enabled:'yes'}));
 restored.repairAuthority=updateRepairAuthority({...state,settings:restored},{projectId:'p',enabled:false});
 assert.equal(repairAuthority(restored,spec),false);
});
test('standing approval clears only author approval pauses, preserving real access and peer review blockers',()=>{
 const entry={outcome:'blocked',owner:'you',reason:'The validated repair awaits the author’s exact-code review before publication.'};
 assert.equal(authorApprovalPause(entry),true);
 assert.equal(authorApprovalPause({outcome:'blocked',reason:"GitHub lets only pytorch/pytorch's members take a PR out of draft, so this one stays a draft; Starfighter opens new PRs there ready for review."}),true,'old inferred membership hand-backs must be reassessed, never inherited as current access evidence');
 for(const change of [{owner:'maintainer'},{owner:'reviewer'},{outcome:'upstream'},{reason:'GitHub HTTP 403: the author needs exact review approval.'},{reason:'The native build failed.'}])assert.equal(authorApprovalPause({...entry,...change}),false);
});
test('draft promotion errors retain the actual per-PR refusal without inventing a repository membership rule',()=>{
 const pr={number:7,headRefOid:'head'};
 const denied=draftExitFailure(pr,{stderr:'GraphQL: user does not have permission to mark the pull request ID ready for review.'},'now');
 assert.equal(denied.permissionDenied,true);assert.equal(denied.head,'head');
 assert.match(denied.reason,/GraphQL: user does not have permission/);
 assert.doesNotMatch(denied.reason,/members|new PRs/);
 assert.equal(draftExitFailure(pr,{message:'connection reset'}).permissionDenied,false);
});
