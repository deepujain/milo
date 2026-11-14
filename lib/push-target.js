/* Where a PR's branch lives. A branch in the repository itself is pushed to origin; one on a fork goes to the fork, at
   the same host and in the same URL form as origin, so the same credentials reach it. '' when origin is not the
   repository, so nothing is pushed to the wrong place. */
export const isRepoRemote=(url,repo)=>new RegExp(`[/:]${repo.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?:\\.git)?/?$`,'i').test(String(url||'').trim());

export function pushTarget(originUrl,repo,headRepo){
 const url=String(originUrl||'').trim();
 if(!isRepoRemote(url,repo))return '';
 if(!headRepo||headRepo.toLowerCase()===repo.toLowerCase())return 'origin';
 const at=url.toLowerCase().lastIndexOf(repo.toLowerCase());
 return url.slice(0,at)+headRepo+url.slice(at+repo.length);
}

/* A branch on a fork the signed-in GitHub account owns may be rewritten by a rebase; any other branch only moves forward. */
export const ownFork=(repo,headRepo,login)=>!!(headRepo&&login&&headRepo.toLowerCase()!==repo.toLowerCase()&&headRepo.split('/')[0].toLowerCase()===login.toLowerCase());

export const fetchedPrompt=list=>{
 if(!list.length)return '';
 const own=list.filter(f=>f.own).map(f=>`#${f.number}`);
 return `\nWARP SPEED FETCHED, outside your sandbox, just before this turn: ${list.map(f=>`origin/${f.base} at ${f.sha.slice(0,12)} for #${f.number}`).join('; ')}. Your sandbox cannot reach github.com with git, so do not fetch, pull or push: rebase or merge onto these refs, with GIT_NO_LAZY_FETCH=1 set so git never reaches for the network; the file contents a rebase of the PR onto them needs are already here. Warp Speed pushes your signed commit to the PR branch, on the fork when the PR comes from one, when it builds on the PR's current head. When the commit hooks cannot run in your sandbox, do not skip them: stage the change and write its complete commit message to a file named after your worktree with .commit.txt appended (for /x/pr-1, /x/pr-1.commit.txt), and Warp Speed commits it signed with every hook running before it pushes.`+
  (own.length?` ${own.join(', ')} ${own.length>1?'are':'is'} on a fork the signed-in account owns, so when the base moved or the PR needs a rebase, rebase onto the fetched base with every commit signed (git rebase -S); Warp Speed then pushes it with a lease on the PR's current head.`:'');
};
