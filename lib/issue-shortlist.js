import {TRIAGE_GATES,GATE_RESULTS} from '../public/review-journey.js';
// Gate results decide the verdict: any failed gate rules the issue out, and an unsure gate means Research looks first.
function gated(raw,status){
 if(!raw||typeof raw!=='object')return {status};
 const gates=Object.fromEntries(TRIAGE_GATES.map(([k])=>[k,GATE_RESULTS.includes(raw[k])?raw[k]:null]).filter(([,v])=>v));
 if(!Object.keys(gates).length)return {status};
 const v=Object.values(gates);
 return {status:v.includes('fail')?'blocked':status==='ready'&&(v.includes('unsure')||v.length<TRIAGE_GATES.length)?'needs-assessment':status,gates};
}
export function parseShortlist(text,repo){
 const blocks=[...String(text).matchAll(/```pulsar-issues\s*\n([\s\S]*?)```/g)];
 if(!blocks.length)return null;
 const data=JSON.parse(blocks.at(-1)[1]);
 if(!Array.isArray(data.issues)||data.issues.length>50)throw Error('Invalid issue shortlist.');
 const seen=new Set();
 // Only a run that checked nothing can be an access failure; "blocked before implementation" on a checked issue is a result.
 const accessFailure=!data.issues.length&&/blocked before|authentication failed|authenticated GitHub access failed|token is invalid|zero issues were checked/i.test(data.summary||'');
 const accessGaps=(Array.isArray(data.accessGaps)?data.accessGaps:[]).slice(0,6).map(g=>({what:String(g?.what||'').slice(0,160),reason:String(g?.reason||'').slice(0,400),fix:String(g?.fix||'').slice(0,300)})).filter(g=>g.what||g.reason);
 return {error:data.error?String(data.error).slice(0,600):accessFailure?String(data.summary).slice(0,600):null,summary:String(data.summary||'').slice(0,600),accessGaps,skills:(Array.isArray(data.skills)?data.skills:[]).slice(0,20).map(x=>String(x).slice(0,80)).filter(x=>/^[\w.-]+$/.test(x)),issues:data.issues.map(i=>{
  const u=new URL(i.url);const parts=u.pathname.split('/');
  if(u.origin!=='https://github.com'||`${parts[1]}/${parts[2]}`.toLowerCase()!==repo.toLowerCase()||parts[3]!=='issues'||!/^\d+$/.test(parts[4])||parts.length!==5||u.search||u.hash||seen.has(i.url))throw Error('Invalid shortlisted issue URL.');
  seen.add(i.url);
  if(!['ready','blocked','needs-assessment'].includes(i.status))throw Error('Invalid issue readiness.');
  const list=(v,n)=>(Array.isArray(v)?v:[]).map(x=>String(x||'').trim().replace(/^(?:\d+[.)]|[-*•])\s+/,'').slice(0,300)).filter(Boolean).slice(0,n);
  const b=i.brief&&typeof i.brief==='object'?{explain:String(i.brief.explain||'').slice(0,1500),checklist:list(i.brief.checklist,12),questions:list(i.brief.questions,8)}:null;
  const g=gated(i.gates,i.status);
  return {url:u.href,number:Number(parts[4]),title:String(i.title||`Issue #${parts[4]}`).slice(0,240),status:g.status,...(g.gates?{gates:g.gates}:{}),reason:String(i.reason||'').slice(0,1000),...(b&&(b.explain||b.checklist.length)?{brief:b}:{})};
 })};
}
