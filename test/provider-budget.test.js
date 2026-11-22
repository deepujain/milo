import test from 'node:test';
import assert from 'node:assert/strict';
import {cursorQuota,readCursorQuota,codexQuota,codexUsage} from '../lib/provider-quota.js';
import {providerBudgetCards} from '../public/provider-budget.js';
import {quotaProtection} from '../public/quota-policy.js';
const now=Date.parse('2026-11-22T12:00:00Z'),end=Date.parse('2026-12-01T00:00:00Z');
test('Cursor dollars, included capacity and on-demand limits stay separate',()=>{
 const o=cursorQuota({billingCycleEnd:String(end),planUsage:{includedSpend:8200,limit:10000},spendLimitUsage:{individualUsed:123,individualLimit:5000}},now);
 assert.equal(o.remainingPercent,18);assert.equal(o.used,82);assert.equal(o.budget,100);assert.equal(o.resetsAt,new Date(end).toISOString());
 assert.deepEqual(o.onDemand,{used:1.23,budget:50,unit:'USD'});
 assert.equal(quotaProtection({settings:{},quotaBudget:{cursor:{observation:o}}},'cursor',now).active,true);
});
test('unknown, zero and expired Cursor quotas are distinct',()=>{
 const o=cursorQuota({planUsage:{totalPercentUsed:101}},now);
 assert.equal(o.remainingPercent,0);assert.equal(o.budget,null);assert.equal(o.used,null);
 for(const p of [{},{planUsage:{limit:0}},{billingCycleEnd:String(now-1),planUsage:{totalPercentUsed:100}}])assert.equal(cursorQuota(p,now).remainingPercent,null);
 assert.equal(cursorQuota({planUsage:{totalPercentUsed:0}},now).remainingPercent,100);
});
test('enterprise reads only this member; team limits never become personal capacity',async()=>{
 const replies={GetCurrentPeriodUsage:{},GetMe:{isEnterpriseUser:true,teamId:123,userId:'private-user'},GetMonthlyBillingCycle:{startDateEpochMillis:String(end-30*86400000),endDateEpochMillis:String(end)},GetAggregatedUsageEvents:{totalCostCents:500006.045095}},calls=[];
 const o=await readCursorQuota({now,getToken:async()=>'private-token',fetcher:async(url,opts)=>{
  assert.equal(new URL(url).origin,'https://api2.cursor.sh');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer private-token');
  const method=url.split('/').at(-1);calls.push(method);if(method==='GetAggregatedUsageEvents')assert.deepEqual(JSON.parse(opts.body),{teamId:123,userId:'private-user',startDate:String(end-30*86400000),endDate:String(now)});
  return {ok:true,json:async()=>replies[method]};
 }});
 assert.deepEqual(calls,Object.keys(replies));assert.equal(o.used,5000.06045095);assert.equal(o.budget,null);assert.equal(o.remainingPercent,null);
 assert.doesNotMatch(JSON.stringify(o),/private-user|private-token|teamId/);
});
test('Cursor failures expose no credentials or raw errors',async()=>{
 for(const fetcher of [async()=>({ok:false,status:401}),async()=>{throw Error('private-token');}]){
  const o=await readCursorQuota({now,getToken:async()=>'private-token',fetcher});assert.equal(o.remainingPercent,null);assert.doesNotMatch(JSON.stringify(o),/private-token/);
 }
 let called=false;assert.equal((await readCursorQuota({now,getToken:async()=>null,fetcher:async()=>{called=true;}})).remainingPercent,null);assert.equal(called,false);
});
test('Codex preserves both quota windows and uses the tightest',()=>{
 const o=codexQuota({rateLimits:{primary:{usedPercent:10,windowDurationMins:300},secondary:{usedPercent:95,windowDurationMins:10080}}},now);
 assert.equal(o.windows.length,2);assert.equal(o.remainingPercent,5);assert.equal(o.budget,100);assert.equal(o.unit,'percent');
});
test('Orbit cards distinguish unknown, stale and verified capacity and escape provider text',()=>{
 const unknown=providerBudgetCards({providers:{cursor:{observation:{used:5000,unit:'USD',remainingPercent:null,at:new Date(now).toISOString(),message:'Budget <unknown>'}}}},now);
 assert.match(unknown,/\$5,000/);assert.match(unknown,/Not reported/);assert.match(unknown,/Budget &lt;unknown&gt;/);assert.doesNotMatch(unknown,/>0%/);
 const snapshot={settings:{threshold:20},providers:{codex:{observation:codexQuota({rateLimits:{primary:{usedPercent:85}}},now)}}};
 assert.match(providerBudgetCards(snapshot,now),/15%/);assert.match(providerBudgetCards(snapshot,now),/pc-ringbox/);
 const stale=providerBudgetCards(snapshot,now+11*60000);assert.match(stale,/stale; refresh/);assert.doesNotMatch(stale,/Live allowance/);
});

test('Codex monthly token activity excludes earlier months and cannot imply an allowance',()=>{
 const usage=codexUsage({dailyUsageBuckets:[{startDate:'2026-10-31',tokens:999},{startDate:'2026-11-01',tokens:20},{startDate:'2026-11-22',tokens:30},{startDate:'2026-11-23',tokens:999}]},now);
 assert.deepEqual(usage,{tokens:50,from:'2026-11-01',through:'2026-11-22'});assert.equal(codexUsage({},now),null);
 assert.match(providerBudgetCards({providers:{codex:{observation:{at:new Date(now).toISOString(),remainingPercent:null,accountUsage:usage}}}},now),/Account tokens this calendar month/);
});
