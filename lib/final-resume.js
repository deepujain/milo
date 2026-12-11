// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// A model can end its turn mid-task and still exit cleanly, without the closing block its run reads its result from.
// The run resumes that conversation this many times before it fails, and the failure says which block never came.
export const FINAL_BACKS=2;
const ISSUE_RESULT={implement:'launch result',assess:'research verdict',discover:'triage shortlist'};
/* The closing block a run still lacks, or null once it is there. Triage verdicts that streamed in, or a screen ended at
   its target, already count as its result. */
export function missingFinal(spec,output,{screenEnough=false,project=false}={}){
 const text=String(output||'');
 if(spec.issueTask&&!screenEnough&&!/```warpspeed-issues\s*\n/.test(text)&&!/\[WARPSPEED_ISSUE\]\s*\{/.test(text))return {block:'warpspeed-issues',name:`its ${ISSUE_RESULT[spec.issueTask]||'issue result'}`};
 if(spec.reviewTask&&!/```warpspeed-reviews\s*\n/.test(text))return {block:'warpspeed-reviews',name:'its review results'};
 if(spec.decide&&!/```warpspeed-decision\s*\n/.test(text))return {block:'warpspeed-decision',name:'its decision'};
 if(spec.lean&&!/```warpspeed-lean\s*\n/.test(text))return {block:'warpspeed-lean',name:'its lean rank'};
 if(project&&!/```warpspeed-project\s/.test(text))return {block:'warpspeed-project',name:'its project result'};
 return null;
}
export const finalBackPrompt=(miss,readOnly=false)=>`Your turn ended before the task was finished: Warp Speed finds no \`${miss.block}\` block in your output, so it has no result to read. Continue from where you stopped with the same ${readOnly?'read-only ':''}permissions and the guidance you already read. Check the current state first${readOnly?'':' (git status, the worktree, what already ran)'} and do not repeat a step that already completed. Finish the task and end with the required report and \`${miss.block}\` block. If something truly blocks it, say exactly what in that block instead of stopping silently.`;
export const finalMissingError=(miss,label,tries)=>`${label} ended its turn without ${miss.name} (no ${miss.block} block)${tries?`, even after Warp Speed resumed it ${tries===1?'once':`${tries} times`}`:''}. Open the report for details.`;
