import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {codexRuntime} from './agent-runtime.js';

const unavailable=(message,now=Date.now())=>({source:'unavailable',at:new Date(now).toISOString(),remainingPercent:null,windows:[],message});
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
function quotaWindow({label,usedPercent,budget=null,used=null,unit='percent',resetsAt=null,windowMinutes=null}){
 return {label,usedPercent,remainingPercent:Math.max(0,100-usedPercent),budget,used,unit,resetsAt,windowMinutes};
}
function observation(source,windows,now){
 const tightest=windows.reduce((a,b)=>b.remainingPercent<a.remainingPercent?b:a);
 return {source,at:new Date(now).toISOString(),...tightest,windows};
}
export function codexQuota(result,now=Date.now()){
 const bucket=result?.rateLimitsByLimitId?.codex||result?.rateLimits;
 const windows=Object.entries({primary:bucket?.primary,secondary:bucket?.secondary}).filter(([,w])=>number(w?.usedPercent)&&w.usedPercent<=100&&(!w.resetsAt||w.resetsAt*1000>now)).map(([label,w])=>quotaWindow({label:label==='primary'?'Primary allowance':'Secondary allowance',usedPercent:w.usedPercent,budget:100,used:w.usedPercent,windowMinutes:w.windowDurationMins||null,resetsAt:w.resetsAt?new Date(w.resetsAt*1000).toISOString():null}));
 if(!windows.length)return unavailable('Codex did not report an account allowance for this sign-in. API or gateway budgets must be checked with their billing administrator.',now);
 return observation('codex',windows,now);
}
// Cursor's installed CLI uses these DashboardService reads for its /usage view.
// This is an internal provider API: fail visibly if its contract or authentication changes.
export function cursorQuota(result,now=Date.now()){
 const p=result?.planUsage,end=Number(result?.billingCycleEnd),resetsAt=Number.isFinite(end)&&end>0?new Date(end).toISOString():null;
 if(resetsAt&&end<=now)return unavailable('Cursor returned an expired billing period.',now);
 const used=number(p?.includedSpend)?p.includedSpend:null,budget=number(p?.limit)&&p.limit>0?p.limit:null;
 const usedPercent=number(p?.totalPercentUsed)?p.totalPercentUsed:used!==null&&budget!==null?used/budget*100:null;
 if(usedPercent===null)return unavailable('Cursor did not report an included allowance for this plan. Check the Cursor usage dashboard.',now);
 const windows=[quotaWindow({label:'Included allowance',usedPercent,budget:budget===null?null:budget/100,used:used===null?null:used/100,unit:'USD',resetsAt})];
 const out=observation('cursor',windows,now),d=result.spendLimitUsage;
 if(number(d?.individualUsed))out.onDemand={used:d.individualUsed/100,budget:number(d.individualLimit)?d.individualLimit/100:null,unit:'USD'};
 return out;
}
export async function cursorAccessToken(){
 // Use only Cursor's existing credential store; never persist or return credentials to the UI.
 if(process.platform==='darwin'&&process.env.AGENT_CLI_CREDENTIAL_STORE!=='file'){
  try{return (await promisify(execFile)('/usr/bin/security',['find-generic-password','-a','cursor-user','-s','cursor-access-token','-w'],{timeout:3000,maxBuffer:16384})).stdout.trim();}catch{}
 }
 try{const auth=JSON.parse(await readFile(join(homedir(),'.cursor','auth.json'),'utf8'));return auth.accessToken||null;}catch{return null;}
}
export async function readCursorQuota({getToken=cursorAccessToken,fetcher=fetch,now=Date.now()}={}){
 const token=await getToken();
 if(!token)return unavailable('Cursor usage access is unavailable. Sign in to Cursor CLI or check the Cursor usage dashboard.',now);
 try{
  const read=async(method,body={})=>{
   const response=await fetcher('https://api2.cursor.sh/aiserver.v1.DashboardService/'+method,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw Error('Provider usage request failed');
   return response.json();
  };
  const result=await read('GetCurrentPeriodUsage');
  if(result.planUsage)return cursorQuota(result,now);
  // Enterprise has no included-allowance meter. The CLI reads this member's cycle spend instead.
  const me=await read('GetMe');
  if(!me.isEnterpriseUser||!me.teamId||!me.userId)return unavailable('Cursor does not expose allowance details for this plan. Check the usage dashboard.',now);
  const cycle=await read('GetMonthlyBillingCycle'),start=Number(cycle.startDateEpochMillis),end=Number(cycle.endDateEpochMillis);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>now||end<=now)return unavailable('Cursor returned no current billing period.',now);
  const spend=await read('GetAggregatedUsageEvents',{teamId:me.teamId,userId:me.userId,startDate:String(start),endDate:String(Math.min(now,end))});
  if(!number(spend.totalCostCents))return unavailable('Cursor did not return account spending.',now);
  return {source:'cursor',at:new Date(now).toISOString(),remainingPercent:null,windows:[],budget:null,used:spend.totalCostCents/100,unit:'USD',periodStart:new Date(start).toISOString(),resetsAt:new Date(end).toISOString(),message:'Personal budget is not exposed for this enterprise account. Account spend cannot determine remaining allowance.'};
 }catch{return unavailable('Cursor usage check could not connect. Try again or check the Cursor usage dashboard.',now);}
}
export function codexUsage(result,now=Date.now()){
 if(!Array.isArray(result?.dailyUsageBuckets))return null;
 const from=new Date(now).toISOString().slice(0,7)+'-01',today=new Date(now).toISOString().slice(0,10);
 const buckets=result.dailyUsageBuckets.filter(b=>/^\d{4}-\d{2}-\d{2}$/.test(b.startDate)&&b.startDate>=from&&b.startDate<=today&&number(b.tokens));
 return {tokens:buckets.reduce((n,b)=>n+b.tokens,0),from,through:today};
}
// Read account limits over local stdio RPC. No thread, model turn, login or credit mutation is started.
export async function readCodexQuota({runtime=codexRuntime,spawnProcess=spawn,timeout=12000}={}){
 const r=await runtime();
 return new Promise((resolve,reject)=>{
  const child=spawnProcess(r.binary,['app-server'],{env:r.env,stdio:['pipe','pipe','pipe']});
  let buffer='',settled=false,limits,usage,limitsDone=false,usageDone=false;
  const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);child.stdin.end();child.kill('SIGTERM');error?reject(error):resolve({...codexQuota(value),accountUsage:codexUsage(usage)});};
  const timer=setTimeout(()=>finish(limitsDone?null:Error('Codex quota check timed out.'),limits),timeout);
  const send=value=>child.stdin.write(JSON.stringify(value)+'\n');
  child.once('error',e=>finish(e));child.once('close',()=>{if(!settled)finish(Error('Codex quota check ended without a response.'));});
  child.stdin.on('error',e=>finish(e));child.stderr.on('data',()=>{});
  child.stdout.on('data',chunk=>{buffer+=chunk.toString();const lines=buffer.split('\n');buffer=lines.pop();for(const raw of lines){let m;try{m=JSON.parse(raw);}catch{continue;}
   if(m.id===0){if(m.error){finish(Error('Codex quota check could not initialize.'));return;}send({method:'initialized'});send({method:'account/rateLimits/read',id:1});send({method:'account/usage/read',id:2});}
   if(m.id===1){limits=m.result;limitsDone=true;}
   if(m.id===2){usage=m.result;usageDone=true;}
   if(limitsDone&&usageDone){finish(null,limits);return;}
  }});
  send({method:'initialize',id:0,params:{clientInfo:{name:'starfighter',title:'Starfighter',version:'0.1.0'}}});
 });
}
