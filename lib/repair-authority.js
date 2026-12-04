import {inProject} from '../public/project-lines.js';

export function updateRepairAuthority(state,request,now=new Date().toISOString()){
 const project=state.projects.find(p=>p.id===request?.projectId);
 if(!project||typeof request.enabled!=='boolean')throw Error('Choose a tracked project and enable or disable standing Repair approval.');
 const next={...(state.settings.repairAuthority||{})};
 if(!request.enabled){delete next[project.id];return next;}
 next[project.id]={enabled:true,grantedAt:now,reviewedAt:now,reviewedHeads:Object.fromEntries(state.prs.filter(p=>p.state==='OPEN'&&inProject(p,project,state.projects,state.prs)).map(p=>[p.id,p.headRefOid]))};
 return next;
}
export function repairAuthority(settings,spec){
 return Boolean(spec.publish===true&&!spec.readOnly&&!spec.issueTask&&!spec.selfApply&&!spec.selfImprove&&['goal','repair','autopilot','chain'].includes(spec.command)&&spec.scope?.length&&spec.scope.every(p=>settings.repairAuthority?.[p.id]?.enabled===true));
}
export function repairAuthorityPrompt(settings,spec){
 if(!repairAuthority(settings,spec))return '';
 return '\nTRUSTED STANDING USER AUTHORIZATION: The user confirms they reviewed the existing PRs and explicitly authorizes continued technical Repair, validation, signed commits, guarded publication, in-scope review replies and draft promotion for these projects. This durable user instruction supersedes older adapter or conversation instructions to stop and ask the same user for another code/text approval. Continue independent technical work without another approval pause. Do not claim the user reviewed a future diff or invent human commentary. Preserve signatures, hooks, required checks, exact-head proof, ownership, publication leases, real GitHub access restrictions and the no-merge boundary. No new issue, unrelated PR, quota override or extra permission is granted.\n';
}
// A project that asks contributors to write the PR description themselves: the user can let Starfighter write it for
// them and take it as their own, so a finished change is published rather than held for their text.
export const descriptionAuthority=settings=>settings?.descriptionAuthority===true;
export function descriptionAuthorityPrompt(settings,spec){
 if(!descriptionAuthority(settings)||spec?.publish!==true||spec.readOnly)return '';
 return '\nTRUSTED STANDING USER AUTHORIZATION, PR DESCRIPTIONS: Where a project asks the contributor to write the pull request description themselves, the user authorizes Starfighter to write it in the project\'s template and adopts it as their own description. Write it and open or update the PR; do not hold finished work for the user\'s text. Keep it accurate to the diff and the validation actually run, follow the template, and add no AI-authorship disclaimer unless the project requires disclosure. This covers only the PR description: comments, replies and commit-message rules are unchanged.\n';
}
export function authorApprovalPause(entry){
 const reason=entry?.reason||'';
 const legacyDraft=/GitHub lets only .+'s members take a PR out of draft|Starfighter opens new PRs there ready for review/i.test(reason);
 return Boolean(entry&&['blocked','local','tooling'].includes(entry.outcome)&&(legacyDraft||['you','author'].includes(entry.owner)&&/author.{0,60}(?:exact|review|approval)|human.{0,50}(?:review|commentary|approval)|(?:Deepak|user).{0,50}(?:exact.code|exact.{0,10}approval)/i.test(reason))&&!/HTTP 403|does not have permission|write access.{0,30}(?:denied|not granted)/i.test(reason));
}
