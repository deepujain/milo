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

export const fetchedPrompt=list=>list.length?`\nWARP SPEED FETCHED, outside your sandbox, just before this turn: ${list.map(f=>`origin/${f.base} at ${f.sha.slice(0,12)} for #${f.number}`).join('; ')}. Your sandbox cannot reach github.com with git, so do not fetch, pull or push: rebase or merge onto these refs. Warp Speed pushes your signed commit to the PR branch, on the fork when the PR comes from one, when it builds on the PR's current head.`:'';
