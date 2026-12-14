// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// A model can end its turn mid-task and still exit cleanly; adding a project resumes that session this many times.
export const BOOTSTRAP_BACKS=2;
export const bootstrapBackPrompt=(repo,branch='')=>`Your turn ended before the bootstrap was finished: Warp Speed finds no ${branch?`${branch} branch `:''}project adapter for ${repo} in the library yet. Continue from where you stopped, with the same permissions and the guidance you already read. Finish the bootstrap: write the project adapter and its references, validate them, and end with the required bootstrap report. If something truly blocks the adapter, say exactly what in the report instead of stopping silently.`;

// A single user-requested project setup can use a temporary slot. It writes
// only the adapter and registry and never grants contribution privileges.
export function onboardingOverride(data){
 return data.command==='bootstrap'&&data.origin==='page'&&data.overrideCapacity===true&&
  !data.publish&&!data.merge&&!data.fullAccess&&!data.intent&&!data.resumeRunId&&!data.continueGoal&&!data.continueTest;
}
