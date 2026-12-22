// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Policy labels come only from what the project adapter says; a label without a matching sentence is never shown.
const RULES=[
 ['ai-policy','AI policy file',"The project publishes an AI policy file. Milo reads it before any AI-assisted work and follows it over its own defaults.",/\bAI[-_ ]POLICY\.md\b/i],
 ['ai-disclosure','AI disclosure',"PRs must say when and how AI helped, usually in the PR description.",/disclos\w*[^.]{0,40}\bAI\b|\bAI\b[^.]{0,30}disclos\w*|\bAI disclosure\b/i],
 ['ai-human-review','Human review of AI work',"You must personally read and understand every AI-written change before it is submitted. Milo never asks for review on work you have not checked.",/human[^.]{0,80}(?:personally review|review (?:the|of the|every)|ownership)|personally review the entire diff/i],
 ['ai-no-replies','No AI replies',"Comments, replies and review responses on GitHub must be written by you, not generated. Milo drafts nothing for you to post there.",/AI-(?:generated|assisted)[^.]{0,80}(?:communication|comments?|repl\w*|responses?)[^.]{0,60}(?:prohibited|not (?:be )?(?:allowed|posted)|must not)|(?:no|never|must not|do not)[^.]{0,30}AI-(?:generated|assisted)[^.]{0,40}(?:communication|comments?|repl\w*|text)/i],
 ['ai-own-description','PR description by you',"The project requires you to write the PR description yourself. Milo saves the finished work and opens the PR once you add it.",/(?:human|you|contributor)[^.]{0,20}must[^.]{0,20}write[^.]{0,30}(?:PR|pull request) descriptions?|write the description yourself/i],
 ['ai-own-commit','Commit message by you',"The project does not allow AI-written commit messages. Milo builds and checks the change, then waits for you to write the commit message and commits it exactly as you wrote it.",/AI[- ]generated commit messages[^.]{0,40}(?:not (?:be )?allowed|prohibited|forbidden)|commit messages?[^.]{0,30}must[^.]{0,20}(?:be )?(?:written|authored) by (?:a human|you|the (?:author|contributor))/i],
 ['ai-no-trailers','No AI trailers',"Commits must not carry AI co-author or Assisted-by trailers.",/(?:no|never)[^.]{0,20}AI co-?author|assisted-by[^.]{0,40}trailers?/i],
 ['ai-no-large-prs','No large AI PRs',"Large AI-generated PRs are rejected. Keep each change small and focused.",/large AI-generated PRs[^.]{0,60}prohibited/i],
 ['cla','CLA required',"You must sign the project's Contributor License Agreement before a PR can be merged.",/\bCLA\b[^.]{0,20}(?:is )?required/i],
 ['dco','DCO sign-off',"Every commit needs a Signed-off-by line (git commit -s).",/\bDCO\b[^.]{0,40}(?:required|sign-?off)|Signed-off-by[^.]{0,40}required/i],
 ['changelog','Changelog entry',"User-visible changes need a changelog entry in the same PR.",/\bupdate[^.]{0,20}CHANGELOG\.md|\badd[^.]{0,30}CHANGELOG\.md|\bCHANGELOG\.md\b[^.]{0,30}entr(?:y|ies)|changelog\.d\b[^.]{0,20}fragment|changelog notes when/i],
 ['issue-first','Discuss before a PR',"Agree the change on an issue with maintainers before opening a PR.",/discuss[^.]{0,30}before[^.]{0,30}(?:PR|pull request)|tied to an issue labeled/i],
];

export function policyLabels(text=''){
 const flat=String(text).replace(/^---\n[\s\S]*?\n---\n?/,'').replace(/^#+ .*$/gm,'').replace(/`/g,'').replace(/\s+/g,' ');
 const sentences=flat.split(/(?<=[.!?])\s+/);
 const out=[];
 for(const [id,label,meaning,re] of RULES){
  const hit=sentences.find(s=>re.test(s));
  if(hit)out.push({id,label,meaning,ai:id.startsWith('ai-'),evidence:hit.trim().slice(0,240)});
 }
 return out;
}

// Airflow discussion and Kubernetes bot comments stay private only while the user has not granted standing authorship
// authority; with it, these projects publish like any other.
let authorshipGranted=()=>false,heldNoReplies=()=>false;
// heldNoReplies(repo): the project's own policy keeps GitHub replies with the contributor (ai-no-replies, still held).
export function configureAuthorship(granted,noReplies){if(typeof granted==='function')authorshipGranted=granted;if(typeof noReplies==='function')heldNoReplies=noReplies;}
export const manualGitHubMessages = (repo,{standaloneReport=false}={}) =>
 (!standaloneReport&&heldNoReplies(repo))||(!authorshipGranted()&&String(repo||'').toLowerCase()==='apache/airflow');
export const quietKubernetes = repo => !authorshipGranted()&&/^kubernetes(?:-sigs)?\//i.test(String(repo||''));
export const githubMessageGuidance = repos => `
GitHub access: Milo has verified the authenticated gh CLI for this run. Use gh for every GitHub read and permitted write, including in delegated tasks. Do not use GitHub connectors or MCP integrations, whose separate SSO credentials may fail. Independent pre-push reviewers use the local candidate, diff and checked-out policy; they must not query GitHub or connectors. Preserve repository stop rules if an actual access error occurs.
GitHub text, including PR descriptions, comments, reviews and before-and-after evidence: Never append an unsolicited AI-authorship disclaimer, Drafted-by footer or agent signature. Preserve required upstream PR-template disclosure fields. Omit routine push, rebase and CI updates, test counts, generic test-pass or Breeze-pass summaries, and timing differences that have no meaningful effect. Keep validation receipts in Milo. Before-and-after results and images belong only in the single testing comment managed by Milo. Never add them to a PR description or edit that comment yourself. Public evidence should explain the changed behavior, preserve screenshots and material failure or coverage limits, and include reproduction commands only when useful for review.${repos.some(r=>!heldNoReplies(r)&&manualGitHubMessages(r))?' For apache/airflow, do not draft or post any public comments, replies, or reviews. Report the concrete facts and any question requiring a human response privately in Milo. Preserve the repository’s required AI disclosure in the PR body; native GitHub review requests do not require a comment.':''}${repos.filter(heldNoReplies).map(r=>` ${r}'s policy keeps comments, replies and review responses with the contributor: do not post or rewrite issue or PR comments, review replies or thread replies there, and do not direct another run to. Name each reply that is owed in the report for the contributor to write; PR descriptions, commits and deleting the contributor's own obsolete comments stay as directed.`).join('')}`;

// Keep text authored for GitHub off private-only projects and reject old copies of Milo's generated footer.
export function githubCommentProblem(repo,text,{human=false,standaloneReport=false}={}){
 if(!String(text||'').trim())return '';
 if(manualGitHubMessages(repo,{standaloneReport})&&!(human&&heldNoReplies(repo)))return 'Write and post this message on GitHub yourself. Milo keeps this project’s review and testing notes private.';
 if(/\bDrafted-by:\s*OpenAI Codex\s*\(no human review before posting\)/i.test(text))return 'Remove the generated attribution footer before posting.';
 return '';
}
