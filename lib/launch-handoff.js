/* Cursor's sandbox (Run Everything off) cannot add a worktree, write git config or reach github.com with git, so a
   Cursor launch gets what a repair already gets: Warp Speed makes the issue's branch and worktree before the agent
   starts, the agent implements and commits there, and Warp Speed pushes the branch with the repository's hooks and
   opens the draft PR from the title and body the agent wrote. */
export const prFileFor=path=>`${path}.pr.md`;
export const openingReportFileFor=path=>`${path}.opening-report.md`;
export const scratchFor=path=>`${path}.tmp`;
export const commitFileFor=path=>`${path}.commit.txt`;

export function launchBranch(n,title=''){
 const slug=String(title).toLowerCase().replace(/\[[^\]]*\]/g,' ').replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).filter(Boolean).slice(0,5).join('-').slice(0,40).replace(/-+$/,'');
 return `fix/${n}${slug?`-${slug}`:''}`;
}

export function handoffPrompt(list,publish,openingReport){
 if(!list.length)return '';
 const where=`\nWARP SPEED PREPARED THE BRANCHES: this sandbox cannot add worktrees, write git config or reach github.com with git, so Warp Speed did those steps. ${list.map(h=>`Issue #${h.number}: worktree ${h.path} on branch ${h.branch}, from origin/${h.base}`).join('; ')}. Implement each issue in its worktree and commit there with the repository's commit rules (signed, with its sign-off), letting its commit hooks run: never --no-verify, because Warp Speed pushes with every hook and a commit message the hooks reject stops the push. Do not create other worktrees or branches, and do not push or open the PR yourself, whatever the skills or the launch goal say. When the commit hooks cannot run in this sandbox (for example a hook must write a cache outside it), do not skip them and do not stop: stage the whole change with git add, write the complete commit message, subject, body and sign-off, to ${list.map(h=>commitFileFor(h.path)).join(', ')}, and Warp Speed makes the signed commit outside the sandbox with every hook running before it pushes; a hook that rejects it comes back to you. Keep temporary files, including any HOME or cache you point tools at, in ${list.map(h=>scratchFor(h.path)).join(', ')}, never inside a worktree: the repository's push hooks refuse a tree with untracked files.`;
 const report=openingReport?` Prepare the separate authoring-session opening report using the repository's current evidence rules and write it to ${list.map(h=>openingReportFileFor(h.path)).join(', ')}. Warp Speed validates the report and the PR body before publication, then posts and verifies the report as the eligible GitHub account. Report any missing author input as a blocker.`:'';
 return publish?`${where} When a change is ready to publish, write its PR text to ${list.map(h=>h.prFile).join(', ')}: the PR title on the first line, a blank line, then the PR body following the repository template. Write that file only for a change that is ready; Warp Speed then pushes the branch with the repository's hooks, opens the draft PR and continues it to ready for review. Report the issue as ready when its files are written.${report}`:where;
}

// What stopped Warp Speed's push goes back to the agent, which can fix it; the agent never pushes itself.
export const HANDOFF_BACKS=2;
export const handoffBackPrompt=failure=>`Warp Speed could not publish your branch: ${String(failure).trim().slice(-4000)}\nFix this in the prepared worktree: keep the tree clean (no untracked files inside it), make the fix as a signed commit with the commit hooks running (amend your own unpublished commit if only its message is wrong), or, when the hooks cannot run in your sandbox, stage it and write the commit message file Warp Speed names so it commits with the hooks, and update the PR text file if what it says changed. Do not push or open the PR. Then end your turn with the same issue report; Warp Speed pushes again.`;

// Public PR text never names the user, mentions them, uses em dashes or shows local paths.
export function prTextProblems(text,{login='',name='',home=''}={}){
 const t=String(text),out=[];
 if(/\u2014/.test(t))out.push('it uses em dashes; use commas, colons or separate sentences');
 if(login&&new RegExp(`@${login.replace(/[^\w-]/g,'')}\\b`,'i').test(t))out.push(`it mentions @${login}; never mention or address the user`);
 if(name&&t.replace(/^Signed-off-by:.*$/gm,'').toLowerCase().includes(name.toLowerCase()))out.push('it names the user outside the sign-off; never name or describe the user');
 if(home&&t.includes(home))out.push(`it shows local paths under ${home}; describe files by their repository path`);
 return out;
}

export function parsePRText(text){
 const lines=String(text||'').replace(/\r/g,'').split('\n');
 const title=(lines.shift()||'').replace(/^#+\s*/,'').trim();
 return {title,body:lines.join('\n').replace(/^\s*\n/,'').trimEnd()};
}

export const prNumberFromUrl=url=>Number((String(url).match(/\/pull\/(\d+)/)||[])[1])||0;
