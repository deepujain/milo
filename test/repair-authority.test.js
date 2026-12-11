// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {updateRepairAuthority,repairAuthority,repairAuthorityPrompt,authorApprovalPause,authorshipAuthority,authorshipAuthorityPrompt} from '../lib/repair-authority.js';
import {authorshipHolds,authorshipHeld} from '../public/authorship.js';
import {policyLabels} from '../lib/policy.js';

test('the authorship authorization reaches every publishing run once granted, and nothing else',()=>{
 for(const on of [{authorshipAuthority:true},{descriptionAuthority:true}]){
  for(const spec of [{command:'launch',issueTask:'implement',publish:true},{command:'goal',publish:true},{command:'repair',publish:true}])
   assert.match(authorshipAuthorityPrompt(on,spec),/PR description, comment, review reply, commit message and line of code[\s\S]*never hold or block a PR/);
  for(const spec of [{command:'launch',publish:false},{command:'status',readOnly:true,publish:true}])assert.equal(authorshipAuthorityPrompt(on,spec),'');
 }
 for(const settings of [{},{authorshipAuthority:'yes'},{authorshipAuthority:false}]){assert.equal(authorshipAuthority(settings),false);assert.equal(authorshipAuthorityPrompt(settings,{command:'launch',publish:true}),'');}
});

test('with the authorship authorization no project rule asking for your own words holds a PR',()=>{
 const adapter=['AI-generated comments and replies are prohibited.','A human must write the PR description.','AI-generated commit messages are not allowed.','A human must personally review the entire diff.','A CLA is required.','Every commit needs DCO sign-off required.'].join(' ');
 const labels=policyLabels(adapter),ids=labels.map(l=>l.id);
 for(const id of ['ai-no-replies','ai-own-description','ai-own-commit','ai-human-review','cla'])assert.ok(ids.includes(id),id);
 for(const id of ['ai-no-replies','ai-own-description','ai-own-commit','ai-human-review']){
  assert.equal(authorshipHeld(labels,{},id),true,`${id} holds without the authorization`);
  assert.equal(authorshipHeld(labels,{authorshipAuthority:true},id),false,`${id} never holds with it`);
 }
 assert.ok(authorshipHolds(labels,{authorshipAuthority:true}).some(l=>l.id==='cla'),'the CLA and other non-authorship rules still apply');
 assert.deepEqual(authorshipHolds(undefined,{authorshipAuthority:true}),[]);
});
import {draftExitFailure,draftExitNote} from '../lib/draft-exit.js';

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
 assert.equal(authorApprovalPause({outcome:'blocked',reason:"GitHub lets only pytorch/pytorch's members take a PR out of draft, so this one stays a draft; Warp Speed opens new PRs there ready for review."}),true,'old inferred membership hand-backs must be reassessed, never inherited as current access evidence');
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

test('a draft retry that finds the head not ready keeps the refusal GitHub gave on that head',()=>{
 const denied=draftExitFailure({number:7,headRefOid:'head'},{stderr:'does not have permission to mark the pull request ID ready for review'},'then');
 const kept=draftExitNote(denied,'head','Checks are still pending.','now');
 assert.equal(kept.permissionDenied,true);assert.equal(kept.at,'now');assert.equal(kept.detail,'Checks are still pending.');assert.match(kept.reason,/does not have permission/);
 assert.equal(draftExitNote(denied,'new','x','now').permissionDenied,undefined,'a new head is tried fresh');
});
