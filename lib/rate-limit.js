// GitHub's API budget, from `gh api rate_limit`, which does not count against it.
const BUCKETS={graphql:'GraphQL',core:'REST',search:'Search'};
export const SECONDARY_WAIT=5*60000;

export function parseRateLimit(text,at=new Date().toISOString()){
  let data;try{data=JSON.parse(text);}catch{return null;}
  const out={at,buckets:[]};
  for(const [id,name] of Object.entries(BUCKETS)){
    const b=data?.resources?.[id];
    if(!b||!Number.isFinite(b.limit)||!Number.isFinite(b.remaining))continue;
    out.buckets.push({id,name,limit:b.limit,remaining:b.remaining,used:Number.isFinite(b.used)?b.used:b.limit-b.remaining,resetAt:Number.isFinite(b.reset)?new Date(b.reset*1000).toISOString():null});
  }
  return out.buckets.length?out:null;
}

// Why GitHub refused and when to try again. An exhausted bucket waits for its reset; otherwise GitHub's secondary limit
// (too many requests at once or too fast) tripped, which has no counter, so wait a few minutes.
export function pauseFor(limits,{now=Date.now(),error=''}={}){
  const empty=(limits?.buckets||[]).filter(b=>b.remaining===0&&Date.parse(b.resetAt)>now).sort((a,b)=>Date.parse(b.resetAt)-Date.parse(a.resetAt))[0];
  if(empty)return {kind:'rate-limit',limit:'primary',bucket:empty.name,retryAt:empty.resetAt,
    message:`GitHub ${empty.name} rate limit reached (${empty.limit.toLocaleString('en-US')} an hour). Saved data is shown; sync resumes when it resets.`};
  const secondary=/secondary rate limit|abuse/i.test(error)||Boolean(limits);
  return {kind:'rate-limit',limit:secondary?'secondary':'unknown',bucket:null,retryAt:new Date(now+(secondary?SECONDARY_WAIT:15*60000)).toISOString(),
    message:secondary?'GitHub secondary rate limit reached: too many requests at once. It has no counter; saved data is shown and sync resumes in a few minutes.':'GitHub rate limit reached. Saved data is shown; sync will resume automatically.'};
}
