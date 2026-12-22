// SPDX-License-Identifier: Apache-2.0
import {mergeTracker} from './alerts.js';

const el=id=>document.getElementById(id);
let tracker=mergeTracker(),busy=false,registration;
const message=text=>{el('message').textContent=text;};
async function request(path,headers){
 const response=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(15000),
  ...(headers?{method:'POST',headers:{'X-Milo-Action':'1',...headers}}:{})});
 if(response.status===401){
  unpair();
  throw Error(path==='/pair'?'Check the pairing code.':'Pair this phone to continue.');
 }
 if(!response.ok)throw Error('Could not reach Milo. Check your private connection.');
 return response.json();
}
function unpair(){
 el('dashboard').hidden=el('disconnect').hidden=true;
 el('pair').hidden=false;
 el('prs').replaceChildren();
 el('merged').replaceChildren();
 tracker=mergeTracker();
}
function rows(id,items){
 const list=items.map(item=>{
  const li=document.createElement('li'),title=document.createElement('b'),detail=document.createElement('span');
  title.textContent=item.repo+' #'+item.number;
  detail.textContent=item.status||new Date(item.at).toLocaleDateString();
  li.append(title,detail);
  return li;
 });
 el(id).replaceChildren(...(list.length?list:['None yet']));
}
const alertsOn=()=>registration&&Notification.permission==='granted'&&localStorage.miloAlerts==='on';
function alertButton(){
 el('notify').textContent=alertsOn()?'Turn off merge alerts':'Enable merge alerts';
 el('notify').disabled=!registration;
}
async function setupAlerts(){
 if('serviceWorker' in navigator&&'Notification' in window){
  await navigator.serviceWorker.register('/sw.js');
  registration=await navigator.serviceWorker.ready;
  alertButton();
 }else el('notice').textContent='Try adding Milo to your Home Screen for alerts.';
}
el('notify').onclick=async()=>{
 if(alertsOn())localStorage.removeItem('miloAlerts');
 else if(await Notification.requestPermission()==='granted')localStorage.miloAlerts='on';
 else el('notice').textContent='Allow notifications in your browser settings.';
 alertButton();
};
async function refresh(action,headers={}){
 if(busy)return;
 busy=true;
 el('repairs').disabled=el('pause').disabled=true;
 try{
  if(action)await request(action,headers);
  if(action==='/disconnect'){
   unpair();
   return message('Signed out.');
  }
  const {automation:a,active,open,merged}=await request('/status');
  el('pair').hidden=true;
  el('dashboard').hidden=el('disconnect').hidden=false;
  el('agents').textContent=active;
  el('open').textContent=open.length;
  el('ready').textContent=open.filter(pr=>pr.status==='Ready for review').length;
  const enabled=[a.contributions&&'New PRs',a.repairs&&'Repairs',a.shepherd&&a.repairs&&'Shepherd',a.rsi&&'RSI'].filter(Boolean);
  el('mode').textContent=a.monitorOnly?'Monitor Only · Agents paused':enabled.join(' · ')||'No automation enabled';
  el('pause').disabled=a.monitorOnly;
  el('repairs').disabled=!a.monitorOnly&&a.repairs&&a.shepherd&&!a.contributions&&!a.rsi;
  rows('prs',open);
  rows('merged',merged.slice(0,5));
  message('Last updated '+new Date().toLocaleTimeString());
  const fresh=tracker(merged);
  if(fresh.length&&alertsOn()){
   const first=fresh[0];
   registration.showNotification(fresh.length===1?'PR merged':fresh.length+' PRs merged',{
    body:first.repo+' #'+first.number,tag:first.repo+'-'+first.number,icon:'/icon.svg'
   }).catch(()=>{el('notice').textContent='Check your notification settings.';});
  }
 }catch(error){
  message(error.name==='Error'?error.message:'Disconnected. Displayed data may be stale.');
 }finally{busy=false;}
}
el('pair').onsubmit=event=>{
 event.preventDefault();
 const code=el('code').value.trim();
 el('code').value='';
 refresh('/pair',{'X-Milo-Code':code});
};
el('pause').onclick=()=>{
 if(confirm('Stop all local agents now? GitHub monitoring will continue.'))refresh('/pause');
};
el('repairs').onclick=()=>{
 if(confirm('Enable Shepherd and repairs on this machine? New PRs and RSI will stop. Existing project rules still apply.'))refresh('/repairs');
};
el('disconnect').onclick=()=>refresh('/disconnect');
setupAlerts().catch(()=>{el('notice').textContent='Alerts unavailable in this browser.';});
refresh();
setInterval(()=>{if(el('pair').hidden)refresh();},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&el('pair').hidden)refresh();});
