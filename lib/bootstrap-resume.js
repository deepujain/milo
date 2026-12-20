// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// A model can end its turn mid-task and still exit cleanly; adding a project resumes that session this many times.
export const BOOTSTRAP_BACKS=2;
export const bootstrapBackPrompt=(repo,branch='')=>`Your turn ended before the bootstrap was finished: Warp Speed finds no ${branch?`${branch} branch `:''}project adapter for ${repo} in the library yet. Continue from where you stopped, with the same permissions and the guidance you already read. Finish the bootstrap: write the project adapter and its references, validate them, and end with the required bootstrap report. If something truly blocks the adapter, say exactly what in the report instead of stopping silently.`;

// A single user-requested project setup can use a temporary slot. It writes
// only the adapter and registry. A follow-up triage needs a normal slot.
export function onboardingOverride(data){
 return data.command==='bootstrap'&&data.origin==='page'&&data.overrideCapacity===true&&
  !data.publish&&!data.merge&&!data.fullAccess&&!data.intent&&!data.resumeRunId&&!data.continueGoal&&!data.continueTest;
}

// A branch of an existing repository inherits its mode and budget.
export function onboardingMode(project,previousIds){
 if(previousIds.has(project.id)||previousIds.has(project.branchOf))return null;
 if(project.upstreamCap===0)throw new Error('The repository does not allow open contributions.');
 return {mode:'contribute',cap:Math.min(10,project.upstreamCap??10)};
}

// Refresh counts even when global automation is off. Read the current project
// again after sync because settings or ownership can change during GitHub I/O.
export async function startOnboardingTriage(id,{lookup,sync,eligible,start}){
 const initial=lookup(id);
 if(!initial)return;
 await sync(initial);
 const project=lookup(id);
 if(!project||project.contributionPaused||project.repairOnly||!eligible(project))return;
 return start({command:'status',target:id,issueTask:'discover',issueUrls:[],publish:false,merge:false});
}
