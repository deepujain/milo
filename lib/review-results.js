const RECOMMENDATIONS=['approve','comment','request-changes'];
const derived=v=>['approved','ready-not-posted'].includes(v)?'approve':v==='changes-requested'?'request-changes':'comment';
const VERDICTS=['approved','commented','changes-requested','ready-not-posted','blocked','pending','unchanged'];
export function parseReviews(text,repo){
 const blocks=[...String(text).matchAll(/```pulsar-reviews\s*\n([\s\S]*?)```/g)];
 if(!blocks.length)return null;
 const data=JSON.parse(blocks.at(-1)[1]);
 if(!Array.isArray(data.reviews)||data.reviews.length>20)throw Error('Invalid review results.');
 const seen=new Set();
 return {error:data.error?String(data.error).slice(0,600):null,summary:String(data.summary||'').slice(0,800),reviews:data.reviews.map(r=>{
  const u=new URL(r.url),parts=u.pathname.split('/');
  if(u.origin!=='https://github.com'||`${parts[1]}/${parts[2]}`.toLowerCase()!==repo.toLowerCase()||parts[3]!=='pull'||!/^\d+$/.test(parts[4])||parts.length!==5||seen.has(u.href))throw Error('Invalid reviewed PR URL.');
  seen.add(u.href);
  if(!VERDICTS.includes(r.verdict))throw Error('Invalid review verdict.');
  let reviewUrl=null;
  try{const v=new URL(r.reviewUrl);if(v.origin==='https://github.com'&&v.pathname.startsWith(`/${parts[1]}/${parts[2]}/pull/${parts[4]}`))reviewUrl=v.href;}catch{}
  const head=/^[0-9a-f]{7,40}$/i.test(String(r.head||''))?String(r.head).toLowerCase():null;
  const skills=Array.isArray(r.skills)?[...new Set(r.skills.map(s=>String(s).trim()).filter(s=>/^[\w.@/:-]{1,80}$/.test(s)))].slice(0,12):[];
  return {url:u.href,number:Number(parts[4]),head,recommendation:RECOMMENDATIONS.includes(r.recommendation)?r.recommendation:derived(r.verdict),verdict:r.verdict,summary:String(r.summary||'').slice(0,1200),comment:String(r.comment||'').slice(0,8000),reviewUrl,skills};
 })};
}
