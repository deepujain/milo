// Live journey membership, order and idle wording, shared by the browser and the server.
export const LIVE_QUIET=2*3600e3,LIVE_UNPUSHED=24*3600e3,LIVE_RUN_RECENT=15*60e3;
const ms=v=>Date.parse(v||'')||0;

// A worktree keeps its PR in motion for 2 h after activity, or 24 h while it holds unpushed or uncommitted work.
export function localInMotion(local,now=Date.now()){
  if(!local)return false;
  const idle=now-ms(local.lastActivityAt);
  return idle<LIVE_QUIET||((local.ahead>0||local.dirty>0)&&idle<LIVE_UNPUSHED);
}

// Entries are {pr,motion,running,at}. In-motion PRs come first (running, then latest activity); idle PRs follow by last update.
export function orderLive(entries){
  const updated=e=>ms(e.pr.updatedAt||e.pr.observedAt);
  return [...entries].sort((a,b)=>Number(Boolean(b.motion))-Number(Boolean(a.motion))
    ||(a.motion?Number(Boolean(b.running))-Number(Boolean(a.running))||ms(b.at)-ms(a.at):updated(b)-updated(a)));
}

// The last observable sign of life for an idle PR: its GitHub update or its worktree's last change.
export function idleSince(pr,local){
  const at=Math.max(ms(pr?.updatedAt||pr?.observedAt),ms(local?.lastActivityAt));
  return at?new Date(at).toISOString():null;
}

export function idleSpan(since,now=Date.now()){
  if(!since)return '';
  const s=Math.max(0,(now-ms(since))/1000);
  return s<3600?`${Math.max(1,Math.floor(s/60))}m`:s<86400?`${Math.floor(s/3600)}h`:`${Math.floor(s/86400)}d`;
}
