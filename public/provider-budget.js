import {gauge,compact,esc} from 'orbit/charts';

const money=v=>new Intl.NumberFormat(undefined,{style:'currency',currency:'USD',maximumFractionDigits:2}).format(v);
const date=v=>new Date(v).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const amount=(v,unit)=>Number.isFinite(v)?unit==='USD'?money(v):`${Math.round(v*10)/10}%`:'Unknown';
export function providerBudgetCards(quota,now=Date.now()){
 const details=[];
 const rows=['codex','cursor'].map(id=>{
  const provider=quota?.providers?.[id],o=provider?.observation,name=id==='codex'?'Codex':'Cursor';
  const fresh=o&&Number.isFinite(Date.parse(o.at))&&now-Date.parse(o.at)<10*60000&&(!o.resetsAt||Date.parse(o.resetsAt)>now);
  const known=fresh&&Number.isFinite(o.remainingPercent);
  const used=Number.isFinite(o?.used)?amount(o.used,o.unit):o?.accountUsage?`${compact(o.accountUsage.tokens)} tokens`:'Unknown';
  const period=o?.windowMinutes?`${o.windowMinutes>=1440?`${Math.round(o.windowMinutes/1440)} day`:`${Math.round(o.windowMinutes/60*10)/10} hour`} window`:o?.accountUsage&&!Number.isFinite(o?.used)?'This month · UTC':'This billing period';
  const status=provider?.active?'Priority only':!fresh&&o?'Stale reading':known?'Live allowance':'Limit unavailable';
  const chart=known?`<div class="provider-budget-chart">${gauge({value:o.remainingPercent/100,label:'',caption:''})}</div>`:'';
  details.push(`<div><strong>${name}</strong><p>${esc(o?.message||'Provider-reported account allowance.')}${o?.at?` Checked ${esc(new Date(o.at).toLocaleString())}.`:''}${!fresh&&o?' Stale; refresh to check capacity.':''}${provider?.active?` ${esc(provider.reason||'')} Held until ${esc(date(provider.until))}.`:''}</p>${(o?.windows||[]).map(w=>`<p>${esc(w.label)}: ${amount(w.used,w.unit)} used of ${amount(w.budget,w.unit)}${w.resetsAt?` · resets ${esc(date(w.resetsAt))}`:''}.</p>`).join('')}${o?.onDemand?`<p>On-demand: ${amount(o.onDemand.used,'USD')} used · ${amount(o.onDemand.budget,'USD')} limit.</p>`:''}</div>`);
  return `<div class="provider-budget" data-provider-budget="${id}"><div class="provider-budget-name"><h3>${name}</h3><small>${o?.resetsAt?`Resets ${esc(date(o.resetsAt))}`:'Account-wide'}</small></div><dl><div><dt>Used</dt><dd>${esc(used)}</dd><small>${period}</small></div><div><dt>Budget</dt><dd>${amount(o?.budget,o?.unit)}</dd></div><div><dt>Remaining</dt><dd>${known?`${Math.round(o.remainingPercent*10)/10}%`:'Unknown'}</dd></div></dl><div class="provider-budget-status">${chart}<span class="fx-chip">${status}</span></div></div>`;
 }).join('');
 return `<section class="panel provider-budgets" aria-label="Provider budgets"><header class="panel-head"><div><h2>Account usage</h2><small>All projects · provider billing periods</small></div><button type="button" class="button ghost small" data-do="quotaRefresh">Refresh allowances</button></header><div class="provider-budget-rows">${rows}</div><footer><details><summary>Usage details</summary><div class="provider-budget-details">${details.join('')}<p>Unknown limits cannot trigger low-budget protection. Token activity and estimated run costs do not determine remaining allowance.</p></div></details><a href="/?page=settings#settings-quota">Priority settings</a></footer></section>`;
}
