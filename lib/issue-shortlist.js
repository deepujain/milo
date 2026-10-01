export function parseShortlist(text,repo){
 const blocks=[...String(text).matchAll(/```pulsar-issues\s*\n([\s\S]*?)```/g)];
 if(!blocks.length)return null;
 const data=JSON.parse(blocks.at(-1)[1]);
 if(!Array.isArray(data.issues)||data.issues.length>50)throw Error('Invalid issue shortlist.');
 const seen=new Set();
 const accessFailure=/blocked before|authentication failed|authenticated GitHub access failed|token is invalid|zero issues were checked/i.test(data.summary||'');
 const accessGaps=(Array.isArray(data.accessGaps)?data.accessGaps:[]).slice(0,6).map(g=>({what:String(g?.what||'').slice(0,160),reason:String(g?.reason||'').slice(0,400),fix:String(g?.fix||'').slice(0,300)})).filter(g=>g.what||g.reason);
 return {error:data.error?String(data.error).slice(0,600):accessFailure?String(data.summary).slice(0,600):null,summary:String(data.summary||'').slice(0,600),accessGaps,issues:data.issues.map(i=>{
  const u=new URL(i.url);const parts=u.pathname.split('/');
  if(u.origin!=='https://github.com'||`${parts[1]}/${parts[2]}`.toLowerCase()!==repo.toLowerCase()||parts[3]!=='issues'||!/^\d+$/.test(parts[4])||parts.length!==5||u.search||u.hash||seen.has(i.url))throw Error('Invalid shortlisted issue URL.');
  seen.add(i.url);
  if(!['ready','blocked','needs-assessment'].includes(i.status))throw Error('Invalid issue readiness.');
  return {url:u.href,number:Number(parts[4]),title:String(i.title||`Issue #${parts[4]}`).slice(0,240),status:i.status,reason:String(i.reason||'').slice(0,1000)};
 })};
}
