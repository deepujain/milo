/* Each push's review-gate verdict, round by round: its blocking findings, which came back from an earlier push, and which
   land on text the push before it added. Read in order they show whether repairs converge or each writes the next findings. */
import {specialistOutputs} from './ci-evidence.js';
import {touchedLines} from './goal.js';

const SEVERE=/^(?:p[01]|critical|high|blocking)$/i;
const runId=url=>/\/actions\/runs\/(\d+)/.exec(url||'')?.[1]||null;
const words=t=>new Set(String(t||'').toLowerCase().match(/[a-z0-9]{4,}/g)||[]);
// Two findings are the same one when one reviewer raised them on the same file in mostly the same words.
const sameFinding=(a,b)=>{if(a.interest!==b.interest||a.path!==b.path)return false;const x=words(a.title),y=words(b.title);if(!x.size||!y.size)return false;
 let n=0;for(const w of x)if(y.has(w))n++;return n/Math.min(x.size,y.size)>=.5;};
const onAdded=(f,touched)=>Boolean(touched&&f.path&&Object.hasOwn(touched,f.path)&&(!f.line||!touched[f.path]||touched[f.path].some(([a,b])=>f.line>=a-2&&f.line<=b+2)));

// kind: again (an earlier push had it), last (on text the push before added), or new.
export function classifyRounds(rounds){
 const seen=[];
 return rounds.map(({touched,...r})=>{
  const findings=(r.findings||[]).map(f=>({...f,kind:seen.some(s=>sameFinding(s,f))?'again':onAdded(f,touched)?'last':'new'}));
  seen.push(...(r.findings||[]));
  return {...r,findings};
 });
}

const compares=new Map();
async function added(repo,from,to,gh){
 const key=`${repo}:${from}...${to}`;
 if(!compares.has(key))compares.set(key,gh(['api',`repos/${repo}/compare/${from}...${to}`,'--jq','[.files[]?|{filename,patch}]']).then(t=>touchedLines(JSON.parse(t))).catch(e=>{compares.delete(key);throw e;}));
 return compares.get(key).catch(()=>null);
}

// data: the PR's push history from fetchLaps. A push GitHub delivered late keeps its place, marked late.
export async function roundFindings(pr,gh,data){
 const base=`repos/${pr.repo}`,laps=(data?.laps||[]).filter(l=>l.oid);
 const rounds=await Promise.all(laps.map(async(l,i)=>{
  const id=runId((l.spans?.advisor||[]).at(-1)?.url);if(!id)return null;
  let run;try{run=JSON.parse(await gh(['api',`${base}/actions/runs/${id}`]));}catch{return null;}
  const url=run.html_url||`https://github.com/${pr.repo}/actions/runs/${id}`,at=l.at,oid=l.oid,late=Boolean(l.late);
  if(run.status!=='completed')return {oid,at,url,late,state:'running',findings:[]};
  const outputs=await specialistOutputs(base,{id,attempt:run.run_attempt},gh).catch(()=>null);
  const findings=Object.entries(outputs||{}).flatMap(([interest,o])=>(o.findings||[]).filter(f=>SEVERE.test(f.severity)).map(f=>({interest,...f})));
  const passed=run.conclusion==='success';
  return {oid,at,url,late,attempt:run.run_attempt||1,state:passed?'passed':findings.length?'failed':'incomplete',findings,touched:i?await added(pr.repo,laps[i-1].oid,oid,gh):null};
 }));
 return {rounds:classifyRounds(rounds.filter(Boolean))};
}
