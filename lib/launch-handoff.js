/* Cursor's sandbox (Run Everything off) cannot add a worktree, write git config or reach github.com with git, so a
   Cursor launch gets what a repair already gets: Warp Speed makes the issue's branch and worktree before the agent
   starts, the agent implements and commits there, and Warp Speed pushes the branch with the repository's hooks and
   opens the draft PR from the title and body the agent wrote. */
export const prFileFor=path=>`${path}.pr.md`;
export const scratchFor=path=>`${path}.tmp`;

export function launchBranch(n,title=''){
 const slug=String(title).toLowerCase().replace(/\[[^\]]*\]/g,' ').replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).filter(Boolean).slice(0,5).join('-').slice(0,40).replace(/-+$/,'');
 return `fix/${n}${slug?`-${slug}`:''}`;
}

export function handoffPrompt(list,publish){
 if(!list.length)return '';
 const where=`\nWARP SPEED PREPARED THE BRANCHES: this sandbox cannot add worktrees, write git config or reach github.com with git, so Warp Speed did those steps. ${list.map(h=>`Issue #${h.number}: worktree ${h.path} on branch ${h.branch}, from origin/${h.base}`).join('; ')}. Implement each issue in its worktree and commit there with the repository's commit rules (signed, with its sign-off), letting its commit hooks run: never --no-verify, because Warp Speed pushes with every hook and a commit message the hooks reject stops the push. Do not create other worktrees or branches, and do not push or open the PR yourself, whatever the skills or the launch goal say. Keep temporary files, including any HOME or cache you point tools at, in ${list.map(h=>scratchFor(h.path)).join(', ')}, never inside a worktree: the repository's push hooks refuse a tree with untracked files.`;
 return publish?`${where} When a change is ready to publish, write its PR text to ${list.map(h=>h.prFile).join(', ')}: the PR title on the first line, a blank line, then the PR body following the repository template. Write that file only for a change that is ready; Warp Speed then pushes the branch with the repository's hooks, opens the draft PR and continues it to ready for review. Report the issue as ready when its file is written.`:where;
}

export function parsePRText(text){
 const lines=String(text||'').replace(/\r/g,'').split('\n');
 const title=(lines.shift()||'').replace(/^#+\s*/,'').trim();
 return {title,body:lines.join('\n').replace(/^\s*\n/,'').trimEnd()};
}

export const prNumberFromUrl=url=>Number((String(url).match(/\/pull\/(\d+)/)||[])[1])||0;
