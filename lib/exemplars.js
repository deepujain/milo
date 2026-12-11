// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* The PRs of a repository that Warp Speed carried to a merge in the fewest Goal rounds. New work on the same repository
   is pointed at them, so it copies the scope, tests and description of a PR that landed rather than one that stalled. */
export const EXEMPLAR_ROUNDS=2,EXEMPLARS=3;

// Agent rounds across every run on the PR; a run without Goal rounds counts as one.
export function prRounds(pr,runs){
 return runs.filter(r=>(r.prIds||[]).includes(pr.id)&&r.agentStartedAt&&!r.intent).reduce((n,r)=>n+(r.goal?.rounds?r.goal.rounds.filter(x=>!x.local&&x.by!=='warpspeed'&&!x.retryKeys?.length).length:1),0);
}

/* branch keeps a branch project to PRs into its branch; others keeps the main project off its branch projects' PRs. */
export function exemplars(prs,runs,repo,{max=EXEMPLARS,limit=EXEMPLAR_ROUNDS,branch=null,others=[]}={}){
 return prs.filter(p=>p.state==='MERGED'&&String(p.repo||'').toLowerCase()===String(repo||'').toLowerCase()&&(branch?p.baseRefName===branch:!others.includes(p.baseRefName)))
  .map(p=>({pr:p,rounds:prRounds(p,runs)})).filter(x=>x.rounds>0&&x.rounds<=limit)
  .sort((a,b)=>a.rounds-b.rounds||(Date.parse(b.pr.mergedAt)||0)-(Date.parse(a.pr.mergedAt)||0)).slice(0,max)
  .map(({pr,rounds})=>({number:pr.number,title:pr.title||'',url:pr.url,rounds,...(pr.additions!=null?{additions:pr.additions,deletions:pr.deletions||0}:{}),...(pr.changedFiles!=null?{files:pr.changedFiles}:{})}));
}

export function exemplarPrompt(list,repo){
 if(!list.length)return '';
 return `\nExemplars: these PRs to ${repo} landed in ${list.every(x=>x.rounds===1)?'one round':'one or two rounds'}. Before writing, read their diffs and descriptions (gh pr view <number> -R ${repo} --json body,files) and follow their shape: how narrow the change is, which tests it adds and how the description reads. Do not copy their wording.\n${list.map(x=>`- #${x.number} ${x.title} (${x.rounds} round${x.rounds>1?'s':''}${x.additions!=null?`, +${x.additions} -${x.deletions}`:''}${x.files!=null?` in ${x.files} file${x.files>1?'s':''}`:''}) ${x.url}`).join('\n')}`;
}
