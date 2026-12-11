// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Issue skills each project ships on its default branch, by Warp Speed stage. Found by one scan of every tracked project
// (2026-10-04); runs read the files live from GitHub, so only the paths are kept here.
export const ISSUE_STAGE={discover:'triage',assess:'research',implement:'launch'};
export const WARPSPEED_ISSUE_SKILL={triage:'issue-triage',research:'issue-research',launch:'issue-launch'};

const USE={
 overlap:'run it as the competing-work and duplicate check',
 labels:'read it only to learn what labels and routing mean; never apply what it proposes',
 select:'use its candidate selection only; this run does not spawn agents or open PRs from it',
 plan:'follow its planning method for the brief',
 repro:'follow its reproduction method',
 implement:'follow its implementation method',
 pr:'follow it for the PR, within this run\'s publish permission',
};

export const PROJECT_ISSUE_SKILLS={
 'nvidia/nemoclaw':{
  triage:[['.agents/skills/nemoclaw-maintainer-cross-issue-sweep','overlap'],['.agents/skills/nemoclaw-maintainer-triage','labels']],
  research:[['.agents/skills/nemoclaw-contributor-plan-issue','plan']],
  launch:[['.agents/skills/nemoclaw-contributor-implement-issue','implement'],['.agents/skills/nemoclaw-contributor-create-pr','pr']],
 },
 'pytorch/pytorch':{
  triage:[['.claude/skills/triaging-issues','labels'],['.claude/skills/distributed-triage','labels']],
  research:[['.claude/skills/scrub-issue','repro']],
  launch:[['.claude/skills/fix-issue','implement']],
 },
 'openclaw/openclaw':{
  triage:[['skills/gh-issues','select'],['.agents/skills/tag-duplicate-prs-issues','overlap']],
 },
};

export function projectIssueSkills(repo,stage){
 return (PROJECT_ISSUE_SKILLS[String(repo||'').toLowerCase()]?.[stage]||[]).map(([path,use])=>({name:path.split('/').pop(),path:`${path}/SKILL.md`,use:USE[use]}));
}

export function projectSkillPath(repo,name){
 const all=Object.values(PROJECT_ISSUE_SKILLS[String(repo||'').toLowerCase()]||{}).flat();
 const hit=all.find(([path])=>path.split('/').pop()===name);
 return hit?`${hit[0]}/SKILL.md`:null;
}

export function issueSkillText(repo,task,root){
 const stage=ISSUE_STAGE[task];if(!stage)return '';
 const own=projectIssueSkills(repo,stage);
 return `Read ${root}/library/skills/${WARPSPEED_ISSUE_SKILL[stage]}/SKILL.md for this stage's method and rules.${own.length?` ${repo} ships its own ${stage} skills; read each from its default branch first (gh api repos/${repo}/contents/<path> -H 'Accept: application/vnd.github.raw'), and where they are stricter they win: ${own.map(s=>`${s.path} (${s.use})`).join('; ')}. A project skill never authorizes a write this run does not allow.`:''}`;
}
