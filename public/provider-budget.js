import {gauge,headline,compact,esc} from 'orbit/charts';

const money=v=>new Intl.NumberFormat(undefined,{style:'currency',currency:'USD',maximumFractionDigits:2}).format(v);
const date=v=>new Date(v).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const amount=(v,unit)=>Number.isFinite(v)?unit==='USD'?money(v):`${Math.round(v*10)/10}%`:'Unavailable';
export function providerBudgetCards(quota,now=Date.now()){
 const cards=['codex','cursor'].map(id=>{
  const provider=quota?.providers?.[id],o=provider?.observation;
  const fresh=o&&Number.isFinite(Date.parse(o.at))&&now-Date.parse(o.at)<10*60000&&(!o.resetsAt||Date.parse(o.resetsAt)>now);
  const known=fresh&&Number.isFinite(o.remainingPercent);
  const windows=(o?.windows||[]).filter(w=>!w.resetsAt||Date.parse(w.resetsAt)>now);
  const chart=known?gauge({value:o.remainingPercent/100,label:`${Math.round(o.remainingPercent*10)/10}%`,caption:'remaining · tightest window'}):headline({value:Number.isFinite(o?.used)?money(o.used):o?.accountUsage?compact(o.accountUsage.tokens):'Unavailable',caption:Number.isFinite(o?.used)?'Account spend this billing period':o?.accountUsage?'Account tokens this calendar month (UTC)':'Account allowance'});
  return `<section class="fx-card provider-budget" data-provider-budget="${id}"><header><h3>${id==='codex'?'Codex':'Cursor'}</h3><span class="fx-chip">${provider?.active?'Priority projects only':known?'Live allowance':'Allowance unknown'}</span></header>
   <div class="provider-budget-chart">${chart}</div>
   ${windows.length?windows.map(w=>`<div class="provider-budget-window"><strong>${esc(w.label)}</strong><dl><div><dt>Budget</dt><dd>${amount(w.budget,w.unit)}</dd></div><div><dt>Used</dt><dd>${amount(w.used,w.unit)}</dd></div><div><dt>Remaining</dt><dd>${Math.round(w.remainingPercent*10)/10}%</dd></div></dl><small>${w.windowMinutes?`${esc(w.windowMinutes)} minute window · `:''}${w.resetsAt?`Resets ${esc(date(w.resetsAt))}`:'Reset not reported'}</small></div>`).join(''):`<dl><div><dt>Budget</dt><dd>Not reported</dd></div><div><dt>Used</dt><dd>${o?.accountUsage?`${esc(compact(o.accountUsage.tokens))} tokens`:amount(o?.used,o?.unit)}</dd></div><div><dt>Remaining</dt><dd>Unknown</dd></div></dl>`}
   ${o?.accountUsage?`<p class="fx-caption">${esc(compact(o.accountUsage.tokens))} account tokens · ${esc(o.accountUsage.from)} to ${esc(o.accountUsage.through)} (UTC). Token activity does not determine remaining allowance.</p>`:''}
   ${o?.onDemand?`<p class="fx-caption">On-demand: ${amount(o.onDemand.used,'USD')} used · ${o.onDemand.budget===null?'limit not reported':`${money(o.onDemand.budget)} limit`}</p>`:''}
   ${o?.resetsAt&&!windows.length?`<p class="fx-caption">Billing reset ${esc(date(o.resetsAt))}</p>`:''}
   <p class="fx-caption">${esc(o?.message||'Provider-reported allowance across this account.')} ${o?.at?`${fresh?'Checked':'Last reading'} ${esc(date(o.at))}${fresh?'':' · stale; refresh to check capacity'}.`:''}</p>
   <p class="fx-caption">${provider?.active?`${esc(provider.reason)} Held until ${esc(date(provider.until))}.`:known?`Priority protection activates at ${quota.settings?.threshold??20}% remaining.`:'Automatic low-budget detection needs a reported allowance. You can enable priority-only mode in Settings.'}</p>
  </section>`;
 }).join('');
 return `<section class="provider-budgets" aria-label="Provider budgets"><header class="panel-head"><div><h2>Provider budgets</h2><small>Account-wide · independent of project and date filters</small></div><button type="button" class="button ghost small" data-do="quotaRefresh">Refresh allowances</button></header><div class="provider-budget-grid">${cards}</div><p class="hint">Provider account usage is separate from Warp Speed’s estimated run costs below. Priority projects are configured in <a href="/?page=settings#settings-quota">Settings</a>.</p></section>`;
}
