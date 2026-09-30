import {modelGroups} from './model-catalog.js';
// Icons adapted from Lucide (ISC). See lucide-LICENSE.txt.
import {journeySteps,prRunActivity,runReport,isCommandEntry,stripStage} from './run-progress.js';
import {localInMotion,orderLive,idleSince,idleSpan} from './live-journey.js';
import {prSignals,nextAction,reviewActivity,currentPRStatus,projectChecks} from './pr-status.js';
// Loaded lazily so an older local server that cannot serve it still renders every other page.
let receiptLib=null;
import('./receipt.js').then(m=>{receiptLib=m;if(ui.page==='workspace'&&ui.tab==='receipt')render();},()=>{receiptLib=false;if(ui.page==='workspace'&&ui.tab==='receipt')render();});
/* ───────────────────────── Primitives ───────────────────────── */

const ICONS={
 grid:'<rect width="7" height="7" x="3" y="3" rx="1.5"/><rect width="7" height="7" x="14" y="3" rx="1.5"/><rect width="7" height="7" x="14" y="14" rx="1.5"/><rect width="7" height="7" x="3" y="14" rx="1.5"/>',
 workspace:'<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/>',
 pr:'<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M6 9v12"/>',
 merge:'<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>',
 activity:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
 book:'<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
 help:'<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
 settings:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
 moon:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
 type:'<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
 search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
 plus:'<path d="M5 12h14"/><path d="M12 5v14"/>',
 x:'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
 check:'<path d="M20 6 9 17l-5-5"/>',
 right:'<path d="m9 18 6-6-6-6"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 left:'<path d="m15 18-6-6 6-6"/>',
 up:'<path d="m18 15-6-6-6 6"/>',
 external:'<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
 refresh:'<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
 play:'<polygon points="6 3 20 12 6 21 6 3"/>',
 stop:'<rect width="14" height="14" x="5" y="5" rx="2"/>',
 wrench:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
 loop:'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
 zap:'<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
 link:'<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
 eye:'<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
 bulb:'<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
 message:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M13 8H7"/><path d="M17 12H7"/>',
 scan:'<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/><path d="m16 16-1.9-1.9"/>',
 rocket:'<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
 cap:'<path d="M21.42 10.92a1 1 0 0 0-.02-1.84L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.83l8.57 3.91a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
 github:'<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/>',
 back:'<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
 arrow:'<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
 alert:'<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
 clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
 gem:'<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>',
 folder:'<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
 copy:'<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
 sparkles:'<path d="M9.94 14.5A2 2 0 0 0 8.5 13.06L2.36 11.48a.5.5 0 0 1 0-.96L8.5 8.94A2 2 0 0 0 9.94 7.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 7.5A2 2 0 0 0 15.5 8.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 13.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/>',
 terminal:'<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
 shield:'<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
 layers:'<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
 user:'<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
 inbox:'<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
 file:'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 13H8"/><path d="M16 17H8"/><path d="M16 13h-2"/>',
 receipt:'<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
 record:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
 download:'<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
 share:'<path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
 printer:'<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
 volume:'<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/>',
 volumeOff:'<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>',
 scissors:'<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>'
};
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||ICONS.sparkles}</svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plural=(n,word,many=word+'s')=>`${n} ${n===1?word:many}`;
const app=document.querySelector('#app'),modal=document.querySelector('#modal');
const reducedMotion=()=>state.settings?.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;

function relative(value){
 if(!value)return 'never';
 const seconds=Math.max(0,Math.floor((Date.now()-new Date(value))/1000));
 return seconds<60?'just now':seconds<3600?`${Math.floor(seconds/60)}m ago`:seconds<86400?`${Math.floor(seconds/3600)}h ago`:seconds<86400*7?`${Math.floor(seconds/86400)}d ago`:new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'});
}
function exactTime(value){return value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Time unavailable';}
function duration(start,end){
 if(!start)return '';
 const s=Math.max(0,Math.round((new Date(end||Date.now())-new Date(start))/1000));
 return s<60?`${s}s`:s<3600?`${Math.floor(s/60)}m ${s%60}s`:`${Math.floor(s/3600)}h ${Math.floor(s%3600/60)}m`;
}
function dayLabel(value){
 const d=new Date(value),today=new Date();const start=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();
 const diff=(start(today)-start(d))/86400000;
 return diff===0?'Today':diff===1?'Yesterday':d.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
}

// Gem tones: amethyst = in motion, emerald = done, topaz = needs attention, ruby = broken, sapphire = info.
const TONES={green:'emerald',amber:'topaz',purple:'amethyst',muted:'muted',red:'ruby',blue:'sapphire'};
function badge(text,tone='muted'){return `<span class="badge tone-${TONES[tone]||tone}"><i aria-hidden="true"></i>${esc(text)}</span>`;}
function gemDot(tone,extra=''){return `<span class="gem-dot tone-${TONES[tone]||tone} ${extra}" aria-hidden="true"></span>`;}

/* ───────────────────────── Domain vocabulary ───────────────────────── */

const ACTIONS={
 status:{label:'Fetch status',icon:'scan',desc:'Read live checks, reviews and blockers.',readOnly:true},
 repair:{label:'Repair',icon:'wrench',desc:'Fix review findings, CI failures and conflicts on the selected PRs.'},
 loop:{label:'Loop',icon:'loop',desc:'Review and repair one PR, again and again, until it is clear or blocked.'},
 autopilot:{label:'Autopilot',icon:'zap',desc:'Take one PR through review, repair and checks, and land it only if you allow.'},
 chain:{label:'Chain',icon:'link',desc:'Work through dependent PRs in parent-to-child order.'},
 explain:{label:'Explain',icon:'message',desc:'A plain-language summary of what each PR changes and why it matters.',readOnly:true},
 learn:{label:'Learn',icon:'bulb',desc:'Improve project guidance from PR outcomes. The PRs themselves are not changed.',readOnly:true},
 launch:{label:'Launch',icon:'rocket',desc:'Repair the queue first, then implement eligible issues within each project’s limit.'},
 train:{label:'Train',icon:'cap',desc:'One full Repair → Learn → Launch cycle.'},
 bootstrap:{label:'Add project',icon:'plus',desc:'Read the repository’s policies and set up its project skills.'},
 discover:{label:'Find issues',icon:'search',desc:'Screen open issues for eligible work. Read-only.'},
 review:{label:'Local review',icon:'eye'},deep:{label:'Deep review',icon:'sparkles'},fix:{label:'Local repair',icon:'wrench'}
};
const PR_ACTIONS=['repair','loop','autopilot','chain','explain','status','learn'];
const RUN_STATUS={running:['Running','amethyst'],completed:['Finished','emerald'],failed:['Failed','ruby'],stopped:['Stopped','muted'],interrupted:['Interrupted','topaz'],blocked:['Blocked','topaz'],queued:['Queued','muted'],skipped:['Skipped','muted']};
const runStatus=s=>RUN_STATUS[s]||[String(s||'Unknown'),'muted'];

const projectArtwork={
 'kubernetes-sigs/gateway-api':'https://raw.githubusercontent.com/kubernetes-sigs/gateway-api/main/site/static/images/logo/logo.svg',
 'apache/airflow':'https://apache.org/logos/res/airflow/default.png',
 'apache/hadoop':'https://apache.org/logos/res/hadoop/hadoop.png',
 'apache/spark':'https://apache.org/logos/res/spark/spark.png',
 'apache/superset':'https://apache.org/logos/res/superset/default.png',
 'pytorch/pytorch':'https://raw.githubusercontent.com/pytorch/pytorch/main/docs/source/_static/img/pytorch-logo-flame.svg',
 'openclaw/clawhub':'https://raw.githubusercontent.com/openclaw/clawhub/main/public/og-logo.png',
 'openclaw/openclaw':'https://raw.githubusercontent.com/openclaw/openclaw/main/ui/public/favicon.svg',
 'nousresearch/hermes-agent':'https://raw.githubusercontent.com/NousResearch/hermes-agent/main/website/static/img/logo.png',
 'ukgovernmentbeis/inspect_ai':'https://raw.githubusercontent.com/UKGovernmentBEIS/inspect_ai/main/docs/images/aisi-logo.svg',
 'ukgovernmentbeis/inspect_evals':'https://raw.githubusercontent.com/UKGovernmentBEIS/inspect_evals/HEAD/docs/images/inspect-evals-logo.png',
 'leaflet/leaflet':'https://avatars.githubusercontent.com/u/2854298?v=4',
 'nvidia/skillevaluator':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'nvidia-nemo/switchyard':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'schedmd/slurm':'https://raw.githubusercontent.com/SchedMD/slurm/HEAD/doc/html/slurm_logo.png',
 'meridianlabs-ai/ts-mono':'https://avatars.githubusercontent.com/u/196480008?v=4',
 'meridianlabs-ai/inspect_petri':'https://raw.githubusercontent.com/meridianlabs-ai/inspect_petri/main/docs/images/petri.svg',
 'nvidia-ai-blueprints/aiq':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'nvidia/nemo-agent-toolkit':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'nvidia/megatron-lm':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'nvidia/nemoclaw':'https://raw.githubusercontent.com/NVIDIA/NemoClaw/main/fern/assets/NVIDIA_symbol.svg',
 'nvidia/skillspector':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'ai-cli/ai-pim-utils':'https://avatars.githubusercontent.com/u/1728152?v=4'
};
function hue(text){let h=0;for(const c of String(text))h=(h*31+c.charCodeAt(0))%360;return h;}
function projectLogo(p,size='md'){
 const src=projectArtwork[p.repo.toLowerCase()];
 const fallback=`<span class="logo-fallback" style="--hue:${hue(p.repo)}" ${src?'hidden':''}>${esc(p.name.slice(0,1).toUpperCase())}</span>`;
 return `<span class="logo logo-${size}">${src?`<img class="project-logo" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}${fallback}</span>`;
}
document.addEventListener('error',e=>{if(e.target.matches?.('.project-logo')){e.target.hidden=true;e.target.nextElementSibling.hidden=false;}},true);

/* ───────────────────────── State ───────────────────────── */

let state={projects:[],prs:[],runs:[],batches:[],events:[],settings:{},celebrations:[],capabilities:{}};
let loaded=false,connections={};
const ui={
 page:'projects',projectId:'all',tab:'prs',receiptRange:'today',
 projectSort:localStorage.getItem('pulsar-project-sort')||'merged',
 onboardingOpen:false,onboardingRepository:'',onboardingError:'',onboardingRunId:'',
 prFilter:'open',selectedPRs:[],expandedPR:'',historyLoading:false,historyError:'',
 batch:{command:'repair',mode:'all',ids:new Set(),publish:false,next:true},
 prState:'open',prQuery:'',prNeedsYou:false,prLimit:30,
 activityFilter:'all',activityLimit:25,
 skillDocs:null,skillGroup:'',skillQuery:'',skillDocId:'',skillDoc:null,skillError:'',skillLimit:150,
 settingsNote:''
};
const issueSelections=new Map(),expandedIssueRuns=new Set(),expandedRuns=new Set(),expandedBatchRows=new Set(),journeySelection=new Map();
const detailsState=new Map();
const evidenceCache=new Map();
let modalRender=null;

const project=()=>state.projects.find(p=>p.id===ui.projectId);
const projectByRepo=repo=>state.projects.find(p=>p.repo.toLowerCase()===String(repo||'').toLowerCase());
const projectNameByRepo=repo=>projectByRepo(repo)?.name||String(repo||'').split('/').pop();
const projectPRs=p=>state.prs.filter(pr=>pr.repo.toLowerCase()===p.repo.toLowerCase());
const byUpdated=(a,b)=>String(b.updatedAt||b.observedAt||'').localeCompare(String(a.updatedAt||a.observedAt||''));
const openPRs=p=>projectPRs(p).filter(pr=>pr.state==='OPEN').sort(byUpdated);
const needsYou=pr=>pr.state==='OPEN'&&nextAction(pr).owner==='You';
const activeRun=()=>state.runs.find(r=>r.status==='running');
const activeBatch=()=>(state.batches||[]).find(b=>b.status==='running');
const isBusy=()=>Boolean(activeRun()||activeBatch());
function runAction(run){return run.intent==='explain'?'explain':run.issueTask==='discover'?'discover':run.issueTask==='implement'?'launch':run.action;}
function runRepos(run){if(run.prId){const pr=state.prs.find(p=>p.id===run.prId);return pr?[pr.repo]:[];}return run.scope||[];}
function runScopeName(run){
 if(run.prId){const pr=state.prs.find(p=>p.id===run.prId);return pr?`${projectNameByRepo(pr.repo)} #${pr.number}`:'Pull request';}
 if(run.action==='bootstrap')return String(run.repository||run.command||'').replace('pulsar bootstrap ','').replace('https://github.com/','').replace(/\/$/,'');
 const names=(run.scope||[]).map(projectNameByRepo);
 const prs=run.prIds?.length?` · ${plural(run.prIds.length,'PR')}`:'';
 return (names.length>2?`${names.length} projects`:names.join(', '))+prs;
}
const runTitle=run=>`${ACTIONS[runAction(run)]?.label||run.action} · ${runScopeName(run)}`;

/* ───────────────────────── Data ───────────────────────── */

async function api(path,data){
 if(path==='/api/commands'&&((data?.resumeRunId&&!state.capabilities?.issueRecovery)||(data?.intent==='explain'&&!state.capabilities?.explainPR)))throw new Error('Server update pending. Wait for the active run to finish before restarting Pulsar.');
 const r=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 let json={};try{json=await r.json();}catch{}
 if(!r.ok)throw new Error(json.error||'Something went wrong.');
 return json;
}

// Errors that already existed when the page opened are history, not new failures.
const notified=new Set();let errorsInitialized=false;
function errorKeys(next){
 const keys=[];
 for(const b of next.batches||[])for(const item of b.projects||[])if(item.status==='failed'&&item.reason)keys.push([`b:${b.id}:${item.projectId}:${item.reason}`,`${item.name}: ${item.reason}`]);
 for(const r of next.runs||[])if(r.error&&!r.abandonedAt)keys.push([`r:${r.id}:${r.error}`,r.error]);
 for(const p of next.projects||[])if(p.error)keys.push([`p:${p.id}:${p.error}`,p.error,p.id]);
 return keys;
}
function notifyErrors(next){
 const keys=errorKeys(next);
 if(!errorsInitialized){errorsInitialized=true;keys.forEach(([k])=>notified.add(k));return;}
 const fresh=keys.filter(([k])=>!notified.has(k));
 fresh.forEach(([k])=>notified.add(k));
 const shown=fresh.filter(([,,pid])=>!pid||pid===ui.projectId);
 if(shown.length)toast(shown.length>1?`${shown.length} new problems. ${shown[0][1]}`:shown[0][1],'error');
}

let lastSignature='';
async function load(background=false){
 try{
  const next=await api('/api/state');
  next.batches||=[];
  const signature=JSON.stringify(next);
  if(background&&signature===lastSignature)return;
  lastSignature=signature;
  notifyErrors(next);
  state=next;loaded=true;
  if(background&&document.activeElement?.tagName==='SELECT'&&app.contains(document.activeElement))deferred=true;
  else render();
  if(modal.open&&modalRender)refreshModal();
  celebrateNew();
 }catch{if(!background)toast('The local Pulsar service is unavailable. Reconnect to resume.','error');}
}
let deferred=false;
document.addEventListener('focusout',()=>setTimeout(()=>{if(deferred&&document.activeElement?.tagName!=='SELECT'){deferred=false;render();}},0));

/* ───────────────────────── Routing ───────────────────────── */

const PAGES=['projects','workspace','prs','activity','skills','guide','settings'];
function readRoute(){
 const q=new URLSearchParams(location.search),repo=q.get('project');
 ui.projectId=repo?repo.toLowerCase().replaceAll('/','--'):'all';
 const page=q.get('page');
 ui.page=PAGES.includes(page)?page:repo?'workspace':'projects';
 ui.tab=['issues','live','receipt'].includes(q.get('tab'))?q.get('tab'):['launch','train'].includes(q.get('command'))?'issues':'prs';
 ui.receiptRange=Object.hasOwn(RECEIPT_RANGES,q.get('day'))?q.get('day'):'today';
 ui.skillDocId=q.get('doc')||'';
}
function writeRoute(replace=false){
 const url=new URL(location.href);url.search='';
 if(ui.page!=='projects')url.searchParams.set('page',ui.page);
 const p=project();
 if(p&&['workspace','prs','activity','skills','settings'].includes(ui.page))url.searchParams.set('project',p.repo);
 if(ui.page==='workspace'&&ui.tab!=='prs')url.searchParams.set('tab',ui.tab);
 if(ui.page==='workspace'&&ui.tab==='receipt'&&ui.receiptRange!=='today')url.searchParams.set('day',ui.receiptRange);
 if(ui.page==='skills'&&ui.skillDocId)url.searchParams.set('doc',ui.skillDocId);
 if(url.href!==location.href)history[replace?'replaceState':'pushState']({},'',url);
}
window.addEventListener('popstate',()=>{readRoute();if(modal.open)modal.close();render();if(ui.page==='skills')loadSkills();if(ui.page==='settings')loadConnections();});
function go(page,{replace=false}={}){
 ui.page=page;if(page!=='skills')ui.skillDocId='';
 if(modal.open)modal.close();
 writeRoute(replace);render();window.scrollTo({top:0});
 if(page==='skills')loadSkills();
 if(page==='settings')loadConnections();
}
function setProject(id){
 if(id===ui.projectId)return;
 ui.projectId=id;ui.selectedPRs=[];ui.expandedPR='';ui.prFilter='open';ui.historyError='';ui.prLimit=30;
 const p=project();if(p&&!p.observedAt&&p.provider==='github')syncProject(p,true);
}

/* ───────────────────────── Rendering ───────────────────────── */

function render(){
 const active=document.activeElement,focusId=app.contains(active)?active.id:'';
 let range=null;try{range=[active.selectionStart,active.selectionEnd];}catch{}
 const keep=receiptRecTarget;
 app.innerHTML=shell();
 if(keep){const fresh=app.querySelector('.rm-frame');if(!fresh){receiptRecTarget=null;queueMicrotask(()=>receiptRec?.stop('left'));}else if(fresh!==keep){keep.className=fresh.className;keep.replaceChildren(...fresh.childNodes);fresh.replaceWith(keep);}}
 if(focusId){const el=document.getElementById(focusId);if(el){el.focus({preventScroll:true});try{if(range?.[0]!=null)el.setSelectionRange(...range);}catch{}}}
 const all=document.getElementById('select-all-prs');if(all)all.indeterminate=all.dataset.partial==='true';
 journeyMount();receiptMount();
}
function isOpen(key,fallback=false){return detailsState.has(key)?detailsState.get(key):fallback;}
document.addEventListener('toggle',e=>{const key=e.target.dataset?.key;if(key)detailsState.set(key,e.target.open);},true);

const NAV=[['projects','grid','Projects'],['workspace','workspace','Workspace'],['prs','pr','Pull requests'],['activity','activity','Activity']];
function shell(){
 const run=activeRun(),batch=activeBatch();
 const navItems=cls=>NAV.map(([id,ic,label])=>`<button class="${cls} ${ui.page===id?'active':''}" data-do="nav" data-page="${id}" ${ui.page===id?'aria-current="page"':''}>${icon(ic)}<span>${label}</span>${id==='activity'&&(run||batch)?'<i class="nav-live" aria-label="A run is active"></i>':''}</button>`).join('');
 const login=connections.github?.login;
 return `<header class="topbar"><div class="topbar-inner">
  <a class="brand" href="/" data-do="nav" data-page="projects" aria-label="Pulsar home">${brandMark(Boolean(run||batch))}<span class="brand-word">${[...'Pulsar'].map((c,i)=>`<b class="bl bl-${i}">${c}</b>`).join('')}</span></a>
  <nav class="main-nav" aria-label="Main">${navItems('nav-item')}</nav>
  <div class="top-actions">
   ${run||batch?`<button class="live-pill" data-do="nav" data-page="activity" title="Open Activity">${gemDot('amethyst','pulse')}<span>${esc(run?runTitle(run):`${ACTIONS[batch.command]?.label} · ${plural(batch.projects.length,'project')}`)}</span></button>`:''}
   <button class="icon-button ${ui.page==='skills'?'active':''}" data-do="nav" data-page="skills" aria-label="Skills" title="Skills">${icon('book')}</button>
   <button class="icon-button ${ui.page==='guide'?'active':''}" data-do="nav" data-page="guide" aria-label="Guide" title="Guide">${icon('help')}</button>
   <button class="icon-button theme-toggle" data-do="theme" aria-label="Toggle light and dark theme" title="Toggle theme">${icon('sun','theme-sun')}${icon('moon','theme-moon')}</button>
   <button class="icon-button style-toggle" data-do="style" aria-label="Font style: ${varsity()?'Varsity. Switch to Classic':'Classic. Switch to Varsity'}" aria-pressed="${varsity()}" title="Switch font style">${icon('type')}</button>
   <button class="avatar ${ui.page==='settings'?'active':''}" data-do="nav" data-page="settings" aria-label="Settings${login?' · '+esc(login):''}" title="Settings${login?' · '+esc(login):''}">${userInitials()?esc(userInitials()):icon('user')}</button>
  </div></div></header>
 <main class="page page-${ui.page}" id="main">${pageBody()}</main>
 <nav class="bottom-nav" aria-label="Main">${navItems('bottom-item')}</nav>`;
}
function brandMark(live){return `<svg class="brand-mark ${live?'is-live':''}" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="pulsar-gem" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4b5fd"/><stop offset=".55" stop-color="#8b5cf6"/><stop offset="1" stop-color="#34d399"/></linearGradient></defs><path d="M16 2 19.2 12.8 30 16 19.2 19.2 16 30 12.8 19.2 2 16 12.8 12.8Z" fill="url(#pulsar-gem)"/><circle cx="16" cy="16" r="3" fill="var(--bg)"/></svg>`;}
function pageBody(){
 switch(ui.page){
  case 'workspace':return workspacePage();
  case 'prs':return prsPage();
  case 'activity':return activityPage();
  case 'skills':return skillsPage();
  case 'guide':return guidePage();
  case 'settings':return settingsPage();
  default:return projectsPage();
 }
}
function pageHeader(title,subtitle,actions=''){return `<header class="page-header"><div><h1>${esc(title)}</h1>${subtitle?`<p>${subtitle}</p>`:''}</div>${actions?`<div class="page-header-actions">${actions}</div>`:''}</header>`;}
function loadingBlock(text){return `<div class="loading-block" role="status"><span class="spinner" aria-hidden="true"></span><p>${esc(text)}</p></div>`;}
function emptyState(ic,title,text,action=''){return `<div class="empty-state">${icon(ic)}<h3>${esc(title)}</h3><p>${text}</p>${action}</div>`;}
function projectSelect(id,allLabel='All projects'){
 return `<label class="select-pill">${icon('layers')}<select id="${id}" data-change="project" aria-label="Project"><option value="all">${esc(allLabel)}</option>${[...state.projects].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option value="${esc(p.id)}" ${p.id===ui.projectId?'selected':''}>${esc(p.name)}</option>`).join('')}</select>${icon('down','select-caret')}</label>`;
}
function segmented(name,options,value){
 return `<div class="segmented" role="group">${options.map(([key,label,count])=>`<button type="button" data-do="${name}" data-value="${esc(key)}" aria-pressed="${String(key)===String(value)}">${label}${count!=null&&count!==''?`<span class="count">${count}</span>`:''}</button>`).join('')}</div>`;
}

/* ───────────────────────── Projects ───────────────────────── */

function userInitials(){
 const gh=connections.github||{};
 const words=String(gh.name||'').replace(/\([^)]*\)/g,' ').split(/\s+/).map(w=>w.replace(/[^\p{L}]/gu,'')).filter(Boolean);
 if(words.length)return (words[0][0]+(words.length>1?words[words.length-1][0]:'')).toUpperCase();
 return gh.login?gh.login.slice(0,2).toUpperCase():'';
}
function greeting(){const h=new Date().getHours();return h<5?'Burning the midnight oil':h<12?'Good morning':h<18?'Good afternoon':'Good evening';}
function projectsPage(){
 if(!loaded)return loadingBlock('Loading your projects…');
 const tracked=state.projects.filter(p=>p.queueTracked!==false);
 const open=state.prs.filter(p=>p.state==='OPEN'&&projectByRepo(p.repo));
 const needs=open.filter(needsYou).length;
 const merged=state.projects.reduce((n,p)=>n+(p.mergedCount||0),0);
 const running=state.runs.filter(r=>r.status==='running').length+(activeBatch()?1:0);
 const initials=userInitials();
 const list=[...state.projects];
 const needsCount=p=>openPRs(p).filter(needsYou).length;
 list.sort(ui.projectSort==='name'?(a,b)=>a.name.localeCompare(b.name):ui.projectSort==='attention'?(a,b)=>needsCount(b)-needsCount(a)||(b.openCount||0)-(a.openCount||0)||a.name.localeCompare(b.name):(a,b)=>(b.mergedCount??-1)-(a.mergedCount??-1)||a.name.localeCompare(b.name));
 return `<section class="hero">
  <div class="hero-copy"><h1>${esc(greeting())}${initials?`, <span>${esc(initials)}</span>`:''}.</h1><p>${needs?`${plural(needs,'pull request')} ${needs===1?'is':'are'} waiting on you.`:'Nothing is waiting on you right now.'} Pick a project to get moving.</p></div>
  <div class="hero-gems">
   ${heroGem('emerald','merge',merged,'merged','prs','merged')}
   ${heroGem('sapphire','pr',open.length,'open PRs','prs','open')}
   ${heroGem('topaz','alert',needs,'need you','prs','needs')}
   ${heroGem('amethyst','sparkles',running,running===1?'agent running':'agents running','activity','')}
  </div>
 </section>
 <div class="toolbar">
  ${segmented('projectSort',[['merged','Most merged'],['attention','Needs you'],['name','A–Z']],ui.projectSort)}
  <span class="toolbar-spacer"></span>
  <button class="button primary" data-do="onboardingOpen">${icon('plus')}Add project</button>
 </div>
 ${onboardingPanel()}
 ${state.syncStatus?.kind==='rate-limit'?`<div class="callout topaz" role="status">${icon('clock')}<div><strong>GitHub sync paused</strong><p>GitHub’s rate limit was reached. Saved counts are shown. Sync resumes after ${esc(exactTime(state.syncStatus.retryAt))}.</p></div></div>`:''}
 <div class="project-grid">${list.map(projectCard).join('')||emptyState('search','No matching projects','Try another name, or add a new project.')}</div>
 <p class="footnote">${plural(tracked.length,'project')} in your contribution queue · ${plural(state.projects.length-tracked.length,'library project')} outside it.</p>`;
}
function heroGem(tone,ic,value,label,page,filter){
 return `<button class="hero-gem tone-${tone}" data-do="heroGem" data-page="${page}" data-filter="${filter}"><span class="hero-gem-icon">${icon(ic)}</span><strong>${value}</strong><small>${esc(label)}</small></button>`;
}
function projectCard(p){
 const open=openPRs(p),needs=open.filter(needsYou).length,limit=p.contributionLimit;
 const count=p.observedAt?(p.openCount??open.length):null;
 const running=state.runs.some(r=>r.status==='running'&&runRepos(r).includes(p.repo));
 const tags=[p.repairOnly&&['Repair only','sapphire'],p.contributionPaused&&['Paused','muted'],p.queueTracked===false&&['Outside queue','muted'],p.provider==='gitlab'&&['GitLab · not tracked','muted'],p.error&&[state.syncStatus?.kind==='rate-limit'?'Saved data':'Sync failed','ruby'],p.syncing&&['Refreshing…','amethyst']].filter(Boolean);
 const pct=limit&&count!=null?Math.min(100,Math.round(count/limit*100)):0;
 return `<button class="project-card ${running?'is-running':''}" data-do="openProject" data-id="${esc(p.id)}" aria-label="Open ${esc(p.name)}" title="${esc(p.repo)} · ${p.observedAt?'Checked '+relative(p.observedAt):'Not synced yet'}">
  <span class="project-card-head">${projectLogo(p,'lg')}<span class="project-card-name"><strong>${esc(p.name)}</strong><small>${esc(p.repo)}</small></span>${running?`<span class="running-chip">${gemDot('amethyst','pulse')}Running</span>`:needs?`<span class="needs-chip">${needs}</span>`:''}</span>
  <span class="project-card-stats">
   <span><b>${count??'-'}</b><small>open${limit?` of ${limit}`:''}</small></span>
   <span><b class="merged">${p.mergedCount??'-'}</b><small>merged</small></span>
   <span><b class="${needs?'needs':''}">${p.observedAt?needs:'-'}</b><small>need you</small></span>
  </span>
  ${limit&&count!=null?`<span class="capacity ${count>=limit?'full':''}" title="${count} of ${limit} contribution slots in use"><i style="width:${pct}%"></i></span>`:'<span class="capacity empty"></span>'}
  ${tags.length?`<span class="tags">${tags.map(([t,tone])=>`<span class="tag tone-${tone}">${esc(t)}</span>`).join('')}</span>`:''}
 </button>`;
}
function onboardingPanel(){
 if(!ui.onboardingOpen)return '';
 const runs=state.runs.filter(r=>r.kind==='command'&&r.action==='bootstrap'),run=runs.find(r=>r.id===ui.onboardingRunId)||runs[0];
 const repo=run?runScopeName(run):'',added=run&&projectByRepo(repo);
 return `<section class="panel onboarding">
  <div class="onboarding-form">
   <header><span class="step-icon">${icon('plus')}</span><div><h2>Add a project</h2><p>Pulsar reads the repository’s contribution policies and sets up its skills. No contributions start.</p></div><button class="icon-button" data-do="onboardingClose" aria-label="Close">${icon('x')}</button></header>
   <form id="onboarding-form">
    <label class="field-label" for="onboarding-repository">GitHub repository URL</label>
    <div class="input-row"><input id="onboarding-repository" class="field" type="url" required placeholder="https://github.com/owner/repository" data-input="onboardingRepository" value="${esc(ui.onboardingRepository)}"><button class="button primary" type="submit" ${isBusy()?'disabled':''}>${isBusy()?'Agent is busy':'Add project'}</button></div>
    <p class="hint">${icon('shield')}Uses your local ${AGENT_NAMES[selectedAgent()]} sign-in. Existing project skills are refreshed, not replaced blindly.</p>
    ${ui.onboardingError?`<p class="error-text" role="alert">${esc(ui.onboardingError)}</p>`:''}
   </form>
  </div>
  ${run?`<div class="onboarding-progress">
   <div class="row-between"><strong>${esc(repo||'Onboarding')}</strong>${badge(runStatus(run.status)[0],runStatus(run.status)[1])}</div>
   ${run.error?`<p class="error-text">${esc(run.error)}</p>`:''}
   <pre class="log">${esc(run.output||'Reading repository guidance…')}</pre>
   <div class="row-actions">${run.status==='running'?`<button class="button ghost" data-do="stopRun" data-id="${esc(run.id)}">${icon('stop')}Stop</button>`:''}${added?`<button class="button primary" data-do="openProject" data-id="${esc(added.id)}">Open ${esc(added.name)} ${icon('arrow')}</button>`:run.status==='completed'?'<p class="hint">No project was discovered. Read the report for blockers.</p>':''}
   ${runs.length>1?`<label class="select-pill small"><select id="onboarding-history" data-change="onboardingRun" aria-label="Recent onboarding">${runs.map(r=>`<option value="${esc(r.id)}" ${r.id===run.id?'selected':''}>${esc(runScopeName(r))} · ${esc(runStatus(r.status)[0])}</option>`).join('')}</select>${icon('down','select-caret')}</label>`:''}</div>
  </div>`:`<div class="onboarding-progress empty">${icon('gem')}<p>The setup report streams here. The project card appears once its skills are discovered.</p></div>`}
 </section>`;
}

/* ───────────────────────── Workspace ───────────────────────── */

function workspacePage(){
 if(!loaded)return loadingBlock('Loading workspace…');
 const p=project();
 return p?projectWorkspace(p):allProjectsWorkspace();
}
function workspaceTabs(prCount,p=null){
 const shown=liveEntries(p,{all:true}),live=shown.filter(e=>e.motion).length;
 const tabs=[['prs','pr','Pull requests',prCount],['issues','rocket','New issues','']];
 if(shown.length||ui.tab==='live')tabs.push(['live','activity','Live',live||'']);
 const merged=mergedTodayCount(p);
 tabs.push(['receipt','receipt','Receipt',merged||'']);
 return `<div class="tabs" role="tablist" aria-label="Workspace views">${tabs.map(([key,ic,label,count])=>`<button type="button" role="tab" id="tab-${key}" class="${key==='live'?'live-ws-tab':key==='receipt'?'receipt-ws-tab':''}" aria-controls="workspace-panel" aria-selected="${ui.tab===key}" tabindex="${ui.tab===key?0:-1}" data-do="tab" data-value="${key}">${key==='live'&&live?'<i class="jl-live-dot" aria-hidden="true"></i>':icon(ic)}${label}${count!==''&&count!=null?`<span class="count">${count}</span>`:''}${key==='live'&&live?'<span class="sr-only"> PRs in motion</span>':''}${key==='receipt'&&merged?'<span class="sr-only"> merged today</span>':''}</button>`).join('')}</div>`;
}
function liveWorkspace(p=null){
 return journeyLive({compact:true,project:p})||emptyState('activity','No open pull requests',`Live shows every open PR${p?` in ${esc(p.name)}`:' in your projects'} at its real stage, with PRs in motion first. It fills in when a PR is open.`,`<button class="button ghost" data-do="tab" data-value="prs">${icon('left')}Back to pull requests</button>`);
}
/* Receipt: your merged PRs, fed out of a receipt machine */
const RECEIPT_RANGES={today:'Today',yesterday:'Yesterday',week:'This week',all:'All'};
const RECEIPT_EMPTY={today:['Nothing merged yet today.','The drawer is open. Land a PR and it prints here.'],yesterday:['Nothing merged yesterday.','A quiet shift. It happens to the best stores.'],week:['Nothing merged this week yet.','Fresh week, empty cart.'],all:['Nothing merged here yet.','Every store starts with one sale.']};
const receipts=new Map(),receiptJobs=new Map();let receiptSoundLib=null,receiptWant=null,receiptTimer=0,receiptFollowing=0;
function receiptStopTimer(){clearTimeout(receiptTimer);receiptTimer=0;}
// Sound only follows a click: the cue expires, and background renders never set it.
function receiptSound(){
 if(!receiptSoundLib&&receiptLib)receiptSoundLib=receiptLib.createReceiptSound({makeContext:()=>{const A=window.AudioContext||window.webkitAudioContext;return A?new A():null;},storage:localStorage,hidden:()=>document.hidden,onChange:receiptSoundChanged});
 return receiptSoundLib;
}
function receiptSoundChanged(){
 const b=document.querySelector('.rm-mute'),s=receiptSoundLib;if(!b||!s)return;
 const st=s.status;b.dataset.state=st;b.setAttribute('aria-pressed',String(st!=='off'));b.title=RECEIPT_SOUND_TITLES[st];b.innerHTML=icon(st==='off'?'volumeOff':'volume');
}
const RECEIPT_SOUND_TITLES={on:'Sound on. Select to mute.',off:'Sound off. Select to unmute.',locked:'Click to enable sound.'};
window.__receiptAudio=()=>receiptSoundLib?.debug()||{status:'not created',lib:receiptLib?'loaded':String(receiptLib)};
// Keeps the newest printed line in view while the paper feeds; any scroll input from the user hands control back.
function receiptFollow(){
 if(receiptFollowing)return;
 const give=()=>{for(const j of receiptJobs.values())j.follow=false;};
 for(const type of ['wheel','touchstart','keydown'])window.addEventListener(type,give,{once:true,passive:true});
 const step=()=>{
  const job=receiptJobs.get(receiptKey()),paper=document.querySelector('.rm.is-printing .rm-paper');
  if(!job?.follow||!paper||ui.tab!=='receipt'){receiptFollowing=0;return;}
  // A recording lays out its own frame (receiptRecLayout), so the page stays put.
  const over=receiptRecTarget?0:paper.getBoundingClientRect().bottom-(window.innerHeight-72);
  if(over>0)window.scrollBy(0,Math.min(over,24));
  receiptFollowing=requestAnimationFrame(step);
 };
 receiptFollowing=requestAnimationFrame(step);
}
// Record: a tab capture narrowed to the machine (.rm) plus the machine's own audio. While it records, render()
// keeps the same .rm node so the crop target stays attached.
let receiptRecLib=null,receiptRec=null,receiptRecTarget=null,receiptRecTick=0,receiptClip=null;
import('./receipt-recorder.js').then(m=>{receiptRecLib=m;},()=>{receiptRecLib=false;});
const receiptRecEnv={getDisplayMedia:navigator.mediaDevices?.getDisplayMedia?navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices):null,
 MediaRecorder:window.MediaRecorder,MediaStream:window.MediaStream,CropTarget:window.CropTarget,RestrictionTarget:window.RestrictionTarget,compose:null};
const RECEIPT_TEAR_ANIM_MS=1000;
function receiptRecorder(){
 if(!receiptRec&&receiptRecLib)receiptRec=receiptRecLib.createRecorder({env:receiptRecEnv,onChange:receiptRecChanged,onDone:receiptRecDone,onError:(kind,message)=>{
  if(!message)return;
  if(receiptRecAsk&&modal.open){receiptRecAsk.error=message;receiptRecAsk.waiting=false;refreshModal();}else toast(message,'error');
 }});
 return receiptRec;
}
// The Record & Print dialog. Chrome's own share picker still appears once; preferCurrentTab makes it the
// short "share this tab" prompt.
let receiptRecAsk=null;
modal.addEventListener('close',()=>{receiptRecAsk=null;});
function receiptRecDialog(){
 const a=receiptRecAsk||{},s=receiptSoundLib,busy=receiptBusy();
 return `<div class="dialog-form"><header class="dialog-head"><span class="dialog-icon">${icon('record')}</span><div><h2 id="dialog-title">Record the machine</h2><p>Your browser will ask once to share this tab. Pick this tab and press Share.</p></div></header>
  <section class="dialog-section"><p class="hint">Recording starts, PRINT is pressed 2 seconds later, and the video saves 2 seconds after the receipt is cut. Only the machine and its own sound are recorded. Nothing is uploaded.</p>
  ${switchRow('recSound',!s?.muted,'Machine sound','Off: the video is silent. This also mutes the machine.',a.waiting)}</section>
  <p class="error-text" role="alert">${esc(busy?'Wait for this print to finish, then record.':a.error||'')}</p>
  <footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button type="button" class="button primary" data-do="receiptRecGo" ${a.waiting||busy?'disabled':''}>${icon('record')}${a.waiting?'Waiting for your browser…':'Record &amp; Print'}</button></footer></div>`;
}
function receiptBusy(){
 const key=receiptKey(),job=receiptJobs.get(key),ph=job&&receiptLib?receiptLib.jobPhase(job,Date.now()).phase:'';
 return ph==='warming'||ph==='printing'||receiptWant?.key===key;
}
function receiptPressKey(){
 const key=document.querySelector('.rm-printkey');
 if(!key||key.disabled)return;
 key.classList.add('is-pressed');setTimeout(()=>document.querySelector('.rm-printkey')?.classList.remove('is-pressed'),160);
 actions.receiptPrintKey();
}
function receiptRecChanged(){
 clearInterval(receiptRecTick);receiptRecTick=0;
 const rec=receiptRec;
 if(rec?.active)receiptRecTick=setInterval(()=>{const el=document.querySelector('.rc-rec-time');if(el)el.textContent=receiptRecLib.recordingClock(rec.elapsed());},500);
 if(rec?.state==='idle'){receiptRecUnfit();receiptRecTarget=null;receiptSoundLib?.releaseCapture?.();}
 if(ui.page==='workspace'&&ui.tab==='receipt')render();
}
// While recording, the stage (machine and paper) is laid out so the whole finished receipt is in the video:
// scaled to fit the view, or, when that would be too small to read, panned along the paper and zoomed out once
// the slip is torn off. The frame's padding gives 40px above the machine and 60px below the paper.
const RECEIPT_REC_MIN_SCALE=0.45,RECEIPT_REC_PAD=100,RECEIPT_REC_TEAR=40,RECEIPT_REC_ZOOM_MS=800;
let receiptShownRows=null,receiptRecFit=null;
function receiptFinalHeight(frame){
 const rows=receiptShownRows,rm=frame.querySelector('.rm');
 if(!rows||!rm||!receiptLib)return 0;
 const job=receiptLib.printJob({rows,now:Date.now()}),probe=document.createElement('div');
 probe.className='rm-frame';probe.inert=true;probe.setAttribute('aria-hidden','true');
 probe.style.cssText=`position:absolute;left:-10000px;top:0;visibility:hidden;margin:0;width:${frame.getBoundingClientRect().width}px`;
 probe.innerHTML=`<div class="rm rm-ready is-torn"><div class="rm-dock">${rm.querySelector('.rm-dock')?.innerHTML||''}</div><div class="rm-feed"><span class="rm-stub"></span><div class="rm-paper is-torn" style="animation:none"><article class="receipt">${rows.map((r,i)=>receiptRowHtml(r,i,job)).join('')}</article></div></div></div>`;
 document.body.append(probe);
 const h=probe.firstElementChild.getBoundingClientRect().height;probe.remove();
 return h;
}
function receiptRecLayout(frame,bar){
 const height=receiptFinalHeight(frame)+RECEIPT_REC_TEAR,view=Math.max(240,window.innerHeight-bar),room=view-RECEIPT_REC_PAD;
 const fit=Math.min(1,room/height),pan=fit<RECEIPT_REC_MIN_SCALE,box=pan?view:Math.min(view,Math.ceil(height*fit)+RECEIPT_REC_PAD);
 frame.style.setProperty('--rc-rec-h',`${box}px`);frame.style.setProperty('--rc-rec-s',String(pan?1:fit));frame.style.setProperty('--rc-rec-y','0px');
 frame.classList.add('is-recording');
 const top=frame.getBoundingClientRect().top;
 if(top+box>window.innerHeight)window.scrollBy(0,Math.min(top+box-window.innerHeight,top-bar));
 receiptRecFit={frame,pan,fit,room,y:0,from:0,zoom:null,raf:0};
 if(pan)receiptRecPan(receiptRecFit);
 return box;
}
function receiptRecPan(f){
 const step=now=>{
  if(receiptRecFit!==f)return;
  const rm=f.frame.querySelector('.rm'),paper=rm?.querySelector('.rm-paper');let s=1;
  if(f.zoom!=null){const k=Math.min(1,(now-f.zoom)/RECEIPT_REC_ZOOM_MS),e=1-(1-k)**3;f.y=f.from*(1-e);s=1+(f.fit-1)*e;}
  else if(paper){const want=Math.min(0,f.room-(paper.getBoundingClientRect().bottom-rm.getBoundingClientRect().top));f.y+=(want-f.y)*0.2;}
  f.frame.style.setProperty('--rc-rec-y',`${f.y.toFixed(2)}px`);f.frame.style.setProperty('--rc-rec-s',s.toFixed(4));
  f.raf=requestAnimationFrame(step);
 };
 f.raf=requestAnimationFrame(step);
}
function receiptRecZoomOut(){const f=receiptRecFit;if(f?.pan&&f.zoom==null){f.zoom=performance.now();f.from=f.y;}}
function receiptRecUnfit(){
 const f=receiptRecFit;receiptRecFit=null;if(!f)return;
 cancelAnimationFrame(f.raf);
 for(const k of ['--rc-rec-h','--rc-rec-s','--rc-rec-y'])f.frame.style.removeProperty(k);
}
function receiptRecDone({blob,name,mime,reason,duration}){
 if(!blob?.size){toast('The recording came out empty.','error');return;}
 receiptClip=new File([blob],name,{type:mime});
 receiptPreviewOpen(duration,reason);
}
function receiptRecButtons(ready,busy){
 const rec=receiptRec,st=rec?.state||'idle';
 if(st!=='idle'){
  const label=st==='asking'?'WAITING':st==='saving'?'SAVING':receiptRecLib.recordingClock(rec.elapsed());
  return `<button class="button ghost small rc-rec is-on" data-do="receiptRecStop" ${st==='saving'?'disabled':''} aria-label="Stop recording" title="${st==='armed'?'Recording. Press PRINT on the machine.':'Stop and save the recording'}"><i class="rc-rec-dot" aria-hidden="true"></i>REC <span class="rc-rec-time">${label}</span><span class="rc-rec-stop">Stop</span></button>`;
 }
 return `<button class="button ghost small rc-rec" data-do="receiptRecord" ${ready&&!busy&&receiptRecLib?'':'disabled'} aria-label="Record the machine" title="${busy?'Wait for this print to finish, then record':'Record the machine printing this receipt'}">${icon('record')}<span class="rc-lbl">Record</span></button>`;
}
const receiptCanShare=file=>Boolean(file&&navigator.canShare?.({files:[file]}));
async function receiptPng(){
 const p=project(),entry=receipts.get(receiptKey());if(!entry?.data||!receiptLib)return null;
 const rows=receiptLib.receiptRows(receiptModel(p,entry,ui.receiptRange)),name=receiptLib.printTitle(p?.name,ui.receiptRange);
 const canvas=document.createElement('canvas');receiptLib.drawReceipt(canvas,rows,{scale:2});
 const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));if(!blob){toast('Could not draw the receipt.');return null;}
 return new File([blob],name+'.png',{type:'image/png'});
}
function receiptSaveFile(blob,name){
 const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// After a recording: preview it, then Save downloads it or Cancel drops it. Any other way of closing drops it too.
let receiptPreview=null;
function receiptPreviewOpen(duration,reason){
 receiptPreviewClose();
 const url=URL.createObjectURL(receiptClip);receiptPreview={url};
 const note=reason==='ended'?' Recording stopped when sharing ended.':reason==='cap'?' Recordings stop after 90 seconds.':'';
 openModal(`<div class="dialog-form rc-clip-dialog"><header class="dialog-head"><span class="dialog-icon">${icon('record')}</span><div><h2 id="dialog-title">Your recording</h2><p>Save downloads the video. Cancel throws it away.${note}</p></div></header>
  <section class="rc-clip-preview"><video src="${url}" controls autoplay playsinline aria-label="Recording preview"></video><p class="rc-clip-meta">${esc(receiptRecLib.clipSummary({name:receiptClip.name,size:receiptClip.size,duration}))}</p></section>
  <footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button type="button" class="button primary" data-do="receiptClipSave">${icon('download')}Save</button></footer></div>`,{label:'dialog-title'});
}
function receiptPreviewClose(){
 if(!receiptPreview)return;
 const {url}=receiptPreview;receiptPreview=null;receiptClip=null;
 const v=modal.querySelector('.rc-clip-preview video');if(v){v.pause();v.removeAttribute('src');v.load();}
 URL.revokeObjectURL(url);
}
modal.addEventListener('close',receiptPreviewClose);
function receiptReset(){receiptStopTimer();receiptSoundLib?.stop();receiptWant=null;receiptJobs.delete(receiptKey());}
// Any press on the Receipt tab wakes audio, so a suspended or interrupted context is ready for the next print.
for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>{if(ui.page==='workspace'&&ui.tab==='receipt'&&receiptLib&&!receiptSoundLib?.muted)receiptSound()?.unlock();},{capture:true,passive:true});
function receiptWindow(range=ui.receiptRange){
 const now=new Date(),midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate());
 if(range==='all')return {since:'all',until:null,start:null};
 if(range==='yesterday'){const start=new Date(midnight);start.setDate(start.getDate()-1);return {since:start.toISOString(),until:midnight.toISOString(),start};}
 if(range==='week'){const start=new Date(midnight);start.setDate(start.getDate()-(start.getDay()+6)%7);return {since:start.toISOString(),until:null,start};}
 return {since:midnight.toISOString(),until:null,start:midnight};
}
const receiptScope=(p=project())=>p?.id||'all';
const receiptKey=(range=ui.receiptRange,scope=receiptScope())=>{const w=receiptWindow(range);return `${scope}|${w.since}|${w.until||''}`;};
function mergedTodayCount(p){
 const hit=receipts.get(receiptKey('today',receiptScope(p)));
 if(hit?.data)return hit.data.items.length;
 const since=Date.parse(receiptWindow('today').since),login=connections.github?.login;
 const repos=new Set((p?[p]:state.projects.filter(x=>x.queueTracked!==false)).map(x=>x.repo.toLowerCase()));
 return state.prs.filter(pr=>Date.parse(pr.mergedAt)>=since&&repos.has(pr.repo.toLowerCase())&&(!login||!pr.author?.login||pr.author.login===login)).length;
}
async function loadReceipt(range=ui.receiptRange,force=false){
 const p=project(),scope=receiptScope(p);
 if(p&&p.provider!=='github')return;
 const key=receiptKey(range,scope),w=receiptWindow(range),hit=receipts.get(key);
 if(hit?.loading||(!force&&hit&&Date.now()-hit.at<(range==='all'?600000:120000)))return;
 const before=mergedTodayCount(p);
 receipts.set(key,{...hit,at:hit?.at||0,loading:true});
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),range==='all'?90000:20000);
 try{
  const q=new URLSearchParams({project:scope,since:w.since});if(w.until)q.set('until',w.until);
  const r=await fetch('/api/merged?'+q,{signal:ctrl.signal});
  let json={};try{json=await r.json();}catch{}
  if(r.status===404&&json.error==='Endpoint not found.')throw Object.assign(new Error('This page is newer than the local server. Restart the server to load receipts.'),{restart:true});
  // A server from before the All range rejects since=all as a bad start time.
  if(range==='all'&&!json.input&&/valid start time/i.test(json.error||''))throw Object.assign(new Error('This register predates the All range. Restart the local server.'),{restart:true});
  if(json.input)throw Object.assign(new Error(json.error),{input:true});
  if(!r.ok||!Array.isArray(json.items))throw new Error(json.error||'GitHub could not be reached.');
  receipts.set(key,{at:Date.now(),data:json,error:json.stale?json.error:''});
 }catch(e){receipts.set(key,{at:Date.now(),data:hit?.data,error:e.name==='AbortError'?'GitHub took too long to answer. Press PRINT again in a moment.':e.message,restart:Boolean(e.restart),input:Boolean(e.input)});}
 finally{clearTimeout(timer);}
 if(ui.page==='workspace'&&receiptScope()===scope&&(ui.tab==='receipt'||mergedTodayCount(project())!==before))render();
}
function receiptMount(){
 if(ui.page!=='workspace'||!loaded)return;
 const tab=document.querySelector('.tabs .receipt-ws-tab[aria-selected="true"]'),row=tab?.parentElement;
 if(row&&tab.offsetLeft+tab.offsetWidth>row.scrollLeft+row.clientWidth)row.scrollLeft=tab.offsetLeft+tab.offsetWidth-row.clientWidth;
 if(ui.tab==='receipt'||state.syncStatus?.kind!=='rate-limit')loadReceipt('today');
 if(ui.tab==='receipt'&&ui.receiptRange!=='today')loadReceipt(ui.receiptRange);
}
function receiptModel(p,entry,range){
 const w=receiptWindow(range),data=entry?.data,now=new Date(),pad=n=>String(n).padStart(2,'0');
 const clock=d=>d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).toUpperCase(),day=d=>d.toLocaleDateString('en-US',{month:'short',day:'numeric'}).toUpperCase();
 const stores=data?.repos?.length??(p?1:state.projects.filter(x=>x.provider==='github'&&x.queueTracked!==false).length);
 const stamp=d=>range==='all'?d.toLocaleDateString('en-US',{month:'2-digit',day:'2-digit',year:'2-digit'}):d.toLocaleDateString('en-US',{weekday:'short'}).toUpperCase();
 const raw=(data?.items||[]).map(i=>({...i,repoLabel:projectNameByRepo(i.repo),time:stamp(new Date(i.mergedAt))+' '+clock(new Date(i.mergedAt))}));
 const first=raw.reduce((m,i)=>Math.min(m,Date.parse(i.mergedAt)||Infinity),Infinity);
 const grouped=!p&&new Set(raw.map(i=>i.repo)).size>1;
 const items=grouped?raw.sort((a,b)=>a.repoLabel.localeCompare(b.repoLabel)||Date.parse(a.mergedAt)-Date.parse(b.mergedAt)):raw;
 const store=receiptLib.storeIdentity(p,stores),login=data?.login||connections.github?.login||'';
 return {store,contributor:login.toUpperCase(),
  date:now.toLocaleDateString('en-US',{month:'2-digit',day:'2-digit',year:'numeric'}),time:`${pad(now.getHours())}:${pad(now.getMinutes())}`,
  shift:range==='week'?`${day(w.start)} TO ${day(now)}`:range==='all'?(Number.isFinite(first)?`ALL TIME (SINCE ${new Date(first).toLocaleDateString('en-US',{month:'short',year:'numeric'}).toUpperCase()})`:'ALL TIME'):RECEIPT_RANGES[range].toUpperCase(),
  grouped,items,empty:RECEIPT_EMPTY[range],
  notes:[data&&entry?.error&&'PRINTED FROM SAVED DATA.',data?.backoff&&'GITHUB QUOTA IS LOW. REPRINTS SLOW DOWN.',data?.truncated&&'SHOWING THE NEWEST 1000 ITEMS PER STORE.',data?.incomplete&&(data.failures?.length?'SOME ITEMS ARE MISSING. GITHUB DID NOT ANSWER EVERY PAGE.':'SOME ITEMS ARE MISSING. GITHUB QUOTA RAN LOW.'),
   data?.detailed&&(data.items||[]).length>data.detailed&&`CHECKS AND FILE SHARES COVER THE NEWEST ${data.detailed} PER STORE.`].filter(Boolean),
  void:!data&&entry?.error?{title:'** VOID **',lines:entry.restart?['THIS REGISTER NEEDS A RESTART.','Restart the local server, then press PRINT.']:entry.input?['THIS REGISTER CANNOT PRINT THAT RANGE.',entry.error]:['COULD NOT REACH GITHUB.',entry.error]}:null};
}
function receiptRowHtml(r,i,job){
 const at=receiptLib.rowTiming(job,i);
 if(r.kind==='barcode'){
  const b=receiptLib.barcode(r.seed),pct=v=>(v/b.width*100).toFixed(3)+'%';
  const stops=b.bars.map(([x,w])=>`transparent ${pct(x)},var(--rc-ink) ${pct(x)} ${pct(x+w)},transparent ${pct(x+w)}`).join(',');
  return `<div class="rc-r rc-s4 rc-c" style="${at}"><span class="rc-t"><i class="rc-code" role="img" aria-label="Barcode ${esc(r.seed)}" style="background-image:linear-gradient(90deg,${stops})"></i></span></div>`;
 }
 const cls=c=>c.split(' ').filter(Boolean).map(x=>'rc-'+x).join(' ');
 const inner=r.segs.map(s=>s.href?`<a class="${cls(s.cls)}" href="${esc(s.href)}" target="_blank" rel="noopener noreferrer"${r.title?` title="${esc(r.title)}"`:''}>${esc(s.t)}</a>`:s.cls?`<span class="${cls(s.cls)}">${esc(s.t)}</span>`:esc(s.t)).join('');
 return `<div class="rc-r rc-s${r.size} ${r.align==='c'?'rc-c':''} ${cls(r.cls)}" style="${at}"><span class="rc-t">${inner}</span></div>`;
}
function receiptWorkspace(p=null){
 if(p&&p.provider!=='github')return emptyState('receipt','This store only takes GitHub','Receipts read merged PRs from GitHub. GitLab tracking is not connected for this project.');
 const key=receiptKey(),entry=receipts.get(key),data=entry?.data,missing=receiptLib===false;
 const model=receiptLib?receiptModel(p,entry,ui.receiptRange):{items:[],void:missing};
  const rows=receiptLib&&(data||entry?.error&&!entry.loading)?receiptLib.receiptRows(model):null;
  receiptShownRows=rows;
 const now=Date.now(),sound=receiptSound(),items=model.items,sum=k=>items.reduce((n,i)=>n+(i[k]||0),0),n=items.length;
 // Printing only starts from the machine's PRINT key; a press made while GitHub is still answering waits here.
 let job=receiptJobs.get(key);
 if(rows&&!job&&receiptWant?.key===key){
  job=receiptLib.printJob({rows,now,reduced:reducedMotion(),start:Math.max(receiptWant.at,now-receiptLib.WARM_MS)});job.follow=true;receiptJobs.set(key,job);receiptWant=null;
  const ph0=receiptLib.jobPhase(job,now);
  if(ph0.phase==='warming'||ph0.phase==='printing')sound?.print({times:job.times,durs:job.durs,kinds:job.kinds,warm:job.warm,offset:ph0.elapsed,outcome:model.void||!n?'error':'sale',tearAfter:job.tearAfter+receiptLib.PACE.tail});
 }
 const ph=rows&&job?receiptLib.jobPhase(job,now):null,warming=ph?.phase==='warming',printing=ph?.phase==='printing',torn=ph?.phase==='torn',fed=Boolean(ph&&!warming);
 const busy=warming||printing||receiptWant?.key===key;
 receiptStopTimer();
 if(ph?.next!=null)receiptTimer=setTimeout(()=>{receiptTimer=0;if(ui.page==='workspace'&&ui.tab==='receipt')render();},ph.next+30);
 if(printing&&job.follow)receiptFollow();
 if(receiptRec?.active){if(warming||printing)receiptRec.printed();else if(torn){receiptRec.torn(RECEIPT_TEAR_ANIM_MS-(ph.tornFor||0));receiptRecZoomOut();}}
 const recOn=Boolean(receiptRec&&receiptRec.state!=='idle');
 const preview=`${plural(n,'ITEM','ITEMS')}  +${sum('additions').toLocaleString('en-US')} −${sum('deletions').toLocaleString('en-US')}`;
 const [phase,lcd,sub]=missing?['error','RESTART NEEDED','CHECK THE SERVER']
  :!rows?[receiptWant?.key===key?'warming':'loading',receiptWant?.key===key?'WARMING UP':'STAND BY','ASKING GITHUB…']
  :!job?['idle','READY',model.void?'PRESS PRINT':`PRESS PRINT  ${n?preview:'NO SALE'}`]
  :warming?['warming','WARMING UP','']
  :printing?['printing',model.void?'PRINTING':`PRINTING ${plural(n,'ITEM','ITEMS')}`,'']
  :model.void?['error',entry?.restart?'RESTART NEEDED':'NO SIGNAL',entry?.restart?'CHECK THE SERVER':'TRY AGAIN SOON']
  :!n?['empty','PAPER OUT','NO SALE']
  :['ready',torn?'THANK YOU':'READY',preview];
 const lcdSub=warming?`<i class="rm-lcd-bar" style="--rc-total:${job.warm}ms;--rc-el:${ph.elapsed}ms"><b></b></i>`
  :printing?`<i class="rm-lcd-bar" style="--rc-total:${job.total}ms;--rc-el:${ph.paper}ms"><b></b></i>`
  :ph?.phase==='ready'?`TEAR IN ${ph.countdown}`:esc(sub);
 const soundState=sound?.status||'off';
 const machine=`<div class="rm-machine">
   <div class="rm-top"><span class="rm-plate">MERGE-O-MATIC <b>40</b>${recOn?'<i class="rm-rec" aria-label="Recording"><b></b>REC</i>':''}</span><span class="rm-led-wrap"><button type="button" class="rm-printkey" data-do="receiptPrintKey" aria-label="Print receipt" title="${busy?'Printing':'Print receipt'}" ${busy||missing?'disabled':''}>${icon('printer')}<span>PRINT</span></button>${sound?`<button type="button" class="rm-mute" data-do="receiptMute" data-state="${soundState}" aria-pressed="${soundState!=='off'}" aria-label="Machine sound" title="${RECEIPT_SOUND_TITLES[soundState]}">${icon(soundState==='off'?'volumeOff':'volume')}</button>`:''}<small>PWR</small><i class="rm-led" aria-hidden="true"></i></span></div>
   <div class="rm-face">
    <div class="rm-lcd" role="status" aria-live="polite"><span class="rm-lcd-main">${esc(lcd)}</span><span class="rm-lcd-sub">${lcdSub}</span></div>
    <div class="rm-keys" aria-hidden="true" style="--rc-el:${warming?ph.elapsed:0}ms;--rc-warm:${job?.warm||0}ms">${['k1','k2','k3','k4','k6','k7','k8','k5'].map((k,i)=>`<i class="${k}" style="--d:${receiptLib?.KEY_CHASE_MS?.[i]??0}ms"></i>`).join('')}</div>
   </div>
   <div class="rm-mouth" aria-hidden="true"><span class="rm-slot"><i class="rm-head"></i></span></div>
  </div>
  <button type="button" class="rm-tearbar" data-do="receiptTear" aria-label="Tear off the receipt now" title="${torn?'Torn off':'Tears off by itself. Select to tear now.'}" ${ph?.phase==='ready'?'':'disabled'}><span class="rm-teeth"></span></button>`;
 const paper=fed?`<div class="rm-feed"><span class="rm-stub" aria-hidden="true"></span><div class="rm-paper ${torn?'is-torn':''}" style="--rc-el:${ph.paper}ms;--rc-tel:${ph.tornFor||0}ms;--rc-total:${job.total}ms;--rc-tilt:${Math.min(1,60/rows.length).toFixed(3)}"><article class="receipt" aria-label="Receipt of merged pull requests">${rows.map((r,i)=>receiptRowHtml(r,i,job)).join('')}</article></div></div>`:'<div class="rm-feed"></div>';
 const allHit=receipts.get(receiptKey('all'))?.data,allCount=allHit?allHit.items.length.toLocaleString('en-US')+(allHit.truncated?'+':''):'';
 return `<section class="receipt-stage">
  <div class="receipt-controls">
   ${segmented('receiptRange',Object.entries(RECEIPT_RANGES).map(([k,label])=>[k,label,k==='today'?mergedTodayCount(p)||'':k==='all'?allCount:'']),ui.receiptRange)}
   <span class="toolbar-spacer"></span>
   ${receiptRecButtons(Boolean(rows&&!missing),busy)}
   <button class="button ghost small" data-do="receiptShare" ${rows&&!model.void?'':'disabled'} aria-label="Share the receipt image" title="Share the receipt as an image">${icon('share')}<span class="rc-lbl">Share</span></button>
   <button class="button ghost small" data-do="receiptDownload" ${rows&&!model.void?'':'disabled'} aria-label="Download the receipt image" title="Download the receipt as a PNG">${icon('download')}<span class="rc-lbl">Download</span></button>
  </div>
  <div class="rm-frame ${recOn?'is-recording':''}"><div class="rm rm-${phase} ${printing?'is-printing':''} ${torn?'is-torn':''}"><div class="rm-dock">${machine}</div>${paper}</div></div>
  <p class="hint receipt-hint">${missing?'The local server is older than this page. Restart it to print receipts. ':''}${ui.receiptRange==='all'?`Every PR you have merged${p?' in this project':' across every project in your queue'}, up to the newest 1000 per project.`:`Your PRs merged ${ui.receiptRange==='yesterday'?'yesterday':ui.receiptRange==='week'?'since Monday':'since midnight'}, local time${p?'':', across every project in your queue'}.`}${data?.observedAt?` Checked ${relative(data.observedAt)}.`:''}</p>
 </section>`;
}
function projectWorkspace(p){
 const open=openPRs(p);
 const notices=[
  p.contributionPaused&&['topaz','alert','Contributions are paused for this project.','You can still browse PRs and fetch their status.'],
  p.repairOnly&&['sapphire','wrench','Repair only.','Existing PRs can be repaired; new contributions are disabled.'],
  p.provider==='gitlab'&&['muted','alert','GitLab tracking is not connected.','Project skills are available, but live PR tracking is GitHub-only.'],
  p.error&&['ruby','alert','Refresh failed.',esc(p.error)]
 ].filter(Boolean);
 return `<header class="ws-header">
  <div class="ws-identity">${projectLogo(p,'xl')}<div><h1>${esc(p.name)}</h1><p><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.repo)}${icon('external')}</a><span>·</span>${p.syncing?'Refreshing…':p.observedAt?`Checked ${relative(p.observedAt)}`:'Not synced yet'}${p.contributionLimit?`<span>·</span>${open.length} of ${p.contributionLimit} slots used`:''}</p></div></div>
  <div class="ws-header-actions">${projectSelect('scope-select')}<button class="button ghost" data-do="syncProject" ${p.syncing||p.provider!=='github'?'disabled':''}>${icon('refresh',p.syncing?'spin':'')}Refresh</button><button class="button ghost" data-do="projectSkills">${icon('book')}Skills</button></div>
 </header>
 ${notices.map(([tone,ic,title,text])=>`<div class="callout ${tone}">${icon(ic)}<div><strong>${title}</strong> <span>${text}</span></div></div>`).join('')}
 ${workspaceTabs(open.length,p)}
 <div id="workspace-panel" role="tabpanel" aria-labelledby="tab-${ui.tab}">${ui.tab==='issues'?issueWorkspace(p):ui.tab==='live'?liveWorkspace(p):ui.tab==='receipt'?receiptWorkspace(p):prWorkspace(p)}</div>`;
}

function workspacePRRuns(p){return state.runs.filter(r=>r.kind==='command'&&!r.issueTask&&!['launch','train','bootstrap'].includes(r.action)&&r.scope?.includes(p.repo));}
function prWorkspace(p){
 const all=projectPRs(p),open=all.filter(pr=>pr.state==='OPEN').sort(byUpdated);
 const closed=all.filter(pr=>pr.state!=='OPEN').sort(byUpdated).slice(0,30);
 const waiting=open.filter(pr=>['Maintainer','Reviewer / maintainer','CI'].includes(nextAction(pr).owner));
 const rows=ui.prFilter==='you'?open.filter(needsYou):ui.prFilter==='waiting'?waiting:ui.prFilter==='closed'?closed:open;
 const selected=ui.selectedPRs.map(id=>all.find(pr=>pr.id===id)).filter(Boolean);
 const runs=workspacePRRuns(p),latest=runs[0];
 const owners=latest?all.map(pr=>prRunActivity(latest,pr)&&pr).filter(Boolean):[];
 const rowPR=owners.length===1&&rows.includes(owners[0])?owners[0]:null;
 const allChosen=rows.length&&rows.every(pr=>ui.selectedPRs.includes(pr.id)),someChosen=rows.some(pr=>ui.selectedPRs.includes(pr.id));
 return `${latest&&(latest.status==='running'||!owners.some(pr=>rows.includes(pr)))?runStrip(latest,rowPR):''}
 <section class="panel pr-panel">
  <div class="list-toolbar">
   <label class="check-all"><input type="checkbox" id="select-all-prs" data-change="selectAll" aria-label="Select all shown PRs" ${allChosen?'checked':''} ${rows.length?'':'disabled'} data-partial="${Boolean(someChosen&&!allChosen)}"></label>
   ${segmented('prFilter',[['open','Open',open.length],['you','Needs you',open.filter(needsYou).length],['waiting','Waiting on others',waiting.length],['closed','Recently closed',p.historyObservedAt?closed.length:'']],ui.prFilter)}
   <span class="toolbar-spacer"></span>
   ${!selected.length&&rows.length?`<span class="hint select-hint">${icon('check')}Tick PRs to repair, loop or explain them</span>`:''}
   ${ui.prFilter==='closed'?`<button class="button ghost small" data-do="loadHistory" ${ui.historyLoading?'disabled':''}>${icon('refresh',ui.historyLoading?'spin':'')}${ui.historyLoading?'Loading…':p.historyObservedAt?'Reload closed':'Load closed PRs'}</button>`:''}
  </div>
  ${ui.historyError?`<p class="error-text pad">${esc(ui.historyError)}</p>`:''}
  ${ui.prFilter==='closed'?'<p class="hint pad">Closed PRs can be used for Learn, Explain and Fetch status. Up to 30 most recent.</p>':''}
  <div class="pr-list" role="list">${rows.map(pr=>workspaceRow(pr)).join('')||prListEmpty(p)}</div>
 </section>
 ${actionDock(p,selected)}`;
}
function runStrip(run,pr){
 const running=run.status==='running',[label,tone]=runStatus(run.status),title=ACTIONS[runAction(run)]?.label||runTitle(run);
 const link=pr?`<button class="link-button" data-do="prActivity" data-id="${esc(pr.id)}" aria-expanded="${ui.expandedPR===pr.id}">${ui.expandedPR===pr.id?'Hide details':`Open #${pr.number}`}</button>`:`<button class="link-button" data-do="nav" data-page="activity">View in Activity ${icon('right')}</button>`;
 const status=running?runLiveLine(run):`<p class="run-live-line">${gemDot(tone)}<span><strong>Latest run: ${esc(title)}</strong> <span class="muted">${esc(label)} · ${relative(run.finishedAt||run.startedAt)}${run.prIds?.length>1?` · ${run.prIds.length} PRs`:''}</span></span></p>`;
 return `<section class="run-strip tone-${tone}" aria-live="${running?'polite':'off'}"><span class="run-strip-title">${running?`${esc(title)} running`:''}</span>${status}<span class="run-strip-actions">${link}${running?`<button class="button ghost small" data-do="stopRun" data-id="${esc(run.id)}">${icon('stop')}Stop</button>`:''}</span></section>`;
}
function prListEmpty(p){
 if(ui.prFilter==='closed')return emptyState('merge',ui.historyLoading?'Loading closed PRs…':'No closed PRs loaded',p.historyObservedAt?'GitHub returned no closed PRs authored by you.':'Load your recent closed PRs to learn from them.');
 if(ui.prFilter==='you')return emptyState('check','Nothing needs you','Every open PR is waiting on someone else, or on checks.');
 if(ui.prFilter==='waiting')return emptyState('clock','Nothing waiting on others','Every open PR has a next step for you.');
 return emptyState('pr',p.observedAt?'No open pull requests':'Not synced yet',p.observedAt?'GitHub reports no open PRs authored by you here. Find a new issue to work on.':'Refresh to read this project’s PRs from GitHub.',p.observedAt&&!p.repairOnly?'<button class="button ghost" data-do="tab" data-value="issues">'+icon('rocket')+'Find new issues</button>':'');
}
function ciBadge(pr){
 const ci=prSignals(pr).ci;
 if(ci.approvalRequired)return badge('CI needs approval','amber');
 if(ci.failed)return `<span title="${ci.passed} passed · ${ci.failed} failed">${badge(`${ci.failed} ${ci.failed===1?'check':'checks'} failing`,'red')}</span>`;
 if(ci.pending)return badge('Checks running','purple');
 if(ci.label==='Passed')return `<span title="${ci.passed} of ${ci.total} passed">${badge('Checks passed','green')}</span>`;
 return badge(ci.label==='Not reported'?'No checks':ci.label==='Unavailable'?'Checks unavailable':`Checks ${ci.label.toLowerCase()}`,'muted');
}
function workspaceRow(pr){
 const st=currentPRStatus(pr),next=nextAction(pr),chosen=ui.selectedPRs.includes(pr.id),expanded=ui.expandedPR===pr.id;
 const issues=(pr.closingIssuesReferences||[]).map(i=>`<a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer" title="${esc(i.title||'Linked issue')}">fixes #${esc(i.number)}</a>`).join(' ');
 const mine=next.owner==='You';
 return `<div class="pr-row ${chosen?'selected':''} ${expanded?'expanded':''}" role="listitem">
  <label class="row-check"><input type="checkbox" data-change="selectPR" value="${esc(pr.id)}" ${chosen?'checked':''} aria-label="Select PR #${pr.number}"></label>
  <div class="pr-main">
   <a class="pr-title" href="${esc(pr.url)}" target="_blank" rel="noopener noreferrer">${esc(pr.title)}</a>
   <div class="pr-meta"><span>#${pr.number}</span>${pr.isDraft?'<span class="tag tone-muted">Draft</span>':''}${issues?`<span>${issues}</span>`:''}<span>updated ${relative(pr.updatedAt||pr.observedAt)}</span>${pr.error?`<span class="error-text">${esc(pr.error)}</span>`:''}</div>
  </div>
  <div class="pr-signals">${badge(st.label,st.tone)}${pr.state==='OPEN'?ciBadge(pr):''}</div>
  <div class="pr-next ${mine?'mine':''}" title="${esc(next.detail)}"><small>${mine?'Your move':next.owner==='None'?'Done':`Waiting on ${esc(next.owner.toLowerCase())}`}</small><span>${esc(next.label)}</span></div>
  <div class="pr-progress">${prRowProgress(pr)}</div>
  <button class="icon-button" data-do="prDetail" data-id="${esc(pr.id)}" aria-label="Details for PR #${pr.number}" title="Checks, reviews and history">${icon('right')}</button>
 </div>${expanded?`<div class="pr-expanded">${prActivityPanel(pr)}</div>`:''}`;
}
function prRowProgress(pr){
 const run=state.runs.filter(r=>!r.issueTask).map(r=>prRunActivity(r,pr)).find(Boolean)?.run;
 if(!run)return '<span class="muted">No runs yet</span>';
 const [label,tone]=runStatus(run.status);
 return `<button class="link-button" data-do="prActivity" data-id="${esc(pr.id)}" aria-expanded="${ui.expandedPR===pr.id}">${run.status==='running'?'<span class="spinner tiny" aria-hidden="true"></span>':gemDot(tone)}${esc(ACTIONS[runAction(run)]?.label||run.action)}</button><small>${esc(label)} · ${relative(run.finishedAt||run.startedAt)}</small>`;
}
function prActivityPanel(pr){
 const activity=state.runs.map(r=>prRunActivity(r,pr)).filter(Boolean);
 return `<section class="pr-activity" aria-label="Activity for PR ${pr.number}">${pr.error?`<p class="error-text" role="alert">${esc(pr.error)}</p>`:''}${activity.length?activity.slice(0,5).map(({run,logs,single,report})=>`<article><div class="row-between"><strong>${esc(ACTIONS[runAction(run)]?.label||run.action)}</strong>${badge(runStatus(run.status)[0],runStatus(run.status)[1])}<time>${esc(exactTime(run.startedAt))}</time></div>${!single?'<p class="hint">Part of a multi-PR run. Only lines about this PR are shown.</p>':''}${runResult(run,report,!single)}${agentLog(run,logs,`plog-${pr.id}-${run.id}`)}${run.error?`<p class="error-text">${single?'Run error':'Batch run error'}: ${esc(run.error)}</p>`:''}</article>`).join(''):'<p class="hint">No runs recorded for this PR.</p>'}</section>`;
}
function actionAvailability(action,selected,p){
 const open=selected.filter(pr=>pr.state==='OPEN'),closed=selected.length-open.length;
 if(!selected.length)return 'Select pull requests first.';
 if(p.contributionPaused&&!['status','explain'].includes(action))return 'Contributions are paused for this project.';
 if(['repair','loop','autopilot','chain'].includes(action)&&closed)return `${ACTIONS[action].label} works on open PRs only.`;
 if(['loop','autopilot'].includes(action)&&selected.length!==1)return 'Select exactly one PR.';
 if(action==='chain'&&selected.length<2)return 'Select at least two dependent PRs.';
 return '';
}
function actionDock(p,selected){
 if(!selected.length)return '';
 return `<div class="action-dock" role="toolbar" aria-label="Actions for selected pull requests">
  <div class="dock-count"><strong>${selected.length}</strong><span>selected</span><button class="link-button" data-do="clearSelection">Clear</button></div>
  <div class="dock-actions">${PR_ACTIONS.map(a=>{const why=actionAvailability(a,selected,p);return `<button class="dock-action ${a==='repair'?'primary':''}" data-do="openAction" data-action="${a}" ${why||isBusy()?'disabled':''} title="${esc(why||(isBusy()?'Another agent is running. Wait for it to finish or stop it.':ACTIONS[a].desc))}">${icon(ACTIONS[a].icon)}<span>${ACTIONS[a].label}</span></button>`;}).join('')}</div>
 </div>`;
}
function actionDialog(action,prefs={}){
 const p=project();if(!p)return;
 const all=projectPRs(p),selected=ui.selectedPRs.map(id=>all.find(pr=>pr.id===id)).filter(Boolean);
 const meta=ACTIONS[action],writes=!meta.readOnly,chain=action==='chain',canLand=['autopilot','chain'].includes(action);
 const why=actionAvailability(action,selected,p);
 openModal(`<form id="action-form" data-action="${action}" class="dialog-form">
  <header class="dialog-head"><span class="dialog-icon">${icon(meta.icon)}</span><div><h2 id="dialog-title">${meta.label}</h2><p>${esc(meta.desc)}</p></div></header>
  <section class="dialog-section"><h3>${chain?'Order · parent first':plural(selected.length,'pull request')}</h3>
   <ol class="picked-list ${chain?'ordered':''}">${selected.map((pr,i)=>`<li><span class="num">#${pr.number}</span><span class="title">${esc(pr.title)}</span>${chain?`<span class="order-buttons"><button type="button" class="icon-button small" data-do="chainMove" data-id="${esc(pr.id)}" data-dir="-1" ${i===0?'disabled':''} aria-label="Move #${pr.number} earlier">${icon('up')}</button><button type="button" class="icon-button small" data-do="chainMove" data-id="${esc(pr.id)}" data-dir="1" ${i===selected.length-1?'disabled':''} aria-label="Move #${pr.number} later">${icon('down')}</button></span>`:''}</li>`).join('')}</ol>
   ${chain?'<p class="hint">The agent verifies real branch dependencies before editing.</p>':''}
  </section>
  ${writes?`<section class="dialog-section"><h3>Permissions</h3>
   ${switchRow('publish',prefs.publish,'Push verified repairs to your PR branches','On: commits are pushed and PR descriptions updated. Drafts stay drafts. Off: everything stays local.')}
   ${action==='repair'&&p.draftExitOptIn?switchRow('markReady',prefs.publish&&prefs.markReady,'Mark clean drafts ready for review','Needs push permission. Only drafts with a pushed, verified repair, clean local checks and review, and no remaining work. This project starts CI and review after draft exit.',!prefs.publish):''}
   ${canLand?switchRow('merge',prefs.publish&&prefs.merge,'Land after every gate passes','Needs push permission. Required reviews and branch rules still apply.',!prefs.publish):''}
  </section>
  <details class="advanced" ${prefs.workspace?'open':''}><summary>Advanced</summary><label class="field-label" for="action-workspace">Local checkout override</label><input class="field" id="action-workspace" name="workspace" value="${esc(prefs.workspace||'')}" placeholder="Automatic: Pulsar finds or prepares a checkout"></details>`:`<p class="safe-note">${icon('shield')}Read-only. Nothing in the repository or on GitHub changes.</p>`}
  ${agentLine()}
  <p class="error-text" role="alert" data-form-error>${esc(why)}</p>
  <footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit" ${why||isBusy()?'disabled':''}>${icon('play')}${isBusy()?'Another agent is running':`Run ${meta.label}`}</button></footer>
 </form>`,{label:'dialog-title'});
}
function agentLine(){return `<p class="agent-line">${icon(selectedAgent()==='cursor'?'terminal':'sparkles')}<span>Runs with <strong>${esc(agentSummary())}</strong></span><button type="button" class="link-button" data-do="agentSettings">Change</button></p>`;}
function switchRow(name,checked,title,detail,disabled=false){
 return `<label class="switch-row ${disabled?'is-disabled':''}"><input type="checkbox" name="${name}" role="switch" ${checked?'checked':''} ${disabled?'disabled':''}><span class="switch" aria-hidden="true"></span><span><strong>${title}</strong><small>${detail}</small></span></label>`;
}

/* Run card: shared by Workspace and Activity */
function runExplanation(run){
 if(run.status==='running')return run.phase||'Preparing project guidance and checkout…';
 if(run.status==='failed')return run.agentStartedAt||run.prId?'The agent stopped with an error. Read the details before retrying.':`${AGENT_NAMES[run.agent]||'The agent'} did not start. No work was done by this run.`;
 if(run.status==='completed')return runAction(run)==='explain'?'Explanation ready below.':`${AGENT_NAMES[run.agent]||'Codex'} finished. The report covers changes, tests and anything still blocked. It does not mean anything merged.`;
 if(run.status==='interrupted')return 'The local service stopped while this run was active.';
 return 'Stopped before completion.';
}
function runSummary(run){
 if(run.projectResult?.summary)return run.projectResult.summary;
 if(run.error)return run.error;
 if(run.issueShortlist)return issueRunResult(run);
 return runExplanation(run);
}
const STAGE_STATUS={prepare:'Getting ready',review:'Reviewing the change',repair:'Repairing',checks:'Checking CI and reviews',delivery:'Checking delivery gates'};
function runLogEntries(run){return run.progress?.length?run.progress:run.output?[{text:run.output,at:run.lastActivityAt||run.startedAt}]:[];}
function runLiveLine(run){
 const entries=run.progress||[],stage=entries.at(-1)?.stage;
 const note=[...entries].reverse().find(e=>e.stage!=='result'&&!isCommandEntry(run,e));
 const line=stripStage(note?.text||'').split('\n').find(l=>l.trim())||'';
 return `<p class="run-live-line" role="status"><span class="spinner tiny" aria-hidden="true"></span><span><strong>${esc(STAGE_STATUS[stage]||run.phase||'Working')}</strong>${line?` <span>${esc(line.length>180?line.slice(0,177)+'...':line)}</span>`:''}</span></p>`;
}
function runResult(run,report=runReport(run),scoped=false){
 if(run.status==='running')return runLiveLine(run);
 const explain=runAction(run)==='explain';
 if(report)return `<section class="run-result"><h4>${explain?'What this PR does':'Agent report'}</h4><div class="markdown">${markdown(report.replace(/^\s*https:\/\/github\.com\/\S+\/pull\/\d+[ \t]*\n/,''))}</div></section>`;
 const missing=scoped&&runReport(run)?'The report does not mention this PR.':run.status==='completed'?`The agent finished without writing ${explain?'an explanation':'a report'}.`:`The agent stopped before writing ${explain?'an explanation':'a report'}.`;
 return `<p class="run-result-missing">${icon('alert')}${missing}</p>`;
}
function agentLogEntry(run,log,key){
 const text=String(log.text||''),lines=text.split('\n'),time=`<time>${esc(exactTime(log.at))}</time>`;
 if(!isCommandEntry(run,log)||lines.length<=6&&text.length<=600)return `<div class="log-entry">${time}<pre>${esc(text)}</pre></div>`;
 const head=lines[0].length>200?lines[0].slice(0,200)+'...':lines[0];
 return `<div class="log-entry is-command">${time}<pre>${esc(head)}</pre><details class="log-more" data-key="${esc(key)}" ${isOpen(key)?'open':''}><summary>Show full output (${lines.length} ${lines.length===1?'line':'lines'})</summary><pre>${esc(text)}</pre></details></div>`;
}
function agentLog(run,entries,key){
 const shown=entries.filter(e=>e.text).slice(-40);
 return `<details class="agent-log" data-key="${esc(key)}" ${isOpen(key)?'open':''}><summary><span class="when-closed">Show agent log</span><span class="when-open">Hide agent log</span></summary>${shown.length?`${entries.length>shown.length?`<p class="hint">Showing the last ${shown.length} of ${entries.length} entries.</p>`:''}${shown.map((log,i)=>agentLogEntry(run,log,`${key}-${log.at||''}-${i}`)).join('')}`:'<p class="hint">No agent activity was recorded.</p>'}</details>`;
}
function journeyStrip(run){
 if(!run||run.issueTask||!['autopilot','loop','repair','chain'].includes(run.action))return '';
 const steps=journeySteps(run),active=steps.find(s=>['active','finished','failed','stopped'].includes(s.state));
 const chosen=steps.find(s=>s.id===journeySelection.get(run.id))||active||steps[0];
 const names={active:'In progress',visited:'Done',waiting:'Not reached',finished:'Finished',failed:'Failed',stopped:'Stopped'};
 const icons={prepare:'terminal',review:'eye',repair:'wrench',checks:'check',delivery:'rocket',result:'gem'};
 const legacy=!run.progress?.length;
 const logs=chosen.logs.length?chosen.logs:legacy&&chosen.id===active?.id?[{text:run.error||run.output||'Waiting for agent activity.',at:run.lastActivityAt||run.startedAt}]:[];
 return `<div class="journey" aria-label="Run stages">${steps.map(s=>`<button type="button" class="journey-step is-${s.state} ${s.id===chosen.id?'chosen':''}" data-do="journeyStage" data-run="${esc(run.id)}" data-stage="${s.id}" aria-pressed="${s.id===chosen.id}"><span class="journey-node">${icon(icons[s.id])}</span><strong>${s.label}</strong><small>${names[s.state]}</small></button>`).join('')}</div>
 <div class="journey-logs"><div class="row-between"><strong>${chosen.label}</strong>${journeySelection.has(run.id)?`<button class="link-button" data-do="journeyFollow" data-run="${esc(run.id)}">Follow live progress</button>`:'<small class="muted">Following live progress</small>'}</div>${logs.length?logs.slice(-8).map(log=>`<div class="log-entry"><time>${esc(exactTime(log.at))}</time><pre>${esc(log.text)}</pre></div>`).join(''):'<p class="hint">No activity recorded for this stage yet.</p>'}</div>`;
}
function runBody(run){
 const running=run.status==='running';
 return `${journeyStrip(run)}
 <div class="run-meta"><code>${esc(run.command||runTitle(run))}</code><span>Started ${esc(exactTime(run.startedAt))}</span>${run.finishedAt?`<span>Took ${duration(run.startedAt,run.finishedAt)}</span>`:running?`<span>Running for ${duration(run.startedAt)}</span>`:''}${run.lastActivityAt&&running?`<span>Last activity ${relative(run.lastActivityAt)}</span>`:''}${run.permissions?`<span>${run.permissions.publish?'Push allowed':'Local only'}${run.permissions.merge?' · landing allowed':''}${run.permissions.markReady?' · may mark drafts ready':''}</span>`:''}${runAgentLabel(run)?`<span>${esc(runAgentLabel(run))}</span>`:''}</div>
 ${run.error?`<div class="callout ruby">${icon('alert')}<div><strong>What went wrong</strong><p>${esc(run.error)}</p>${/ENOENT/.test(run.error)?`<p>The server could not find ${AGENT_NAMES[run.agent]||'the agent'}. The agent never started.</p>`:''}${run.exitCode!=null?`<small>Exit code ${esc(run.exitCode)}</small>`:''}</div></div>`:''}
 ${run.projectResult?`<div class="callout ${run.projectResult.outcome==='completed'?'emerald':'topaz'}">${icon(run.projectResult.outcome==='completed'?'check':'alert')}<div><strong>${run.projectResult.outcome==='completed'?'Reported complete':'Reported blocked'}</strong><p>${esc(run.projectResult.summary)}</p></div></div>`:''}
 <div class="report">${runResult(run)}${run.patch?`<h4>Patch</h4><pre class="log">${esc(run.patch)}</pre>`:''}${run.workspace?`<p class="hint">Worktree <code>${esc(run.workspace)}</code></p>`:''}${agentLog(run,runLogEntries(run),'log-'+run.id)}</div>
 ${run.diagnostics?`<details class="report" data-key="diag-${esc(run.id)}" ${isOpen('diag-'+run.id,run.status==='failed')?'open':''}><summary>Diagnostics</summary><pre class="log">${esc(run.diagnostics)}</pre></details>`:''}`;
}
function runCard(run,{heading='Latest run'}={}){
 const [label,tone]=runStatus(run.status),running=run.status==='running';
 return `<section class="run-card tone-${tone}" aria-live="${running?'polite':'off'}">
  <header><span class="run-icon">${icon(ACTIONS[runAction(run)]?.icon||'sparkles')}</span><div><small>${esc(heading)}</small><h3>${esc(runTitle(run))}</h3><p>${esc(runExplanation(run))}</p></div><div class="run-head-actions">${badge(label,tone)}${running?`<button class="button ghost small" data-do="stopRun" data-id="${esc(run.id)}">${icon('stop')}Stop</button>`:''}</div></header>
  ${runBody(run)}
 </section>`;
}

/* New issues */
function issueRuns(p){return state.runs.filter(r=>r.kind==='command'&&r.scope?.includes(p.repo)&&(r.issueTask||['launch','train'].includes(r.action)));}
function issueLaunchBlock(p=project()){return p?.contributionPaused?'Contributions are paused for this project. Find issues still works; Launch needs contributions resumed.':p?.repairOnly?'This project allows repairs only. New contributions are disabled.':'';}
function eligibleIssues(p){if(issueLaunchBlock(p))return [];const run=issueRuns(p)[0];return (run?.status==='completed'?run.issueShortlist?.issues||[]:[]).filter(i=>i.status==='ready');}
function issueWorkspace(p){
 const runs=issueRuns(p),run=runs[0],ready=eligibleIssues(p),busy=isBusy(),block=issueLaunchBlock(p);
 const selected=(issueSelections.get(p.id)||[]).filter(url=>ready.some(i=>i.url===url));issueSelections.set(p.id,selected);
 if(run&&!expandedIssueRuns.has('auto:'+run.id)){expandedIssueRuns.add('auto:'+run.id);expandedIssueRuns.add(run.id);}
 return `<section class="issue-hero panel">
  <div class="issue-steps">
   <div class="issue-step ${run?'done':'current'}"><span>1</span><div><strong>Find issues</strong><small>The agent screens up to 15 open issues for ownership, overlap and readiness. Read-only.</small></div></div>
   <div class="issue-step ${ready.length?selected.length?'done':'current':''}"><span>2</span><div><strong>Pick what’s available</strong><small>${ready.length?`${plural(ready.length,'issue')} available in the latest search.`:'Available issues appear in the search results below.'}</small></div></div>
   <div class="issue-step ${selected.length?'current':''}"><span>3</span><div><strong>Launch</strong><small>Implement and validate. PRs are published only if you allow it.</small></div></div>
  </div>
  <div class="issue-actions"><button class="button ${ready.length?'ghost':'primary'}" data-do="findIssues" ${busy?'disabled':''}>${icon('search')}${run?'Search again':'Find issues'}</button><button class="button primary" data-do="launchIssues" ${!selected.length||busy||block?'disabled':''}>${icon('rocket')}Launch${selected.length?` ${selected.length} selected`:''}</button></div>
  ${block?`<p class="hint">${icon('alert')}${esc(block)}</p>`:busy?`<p class="hint">${icon('clock')}Another agent is running. You can start once it finishes.</p>`:''}
 </section>
 ${!run?emptyState('search','No searches yet','Use <strong>Find issues</strong> to look for eligible work in this project.'):''}
 ${issueRunHistory(runs,p)}`;
}
function issueRunResult(run){
 if(run.status==='running')return 'In progress';
 if(run.status==='stopped')return 'Stopped before completion';
 if(run.status==='failed')return 'Could not complete';
 if(run.status==='interrupted')return 'Interrupted';
 if(!run.issueShortlist)return run.issueTask==='implement'?'Finished · read the report':'No issue list returned';
 const issues=run.issueShortlist.issues||[],ready=issues.filter(i=>i.status==='ready').length;
 return `${ready} available · ${issues.length-ready} ruled out`;
}
function issueRunHistory(runs,p){
 if(!runs.length)return '';
 return `<section class="panel issue-run-history"><header class="panel-head"><h3>Searches and launches</h3><span class="count">${runs.length}</span></header><div class="table-scroll"><table class="data-table"><thead><tr><th>Started</th><th>Run</th><th>Result</th><th>Action</th></tr></thead><tbody>${runs.map(r=>{const expanded=r.status==='running'||expandedIssueRuns.has(r.id);return `<tr><td>${esc(exactTime(r.startedAt))}</td><td>${r.issueTask==='implement'?'Launch':r.issueTask==='discover'?'Find issues':esc(ACTIONS[r.action]?.label||r.action)}</td><td>${r.status==='running'?'<span class="run-status-running" role="status"><i aria-hidden="true"></i>In progress</span>':esc(issueRunResult(r))}</td><td class="issue-run-actions">${r.status==='running'?`<button class="button amber compact" data-command-stop="${esc(r.id)}">Stop</button>`:`<button class="link-button" data-do="toggleIssueRun" data-id="${esc(r.id)}" aria-expanded="${expanded}" aria-controls="issue-run-${esc(r.id)}">${expanded?'Hide details':'View details'} ${icon(expanded?'down':'right')}</button>`}</td></tr>${expanded?`<tr class="issue-run-expanded" id="issue-run-${esc(r.id)}"><td colspan="4"><div class="issue-run-detail">${issueRunDetails(r,p)}</div></td></tr>`:''}`;}).join('')}</tbody></table></div></section>`;
}
function issueRunDetails(run,p){
 const selected=new Set(issueSelections.get(p.id)||[]),latest=issueRuns(p)[0]?.id===run.id,block=issueLaunchBlock(p);
 const issues=[...(run.issueShortlist?.issues||[])].sort((a,b)=>Number(b.status==='ready')-Number(a.status==='ready'));
 const results=run.issueShortlist?`<p class="issue-result-summary">${esc(run.issueShortlist.summary)}</p><div class="issue-result-list">${issues.map(i=>{const pickable=i.status==='ready'&&!block&&latest;return `<label class="issue-result ${i.status==='ready'?'is-ready':'is-unavailable'}">${pickable?`<input type="checkbox" data-change="selectIssue" value="${esc(i.url)}" aria-label="Select issue ${esc(i.number)}" ${selected.has(i.url)?'checked':''}>`:`<span class="issue-marker">${gemDot(i.status==='ready'?'green':'muted')}</span>`}<span class="issue-body"><span class="issue-title"><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">#${esc(i.number)} · ${esc(i.title)}</a>${badge(i.status==='ready'?'Available':i.status==='blocked'?'Blocked':'Needs assessment',i.status==='ready'?'green':i.status==='blocked'?'amber':'muted')}</span><small>${esc(i.reason||'Eligibility has not been verified yet.')}</small></span></label>`;}).join('')}</div>${!latest&&issues.some(i=>i.status==='ready')?'<p class="hint">Only the latest search can be launched. Search again for fresh results.</p>':''}`:'';
 const log=run.status==='running'||!run.issueShortlist?`<pre class="issue-live-log" aria-live="polite">${esc(run.output||(run.status==='running'?'Waiting for activity…':'No activity recorded.'))}</pre>`:'';
 const resume=run.issueTask==='implement'&&!run.abandonedAt&&run.status!=='running'?`<div class="callout sapphire">${icon('rocket')}<div><strong>${run.savedWork?'Saved locally · not published':'Continue this contribution'}</strong><p>${run.savedWork?esc(run.savedWork.commit+' · '+run.savedWork.path):'Pulsar can resume this work and publish a PR once the required checks pass.'}</p><button class="button primary small" data-do="issuePublish" data-id="${esc(run.id)}" ${issueLaunchBlock(p)||isBusy()?'disabled':''}>Review &amp; publish PR</button></div></div>`:'';
 return `${run.abandonedAt?'<p class="issue-result-summary">Contribution dropped. Saved local work is kept; no PR will be published.</p>':''}${resume}${run.error?`<p class="error-text">${esc(run.error)}</p>`:''}${results}${log}${run.diagnostics?`<details class="report" data-key="idiag-${esc(run.id)}" ${isOpen('idiag-'+run.id)?'open':''}><summary>Diagnostics</summary><pre class="log">${esc(run.diagnostics)}</pre></details>`:''}`;
}

/* All projects: one action across the queue */
const BATCH_ACTIONS={prs:['status','repair','learn'],issues:['launch','train']};
function batchSkip(p,command){return p.contributionPaused&&command!=='status'?'Paused':['launch','train'].includes(command)&&p.repairOnly?'Repair only':'';}
function allProjectsWorkspace(){
 const eligible=state.projects.filter(p=>p.queueTracked!==false);
 const head=`<header class="ws-header"><div class="ws-identity"><span class="ws-all-icon">${icon('layers')}</span><div><h1>All projects</h1><p>Run one action across your contribution queue, or pick a project to work PR by PR.</p></div></div><div class="ws-header-actions">${projectSelect('scope-select')}</div></header>
 ${workspaceTabs(state.prs.filter(p=>p.state==='OPEN'&&eligible.some(e=>e.repo.toLowerCase()===p.repo.toLowerCase())).length)}`;
 if(ui.tab==='live')return `${head}<div id="workspace-panel" role="tabpanel" aria-labelledby="tab-live">${liveWorkspace()}</div>`;
 if(ui.tab==='receipt')return `${head}<div id="workspace-panel" role="tabpanel" aria-labelledby="tab-receipt">${receiptWorkspace()}</div>`;
 const actions=BATCH_ACTIONS[ui.tab];
 const d=ui.batch;if(!actions.includes(d.command))d.command=actions[ui.tab==='prs'?1:0];
 const batch=(state.batches||[]).find(b=>actions.includes(b.command));
 const chosen=d.mode==='all'?eligible:eligible.filter(p=>d.ids.has(p.id));
 const runnable=chosen.filter(p=>!batchSkip(p,d.command));
 const running=batch?.status==='running',busy=isBusy();
 const openCount=p=>state.prs.filter(r=>r.repo.toLowerCase()===p.repo.toLowerCase()&&r.state==='OPEN').length;
 return `${head}
 <div id="workspace-panel" role="tabpanel" aria-labelledby="tab-${ui.tab}">
 <form id="batch-form" class="panel batch-form">
  <div class="batch-step"><span class="step-num">1</span><div class="batch-step-body"><h3>What should the agent do?</h3>
   <div class="choice-grid">${actions.map(a=>`<label class="choice ${d.command===a?'chosen':''}"><input type="radio" name="batch-command" value="${a}" data-change="batchCommand" ${d.command===a?'checked':''}><span class="choice-icon">${icon(ACTIONS[a].icon)}</span><span><strong>${ACTIONS[a].label}</strong><small>${a==='status'?'Refresh PRs, checks and reviews. Read-only.':a==='repair'?'Fix existing PRs and validate the repairs. No new PRs.':a==='learn'?'Study PR outcomes and improve project guidance.':esc(ACTIONS[a].desc)}</small></span></label>`).join('')}</div>
  </div></div>
  <div class="batch-step"><span class="step-num">2</span><div class="batch-step-body"><h3>Which projects?</h3>
   ${segmented('batchMode',[['all',`All eligible`,eligible.length],['selected','Choose',d.ids.size||'']],d.mode)}
   <p class="hint">${runnable.length===chosen.length?`${plural(runnable.length,'project')} will run, one at a time.`:`${plural(runnable.length,'project')} will run. ${chosen.length-runnable.length} skipped by project rules (shown below).`}</p>
  </div></div>
  ${['repair','launch','train'].includes(d.command)?`<div class="batch-step"><span class="step-num">3</span><div class="batch-step-body"><h3>Permissions</h3>
   <label class="switch-row"><input type="checkbox" data-change="batchPublish" role="switch" ${d.publish?'checked':''}><span class="switch" aria-hidden="true"></span><span><strong>${d.command==='repair'?'Push verified repairs':'Push changes and publish eligible PRs'}</strong><small>Off: everything stays local. Project limits and pauses always apply.</small></span></label>
   ${d.command==='launch'?segmented('batchNext',[['true','At most one new PR per project'],['false','Fill available slots']],String(d.next)):''}
  </div></div>`:''}
  <div class="batch-run"><button class="button primary large" type="submit" ${busy||!runnable.length?'disabled':''}>${icon('play')}${busy?'An agent is running':`Run ${ACTIONS[d.command].label} on ${plural(runnable.length,'project')}`}</button>${running?`<button type="button" class="button ghost" data-do="stopBatch" data-id="${esc(batch.id)}">${icon('stop')}Stop all</button>`:''}</div>
 </form>
 <section class="panel"><header class="panel-head"><h3>${batch?`${ACTIONS[batch.command]?.label} · ${esc(exactTime(batch.startedAt))}`:'Projects'}</h3>${batch?badge(runStatus(batch.status)[0],runStatus(batch.status)[1]):''}${batch&&!running?'<span class="toolbar-spacer"></span><button class="link-button" data-do="nav" data-page="activity">All runs in Activity '+icon('arrow')+'</button>':''}</header>
 <div class="table-scroll"><table class="data-table project-table"><thead><tr><th class="col-check"><span class="sr-only">Include</span></th><th>Project</th><th>Open / limit</th><th>Status</th><th>Result</th></tr></thead><tbody>${eligible.map(p=>batchRow(p,batch,d)).join('')}</tbody></table></div></section>
 </div>`;
}
function batchRow(p,batch,d){
 const item=batch?.projects.find(x=>x.projectId===p.id),run=item?.runId&&state.runs.find(r=>r.id===item.runId),key=(batch?.id||'')+p.id,expanded=expandedBatchRows.has(key);
 const skip=batchSkip(p,d.command),included=d.mode==='all'||d.ids.has(p.id);
 const open=state.prs.filter(r=>r.repo.toLowerCase()===p.repo.toLowerCase()&&r.state==='OPEN');
 const [label,tone]=item?runStatus(item.status):['',''];
 return `<tr class="${included?'':'excluded'}"><td class="col-check"><input type="checkbox" data-change="batchProject" value="${esc(p.id)}" ${included?'checked':''} aria-label="Include ${esc(p.name)}"></td>
  <td><button class="project-link" data-do="openProject" data-id="${esc(p.id)}">${projectLogo(p,'sm')}<span><strong>${esc(p.name)}</strong><small>${esc(p.repo)}</small></span></button>${skip&&included?`<span class="tag tone-muted" title="Skipped for ${esc(ACTIONS[d.command].label)}">${esc(skip)} · skipped</span>`:''}</td>
  <td>${p.observedAt?open.length:'-'}${p.contributionLimit?` / ${p.contributionLimit}`:''}${p.contributionLimit&&open.length>=p.contributionLimit?' <span class="tag tone-topaz">Full</span>':''}</td>
  <td>${item?`${item.status==='running'?'<span class="spinner tiny" aria-hidden="true"></span>':''}${badge(label,tone)}${['running','queued'].includes(item.status)?`<button class="link-button" data-do="stopBatch" data-id="${esc(batch.id)}" data-project="${esc(p.id)}">Stop</button>`:''}`:'<span class="muted">-</span>'}</td>
  <td class="result-cell">${item?`<span>${esc(item.reason||(item.status==='completed'?'Finished · see report':item.status==='running'?run?.phase||'Preparing…':item.status==='queued'?'Waiting to start':'-'))}</span>${item.runId||item.reason?`<button class="link-button" data-do="toggleBatchRow" data-id="${esc(key)}" aria-expanded="${expanded}">${expanded?'Hide':'Details'}</button>`:''}`:'<span class="muted">-</span>'}</td></tr>
  ${expanded?`<tr class="expanded-row"><td colspan="5">${run?runBody(run):`<p class="hint">${esc(item?.reason||'No project activity recorded yet.')}</p>`}</td></tr>`:''}`;
}

/* ───────────────────────── Pull requests ───────────────────────── */

function prsPage(){
 if(!loaded)return loadingBlock('Loading pull requests…');
 const p=project();
 const scoped=state.prs.filter(pr=>(p?pr.repo.toLowerCase()===p.repo.toLowerCase():projectByRepo(pr.repo)));
 const open=scoped.filter(pr=>pr.state==='OPEN'),merged=scoped.filter(pr=>pr.state==='MERGED'||pr.acceptance),unmerged=scoped.filter(pr=>pr.state==='CLOSED'&&!pr.acceptance);
 let rows=ui.prState==='merged'?merged:ui.prState==='unmerged'?unmerged:open;
 if(ui.prState==='open'&&ui.prNeedsYou)rows=rows.filter(needsYou);
 const q=ui.prQuery.toLowerCase();
 if(q)rows=rows.filter(pr=>`${pr.title} ${pr.number} ${pr.repo} ${projectNameByRepo(pr.repo)}`.toLowerCase().includes(q));
 rows=[...rows].sort(ui.prState==='open'?(a,b)=>Number(needsYou(b))-Number(needsYou(a))||byUpdated(a,b):(a,b)=>String(b.mergedAt||b.updatedAt||'').localeCompare(String(a.mergedAt||a.updatedAt||'')));
 const shown=rows.slice(0,ui.prLimit);
 return `${pageHeader('Pull requests',p?`Your PRs in <strong>${esc(p.name)}</strong>.`:'Every PR you’ve authored across your projects.',`<button class="button ghost" data-do="trackPR">${icon('plus')}Track a PR</button>`)}
 <div class="toolbar">
  ${segmented('prState',[['open','Open',open.length],['merged','Merged',merged.length||''],['unmerged','Closed · not merged',unmerged.length||'']],ui.prState)}
  ${ui.prState==='open'?`<button class="chip ${ui.prNeedsYou?'on':''}" data-do="toggleNeedsYou" aria-pressed="${ui.prNeedsYou}">${gemDot('amber')}Needs you <span class="count">${open.filter(needsYou).length}</span></button>`:''}
  <span class="toolbar-spacer"></span>
  ${projectSelect('prs-project')}
  <label class="search">${icon('search')}<input id="pr-search" data-input="prQuery" placeholder="Search title or number…" value="${esc(ui.prQuery)}" aria-label="Search pull requests"><kbd>/</kbd></label>
 </div>
 ${ui.historyLoading?`<p class="hint pad">${icon('refresh','spin')}Loading closed PR history from GitHub…</p>`:''}
 ${ui.historyError?`<p class="error-text pad" role="alert">${esc(ui.historyError)}</p>`:''}
 ${p?.historyIncomplete&&ui.prState!=='open'?'<p class="hint pad">Showing the most recent 1,000 closed PRs.</p>':''}
 <section class="panel"><div class="pr-table" role="list">${shown.map(prsRow).join('')||emptyState(q?'search':'pr',q?'No matching pull requests':ui.historyLoading?'Loading…':ui.prState==='open'?(ui.prNeedsYou?'Nothing needs you':'No open pull requests'):'Nothing here yet',q?'Try a different title or PR number.':ui.prState==='open'?'Nice. Everything is moving on its own.':'Closed PRs load from GitHub when you open this view.')}</div>
 ${rows.length>ui.prLimit?`<button class="load-more" data-do="morePRs">Show more · ${ui.prLimit} of ${rows.length}</button>`:''}</section>
 <p class="footnote">GitHub observations of PRs authored by ${esc(connections.github?.login||'you')}. A status is not a complete review.</p>`;
}
function prsRow(pr){
 const p=projectByRepo(pr.repo),st=pr.acceptance?{label:'Credited upstream',tone:'green'}:currentPRStatus(pr),next=nextAction(pr),mine=next.owner==='You';
 return `<button class="pr-line ${mine?'mine':''}" role="listitem" data-do="prDetail" data-id="${esc(pr.id)}">
  ${p?projectLogo(p,'sm'):'<span class="logo logo-sm"></span>'}
  <span class="pr-line-main"><strong>${esc(pr.title)}</strong><small>${esc(p?.name||pr.repo)} · #${pr.number} · ${pr.state==='OPEN'?`checked ${relative(pr.observedAt)}`:pr.mergedAt?`merged ${relative(pr.mergedAt)}`:`updated ${relative(pr.updatedAt)}`}</small></span>
  <span class="pr-line-signals">${badge(st.label,st.tone)}${pr.state==='OPEN'?ciBadge(pr):''}</span>
  ${pr.state==='OPEN'?`<span class="pr-line-next ${mine?'mine':''}"><small>${mine?'Your move':`Waiting on ${esc(next.owner.toLowerCase())}`}</small>${esc(next.label)}</span>`:`<span class="pr-line-next"><small>Change</small><span class="diffstat"><b class="add">+${pr.additions||0}</b> <b class="del">−${pr.deletions||0}</b></span></span>`}
  ${icon('right','row-chevron')}
 </button>`;
}
async function loadHistory(force=false){
 if(ui.historyLoading)return;
 const p=project(),targets=(p?[p]:state.projects.filter(q=>q.provider==='github'&&q.observedAt)).filter(q=>force||!q.historyObservedAt);
 if(!targets.length)return;
 ui.historyLoading=true;ui.historyError='';render();
 try{for(const t of targets){if(t.provider!=='github')throw new Error('GitLab history is not connected.');await api(`/api/projects/${t.id}/history`,{});}await load();}
 catch(e){ui.historyError=e.message;}
 finally{ui.historyLoading=false;render();}
}

/* PR detail drawer */
function prDetail(id){
 const draw=()=>{
  const pr=state.prs.find(p=>p.id===id);if(!pr)return '<p>This PR is no longer available.</p>';
  const p=projectByRepo(pr.repo),st=currentPRStatus(pr),next=nextAction(pr),runs=state.runs.filter(r=>r.prId===pr.id),reviews=reviewActivity(pr),checks=projectChecks(pr);
  const e=evidenceCache.get(id);
  return `<header class="drawer-head">${p?projectLogo(p,'md'):''}<div><small>${esc(p?.name||pr.repo)} · #${pr.number}</small><h2 id="dialog-title">${esc(pr.title)}</h2><div class="drawer-meta">${badge(pr.acceptance?'Credited upstream':st.label,pr.acceptance?'green':st.tone)}${pr.state==='OPEN'?ciBadge(pr):''}<code>${esc(pr.headRefOid?.slice(0,7)||'')}</code><span class="diffstat"><b class="add">+${pr.additions||0}</b> <b class="del">−${pr.deletions||0}</b></span><a href="${esc(pr.url)}" target="_blank" rel="noopener noreferrer">GitHub ${icon('external')}</a></div></div></header>
  <div class="next-step ${next.owner==='You'?'mine':''}"><small>${next.owner==='You'?'Your move':next.owner==='None'?'Done':`Waiting on ${esc(next.owner.toLowerCase())}`}</small><strong>${esc(next.label)}</strong><p>${esc(next.detail)}</p>${pr.state==='OPEN'&&p?`<button class="button ${next.action?'primary':'ghost'} small" data-do="workOnPR" data-id="${esc(pr.id)}">${icon('workspace')}Open in workspace</button>`:''}</div>
  ${pr.acceptance?`<div class="callout emerald">${icon('check')}<div><strong>Merged upstream · contribution credited</strong><p>${esc(pr.acceptance.reason)} The original PR is closed on GitHub.</p><a href="${esc(pr.acceptance.url)}" target="_blank" rel="noopener noreferrer">View evidence ${icon('external')}</a></div></div>`:''}
  ${pr.error?`<div class="callout topaz">${icon('alert')}<div><p>${esc(pr.error)}</p></div></div>`:''}
  <section class="drawer-section"><h3>Latest CI runs</h3>${pr.state!=='OPEN'?'<p class="hint">Checks are shown for open PRs.</p>':!e?`<p class="hint">${icon('refresh','spin')}Fetching the latest runs for ${esc(pr.headRefOid?.slice(0,7)||'this commit')}…</p>`:e.failed?'<p class="hint">Could not load workflow runs. Close and reopen to retry.</p>':e.ciError?'<p class="hint">GitHub did not return workflow runs.</p>':!e.workflows?.length?'<p class="hint">No GitHub Actions runs for this commit.</p>':`<ul class="check-list">${e.workflows.map(w=>{const s=w.status==='completed'?w.conclusion:w.status;return `<li>${gemDot(s==='success'?'green':['in_progress','queued','pending'].includes(s)?'purple':s==='skipped'||s==='neutral'?'muted':'red')}<span><strong>${esc(w.name)}</strong><small>${esc(String(s||'unknown').replaceAll('_',' '))} · attempt ${esc(w.attempt)} · ${relative(w.updatedAt||w.startedAt)}</small></span><a href="${esc(/^https:\/\//.test(w.url||'')?w.url:pr.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(w.name)} run">${icon('external')}</a></li>`;}).join('')}</ul>`}
   ${checks.length&&!e?.workflows?.length?`<details class="report" data-key="checks-${esc(pr.id)}" ${isOpen('checks-'+pr.id)?'open':''}><summary>${plural(checks.length,'reported check')}</summary><ul class="check-list">${checks.map(c=>`<li>${gemDot(/SUCCESS/i.test(c.status)?'green':/FAIL|ERROR|TIMED/i.test(c.status)?'red':'muted')}<span><strong>${esc(c.name)}</strong><small>${esc(String(c.status).toLowerCase().replaceAll('_',' '))}</small></span></li>`).join('')}</ul></details>`:''}
   ${pr.state==='OPEN'?`<a class="link-button" href="${esc(pr.url)}/checks" target="_blank" rel="noopener noreferrer">All checks on GitHub ${icon('external')}</a>`:''}
  </section>
  <section class="drawer-section"><h3>Reviews</h3>${reviews.length?`<ul class="check-list">${reviews.map(r=>`<li>${gemDot(r.state==='APPROVED'?'green':'amber')}<span><strong>${esc(r.login)}${r.bot?' <em>bot</em>':''}</strong><small>${r.state==='APPROVED'?'Approved':'Changes requested'}${r.at?' · '+relative(r.at):''}${r.earlier?' · on an earlier commit':''}</small></span>${r.url?`<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open review">${icon('external')}</a>`:''}</li>`).join('')}</ul>`:'<p class="hint">No approvals or change requests yet.</p>'}
   ${pr.reviewRequests?.length?`<p class="hint">Review requested from ${esc(pr.reviewRequests.map(r=>r.login||r.name||r.slug||'reviewer').join(', '))}.</p>`:''}
   ${e?.rabbit||prSignals(pr).codeRabbit.label!=='Not reported'?`<p class="hint">CodeRabbit: ${esc(prSignals(pr).codeRabbit.label)}${prSignals(pr).codeRabbit.reviewLabel&&prSignals(pr).codeRabbit.reviewLabel!=='No review reported'?' · '+esc(prSignals(pr).codeRabbit.reviewLabel):''}. A passing check does not mean every finding is resolved.</p>`:''}
  </section>
  ${pr.state==='OPEN'?`<section class="drawer-section"><h3>Quick local check</h3><p class="hint">Runs on your machine in an isolated worktree. Nothing is posted, pushed or merged.</p><div class="row-actions"><button class="button ghost small" data-do="localRun" data-id="${esc(pr.id)}" data-kind="review" ${isBusy()?'disabled':''}>${icon('eye')}Review</button><button class="button ghost small" data-do="localRun" data-id="${esc(pr.id)}" data-kind="deep" ${isBusy()?'disabled':''}>${icon('sparkles')}Deep review</button><button class="button ghost small" data-do="localRun" data-id="${esc(pr.id)}" data-kind="fix" ${isBusy()?'disabled':''}>${icon('wrench')}Prepare local repair</button></div>
   ${runs.map(r=>`<article class="local-run"><div class="row-between"><strong>${esc(ACTIONS[r.action]?.label||r.action)}</strong>${badge(runStatus(r.status)[0],runStatus(r.status)[1])}${r.head&&r.head!==pr.headRefOid?badge('Older commit','amber'):''}<time>${relative(r.startedAt)}${runAgentLabel(r)?' · '+esc(runAgentLabel(r)):''}</time>${r.status==='running'?`<button class="link-button" data-do="stopRun" data-id="${esc(r.id)}">Stop</button>`:''}</div>${r.error?`<p class="error-text">${esc(r.error)}</p>`:''}${runResult(r)}${r.patch?`<pre class="log">${esc(r.patch)}</pre>`:''}${r.workspace?`<p class="hint">Worktree <code>${esc(r.workspace)}</code></p>`:''}${agentLog(r,runLogEntries(r),'local-'+r.id)}</article>`).join('')}
  </section>`:''}
  <section class="drawer-section"><h3>Pulsar runs</h3>${prActivityPanel(pr)}</section>`;
 };
 openModal(draw(),{kind:'drawer',label:'dialog-title',render:draw});
 const pr=state.prs.find(p=>p.id===id);
 if(pr?.state==='OPEN'&&!evidenceCache.has(id))api(`/api/prs/${id}/evidence`).then(fresh=>{const i=state.prs.findIndex(p=>p.id===id);if(i>=0)state.prs[i]=fresh;evidenceCache.set(id,fresh.evidence||{});refreshModal();}).catch(()=>{evidenceCache.set(id,{failed:true});refreshModal();});
}

/* ───────────────────────── Activity ───────────────────────── */

function activityPage(){
 if(!loaded)return loadingBlock('Loading activity…');
 const p=project(),batches=state.batches||[];
 const inBatch=new Set(batches.flatMap(b=>b.projects.map(x=>x.runId).filter(Boolean)));
 const matchesProject=entry=>!p||(entry.batch?entry.batch.projects.some(x=>x.projectId===p.id):runRepos(entry.run).some(r=>r.toLowerCase()===p.repo.toLowerCase()));
 let entries=[...batches.map(b=>({id:b.id,at:b.startedAt,batch:b,status:b.status})),...state.runs.filter(r=>!inBatch.has(r.id)).map(r=>({id:r.id,at:r.startedAt,run:r,status:r.status}))].filter(matchesProject).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 const counts={all:entries.length,running:entries.filter(e=>e.status==='running').length,attention:entries.filter(e=>['failed','interrupted','blocked'].includes(e.status)).length};
 if(ui.activityFilter==='running')entries=entries.filter(e=>e.status==='running');
 if(ui.activityFilter==='attention')entries=entries.filter(e=>['failed','interrupted','blocked'].includes(e.status));
 const shown=entries.slice(0,ui.activityLimit);
 let lastDay='';
 const timeline=shown.map(e=>{const day=dayLabel(e.at);const head=day!==lastDay?`<h4 class="day">${esc(day)}</h4>`:'';lastDay=day;return head+(e.batch?batchEntry(e.batch):runEntry(e.run));}).join('');
 const ids=new Set(state.prs.filter(pr=>!p||pr.repo.toLowerCase()===p.repo.toLowerCase()).map(pr=>pr.id));
 const events=state.events.filter(ev=>!p||ids.has(ev.prId)||(ev.type==='sync'&&ev.message.startsWith(p.name+':'))).slice(0,40);
 return `${pageHeader('Activity','Every run, what it did and what it found.',projectSelect('activity-project'))}
 <div class="toolbar">${segmented('activityFilter',[['all','All runs',counts.all],['running','Running',counts.running||''],['attention','Needs a look',counts.attention||'']],ui.activityFilter)}</div>
 <div class="activity-layout">
  <section class="timeline">${timeline||emptyState('activity',ui.activityFilter==='all'?'No runs yet':'Nothing here','Runs you start from a Workspace appear here with their reports.',ui.activityFilter==='all'?'<button class="button ghost" data-do="nav" data-page="workspace">'+icon('workspace')+'Go to Workspace</button>':'')}${entries.length>ui.activityLimit?`<button class="load-more" data-do="moreActivity">Show older · ${ui.activityLimit} of ${entries.length}</button>`:''}</section>
  <aside class="panel feed"><header class="panel-head"><h3>GitHub updates</h3><span class="live-label"><i></i>Live</span></header>${events.length?`<ol class="feed-list">${events.map(ev=>`<li class="feed-${esc(ev.type)}">${gemDot(ev.type==='merged'?'green':ev.type==='error'?'red':ev.type==='agent'?'purple':'muted')}<div><p>${esc(ev.message)}</p><time title="${esc(exactTime(ev.at))}">${relative(ev.at)}</time></div></li>`).join('')}</ol>`:'<p class="hint pad">Syncs, merges and new commits appear here.</p>'}</aside>
 </div>`;
}
function entryHead(id,ic,title,sub,status,tone){
 const expanded=expandedRuns.has(id)||status==='running';
 return `<button class="timeline-head" data-do="toggleRun" data-id="${esc(id)}" aria-expanded="${expanded}"><span class="timeline-icon tone-${tone}">${icon(ic)}</span><span class="timeline-title"><strong>${esc(title)}</strong><small>${sub}</small></span>${badge(runStatus(status)[0],tone)}${icon(expanded?'down':'right','row-chevron')}</button>`;
}
function runEntry(run){
 const [,tone]=runStatus(run.status),expanded=expandedRuns.has(run.id)||run.status==='running';
 const sub=`${new Date(run.startedAt).toLocaleTimeString(undefined,{timeStyle:'short'})} · ${run.status==='running'?`running ${duration(run.startedAt)}`:duration(run.startedAt,run.finishedAt)} · ${esc(runSummary(run)).slice(0,180)}`;
 return `<article class="timeline-item tone-${tone}">${entryHead(run.id,ACTIONS[runAction(run)]?.icon||'sparkles',runTitle(run),sub,run.status,tone)}${expanded?`<div class="timeline-body">${run.status==='running'?`<div class="row-actions"><button class="button ghost small" data-do="stopRun" data-id="${esc(run.id)}">${icon('stop')}Stop run</button></div>`:''}${runBody(run)}${run.issueShortlist?`<p class="issue-result-summary">${esc(run.issueShortlist.summary)}</p>`:''}</div>`:''}</article>`;
}
function batchEntry(b){
 const [,tone]=runStatus(b.status),expanded=expandedRuns.has(b.id)||b.status==='running';
 const done=b.projects.filter(x=>['completed','blocked','failed','stopped','interrupted'].includes(x.status)).length;
 const sub=`${new Date(b.startedAt).toLocaleTimeString(undefined,{timeStyle:'short'})} · ${plural(b.projects.length,'project')} · ${done} done${b.publish?' · push allowed':' · local only'}`;
 return `<article class="timeline-item tone-${tone}">${entryHead(b.id,ACTIONS[b.command]?.icon||'layers',`${ACTIONS[b.command]?.label||b.command} · ${b.projects.length>2?plural(b.projects.length,'project'):b.projects.map(x=>x.name).join(', ')}`,sub,b.status,tone)}
 ${expanded?`<div class="timeline-body">${b.status==='running'?`<div class="row-actions"><button class="button ghost small" data-do="stopBatch" data-id="${esc(b.id)}">${icon('stop')}Stop all</button></div>`:''}<ul class="batch-results">${b.projects.map(x=>{const run=x.runId&&state.runs.find(r=>r.id===x.runId),key=b.id+x.projectId,open=expandedBatchRows.has(key),[l,t]=runStatus(x.status);return `<li><div class="batch-result-head">${gemDot(t,x.status==='running'?'pulse':'')}<strong>${esc(x.name)}</strong>${badge(l,t)}<span class="batch-reason">${esc(x.reason||(x.status==='queued'?'Waiting to start':x.status==='running'?run?.phase||'Preparing…':''))}</span>${run?`<button class="link-button" data-do="toggleBatchRow" data-id="${esc(key)}" aria-expanded="${open}">${open?'Hide report':'Report'}</button>`:''}${['running','queued'].includes(x.status)&&b.status==='running'?`<button class="link-button" data-do="stopBatch" data-id="${esc(b.id)}" data-project="${esc(x.projectId)}">Stop</button>`:''}</div>${open&&run?`<div class="batch-result-body">${runBody(run)}</div>`:''}</li>`;}).join('')}</ul></div>`:''}</article>`;
}

/* ───────────────────────── Skills ───────────────────────── */

function skillGroupOf(doc){
 const id=doc.id;
 if(id.startsWith('.pulsar/'))return 'runs';
 if(id.startsWith('projects/'))return 'project:'+(doc.projectId||id.split('/')[1]);
 if(id.startsWith('references/'))return 'references';
 if(id.startsWith('playbooks/'))return 'playbooks';
 if(id.startsWith('integrations/')||id.startsWith('automations/'))return 'integrations';
 return 'core';
}
function skillGroupName(key){
 if(key==='runs')return 'Run notes';if(key==='references')return 'References';if(key==='playbooks')return 'Playbooks';if(key==='integrations')return 'Integrations & automations';if(key==='core')return 'Pulsar core';
 const id=key.slice(8),p=state.projects.find(x=>x.id===id);return p?.name||id.split('-').map(w=>w[0]?.toUpperCase()+w.slice(1)).join(' ');
}
async function loadSkills(){
 try{
  if(!ui.skillDocs){ui.skillDocs=await api('/api/skills');render();}
  if(ui.skillDocId&&ui.skillDoc?.id!==ui.skillDocId){ui.skillDoc=null;ui.skillError='';render();const d=await api('/api/skills/read?id='+encodeURIComponent(ui.skillDocId));if(ui.page==='skills'&&ui.skillDocId===d.id){ui.skillDoc=d;render();}}
 }catch(e){ui.skillError=e.message;render();}
}
function skillsPage(){
 if(ui.skillDocId)return skillDocPage();
 if(!ui.skillDocs)return `${pageHeader('Skills','The guidance your agent follows, shared and per project.')}${ui.skillError?`<p class="error-text">${esc(ui.skillError)}</p><button class="button ghost" data-do="nav" data-page="skills">Retry</button>`:loadingBlock('Loading the skill library…')}`;
 const groups=new Map();
 for(const d of ui.skillDocs){const g=skillGroupOf(d);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(d);}
 const order=['core','references','playbooks','integrations',...[...groups.keys()].filter(k=>k.startsWith('project:')).sort((a,b)=>skillGroupName(a).localeCompare(skillGroupName(b))),'runs'].filter(k=>groups.has(k));
 const p=project();
 if(!ui.skillGroup||!groups.has(ui.skillGroup))ui.skillGroup=p&&groups.has('project:'+p.id)?'project:'+p.id:'core';
 const q=ui.skillQuery.toLowerCase();
 const docs=(q?ui.skillDocs.filter(d=>skillGroupOf(d)!=='runs'||ui.skillGroup==='runs'):groups.get(ui.skillGroup)).filter(d=>!q||`${d.title} ${d.id}`.toLowerCase().includes(q)).sort((a,b)=>Number(b.kind==='Skill')-Number(a.kind==='Skill')||a.title.localeCompare(b.title));
 const nav=key=>`<button class="side-item ${ui.skillGroup===key&&!q?'active':''}" data-do="skillGroup" data-value="${esc(key)}">${key.startsWith('project:')?icon('folder'):key==='runs'?icon('clock'):key==='core'?icon('gem'):icon('book')}<span>${esc(skillGroupName(key))}</span><span class="count">${groups.get(key).length}</span></button>`;
 return `${pageHeader('Skills','The guidance your agent follows, shared and per project.')}
 <div class="skills-layout">
  <aside class="side-nav"><div class="side-label">Shared</div>${order.filter(k=>!k.startsWith('project:')&&k!=='runs').map(nav).join('')}<div class="side-label">Projects</div>${order.filter(k=>k.startsWith('project:')).map(nav).join('')}${groups.has('runs')?`<div class="side-label">History</div>${nav('runs')}`:''}</aside>
  <section class="skills-main">
   <label class="search wide">${icon('search')}<input id="skill-search" data-input="skillQuery" placeholder="Search every skill…" value="${esc(ui.skillQuery)}" aria-label="Search skills"><kbd>/</kbd></label>
   <h2 class="section-title">${q?`Results for “${esc(ui.skillQuery)}”`:esc(skillGroupName(ui.skillGroup))}<span class="count">${docs.length}</span></h2>
   ${ui.skillGroup==='runs'&&!q?'<p class="hint">Notes and receipts written by past runs. Useful for audits; not part of the guidance.</p>':''}
   <div class="doc-list">${docs.slice(0,ui.skillLimit).map(d=>`<button class="doc-item" data-do="skillDoc" data-id="${esc(d.id)}">${icon(d.kind==='Skill'?'gem':'file')}<span><strong>${esc(d.title)}</strong><small>${esc(d.id)}</small></span>${d.kind==='Skill'?'<span class="tag tone-amethyst">Skill</span>':''}${icon('right','row-chevron')}</button>`).join('')||emptyState('search','No skills found','Try a different search.')}</div>
   ${docs.length>ui.skillLimit?`<button class="load-more" data-do="moreSkills">Show more · ${ui.skillLimit} of ${docs.length}</button>`:''}
  </section>
 </div>`;
}
function skillDocPage(){
 const d=ui.skillDoc;
 return `<button class="back-link" data-do="skillBack">${icon('back')}All skills</button>
 ${d?`${pageHeader(d.title,`<code>${esc(d.id)}</code>`,`<button class="button ghost small" data-do="copy" data-text="${esc(d.content)}">${icon('copy')}Copy</button>`)}<article class="panel markdown">${markdown(d.content)}</article>`:ui.skillError?`<p class="error-text" role="alert">${esc(ui.skillError)}</p>`:loadingBlock('Opening document…')}`;
}
function inline(text){
 return esc(text).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g,'$1<em>$2</em>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}
function markdown(src){
 const lines=String(src).replace(/\r/g,'').split('\n'),out=[];let i=0;
 while(i<lines.length){
  const line=lines[i];
  if(/^```/.test(line)){const buf=[];i++;while(i<lines.length&&!/^```/.test(lines[i]))buf.push(lines[i++]);i++;out.push(`<pre class="log">${esc(buf.join('\n'))}</pre>`);continue;}
  const h=/^(#{1,4})\s+(.*)$/.exec(line);if(h){out.push(`<h${h[1].length+1}>${inline(h[2])}</h${h[1].length+1}>`);i++;continue;}
  if(/^\s*\|/.test(line)){const rows=[];while(i<lines.length&&/^\s*\|/.test(lines[i]))rows.push(lines[i++]);const cells=r=>r.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());const body=rows.filter(r=>!/^\s*\|[\s:|-]+\|\s*$/.test(r));out.push(`<div class="table-scroll"><table class="data-table"><thead><tr>${cells(body[0]).map(c=>`<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.slice(1).map(r=>`<tr>${cells(r).map(c=>`<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);continue;}
  if(/^\s*([-*]|\d+\.)\s+/.test(line)){const ordered=/^\s*\d+\./.test(line),items=[];while(i<lines.length&&/^\s*([-*]|\d+\.)\s+/.test(lines[i]))items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/,''));out.push(`<${ordered?'ol':'ul'}>${items.map(t=>`<li>${inline(t)}</li>`).join('')}</${ordered?'ol':'ul'}>`);continue;}
  if(/^>\s?/.test(line)){const buf=[];while(i<lines.length&&/^>\s?/.test(lines[i]))buf.push(lines[i++].replace(/^>\s?/,''));out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`);continue;}
  if(!line.trim()){i++;continue;}
  const buf=[];while(i<lines.length&&lines[i].trim()&&!/^(#{1,4}\s|```|\s*\||\s*([-*]|\d+\.)\s|>)/.test(lines[i]))buf.push(lines[i++]);
  out.push(`<p>${inline(buf.join(' '))}</p>`);
 }
 return out.join('');
}

/* ───────────────────────── Guide ───────────────────────── */

const journeyScenes={
 autopilot:[[0,'opened','Your agent opens the PR.','Pulsar takes it from here.',0,0,0],[1,'reviewing','Review finds two issues.','Repository guidance and surrounding code inform every finding.',2,0,0],[2,'repairing','Pulsar prepares a focused repair.','Two findings become one tested patch.',2,1,0],[1,'re-review','Review the new revision.','One issue remains. The loop continues.',1,1,0],[2,'repairing','One more repair.','Resolve the remaining issue without expanding scope.',1,2,0],[1,'all clear','Review gives the all clear.','No actionable findings remain on this revision.',0,2,0],[3,'checking','Now run the checks.','CI validates the same revision that passed review.',0,2,0],[4,'queued','Ready for the merge queue.','Required approvals and repository gates still apply.',0,2,0],[5,'merged','A small change. A real milestone.','Preview: the PR lands on main.',0,2,1]],
 loop:[[0,'opened','Your agent opens the PR.','The agent waits for actionable review feedback.',0,0,0],[1,'reviewing','Findings return to your agent.','Pulsar reviews; your agent owns the repairs.',2,0,0],[0,'repairing','Your agent repairs the change.','Feedback travels back to the agent, then a new revision returns.',2,1,0],[1,'re-review','Another pass. One issue left.','Every revision gets a fresh review.',1,1,0],[0,'repairing','Your agent repairs again.','The loop repeats until the review is clear.',1,2,0],[1,'all clear','All clear on the latest revision.','The agent hands the reviewed change to Checks.',0,2,0],[3,'checking','Checks prove the change.','The repair agent is bypassed in this mode.',0,2,0],[4,'queued','The queue takes over.','Approval gates are checked before landing.',0,2,0],[5,'merged','Your agent is free for the next idea.','Preview: the PR lands on main.',0,2,1]],
 chain:[[0,'5 linked PRs','Five changes. One connected journey.','Each PR depends on the one beneath it.',0,0,0],[1,'reviewing','Review every layer.','Check the changes and the contracts between them.',3,0,0],[2,'repairing','Repair the chain.','Fix findings while preserving dependency order.',3,1,0],[1,'all clear','All five reviews are clear.','Checks run against the updated revisions.',0,1,0],[3,'layer 3 failed','Layer three fails CI.','Dependent layers wait. Nothing skips a failed check.',0,1,2],[2,'repairing layer 3','Repair the failing layer.','Update the dependent revisions after the repair.',0,2,2],[1,'re-review','Review the repair and its dependents.','A changed revision needs fresh evidence.',0,2,0],[3,'all checks passed','Green across all five layers.','Every dependent revision passes its checks.',0,2,5],[4,'queued','Land in dependency order.','Parents first, then the changes built on top.',0,2,0],[5,'landing 1 / 5','The foundation lands.','Four dependent changes follow.',0,2,1],[5,'landing 3 / 5','The chain comes together.','Three landed. Two to go.',0,2,3],[5,'merged','All five landed on main.','Preview complete. One celebration for the whole chain.',0,2,5]]
};
function guidePage(){
 const card=(key,pushes)=>`<article class="guide-card"><span class="guide-icon">${icon(ACTIONS[key].icon)}</span><div><h3>${ACTIONS[key].label}</h3><p>${esc(ACTIONS[key].desc)}</p><small>${pushes}</small></div></article>`;
 const commands=[['pulsar status gateway-api','Read live PR, CI and review state'],['pulsar repair airflow','Repair your open PRs in one project'],['pulsar repair all','Repair across every eligible project'],['pulsar loop https://github.com/owner/repo/pull/123','Review ↔ repair one PR until clear'],['pulsar auto pilot airflow','Own delivery for a project’s PRs'],['pulsar chain <parent PR> <child PR>','Dependent PRs, in order'],['pulsar launch airflow next','Repair first, then one new contribution'],['pulsar learn airflow','Improve project guidance'],['pulsar train airflow','Repair → Learn → Launch, once'],['pulsar bootstrap gateway-api https://github.com/kubernetes-sigs/gateway-api','Add a project']];
 return `${pageHeader('Guide','How Pulsar moves your work from pull request to main.')}
 ${journeyLive()}
 <section class="guide-flow">
  <div class="flow-step"><span class="flow-num">1</span>${icon('grid')}<h3>Pick a project</h3><p><strong>Projects</strong> shows every repository you contribute to, how full its PR queue is, and what needs you.</p></div>
  <div class="flow-step"><span class="flow-num">2</span>${icon('workspace')}<h3>Do the work</h3><p>In <strong>Workspace</strong>, tick the PRs you care about and choose an action, or find a new issue to launch.</p></div>
  <div class="flow-step"><span class="flow-num">3</span>${icon('activity')}<h3>Follow the run</h3><p><strong>Activity</strong> keeps every run, its live stages, the agent’s report and anything that blocked it.</p></div>
 </section>
 <div class="callout sapphire">${icon('shield')}<div><strong>You stay in control.</strong> <span>Nothing is pushed unless you switch on push for that run. Landing needs a separate, explicit switch and still obeys branch rules and required reviews. One agent runs at a time, runs stop after 60 minutes, and you can stop any run.</span></div></div>
 <h2 class="section-title">Fix existing pull requests</h2>
 <div class="guide-grid">${card('status','Read-only')}${card('explain','Read-only')}${card('repair','Pushes only if you allow')}${card('loop','One PR · pushes only if you allow')}${card('autopilot','One PR · may land only with explicit permission')}${card('chain','Two or more PRs · may land only with explicit permission')}${card('learn','Updates Pulsar’s project guidance only')}</div>
 <h2 class="section-title">Start new work</h2>
 <div class="guide-grid">${card('discover','Read-only')}${card('launch','Publishes only if you allow')}${card('train','Publishes only if you allow')}${card('bootstrap','Updates the local skill library')}</div>
 <h2 class="section-title">Prefer chat? Use the same commands with your coding agent</h2>
 <p class="hint">Load <code>SKILL.md</code> from your Pulsar checkout into Cursor, Codex or ChatGPT with coding tools, then type a command. Your agent uses its own model and account.</p>
 <div class="panel command-list">${commands.map(([c,d])=>`<div class="command-row"><code>${esc(c)}</code><span>${esc(d)}</span><button class="icon-button small" data-do="copy" data-text="${esc(c)}" aria-label="Copy ${esc(c)}" title="Copy">${icon('copy')}</button></div>`).join('')}</div>`;
}
/* Journey: demo frames are [station, status, caption, detail, findings, commits, landed layers]. */
const JOURNEY_MODES={
 autopilot:{kicker:'Full orbit',label:'Autopilot',facts:['Pulsar reviews and repairs','Lands on main when gates pass'],arcs:[[1,2]],titles:['Retry webhook delivery on 5xx','Resilient streaming for long replies','Cache parsed DAGs between runs','Wait for sandbox readiness']},
 loop:{kicker:'Tight orbit',label:'Loop',facts:['Your agent repairs, Pulsar reviews','You decide when it lands'],arcs:[[0,1]],titles:['Fix the flaky heartbeat test','Handle empty tool results','Guard against stale PID files']},
 chain:{kicker:'Constellation',label:'Chain',facts:['Five dependent PRs','Each layer lands in order'],arcs:[[1,2],[2,3]],titles:['Streaming gateway, layer by layer','Split the config loader into stages']}
};
const JOURNEY_STATIONS=[['terminal','Your agent','opens the PR'],['eye','Review','Pulsar review'],['wrench','Repair','focused patch'],['check','Checks','CI'],['layers','Queue','merge gates'],['merge','main','']];
const JOURNEY_BEAT=2600,JOURNEY_HOLD=3600;
/* Constellation geometry: stations sit on one horizontal line at JL_Y. Orbit arcs are laid out in pixels (jlLayout) so they
   leave from the upper-left facet of the source gem and arrive, with an arrowhead, at the top tip of the destination gem. */
const JL_H=210,JL_Y=148,JL_ARROW=7;
/* Each journey root keeps its own orb position, animation frame and timers. */
const jlRoots=new Map();
function jlRoot(root){const key=root.dataset.key||'guide';if(!jlRoots.has(key))jlRoots.set(key,{orbAt:null,raf:0,markTimer:0,diffs:new Map()});return jlRoots.get(key);}
function jlGeom(root){
 const inner=root.querySelector('.jl-inner'),gem=root.querySelector('.jl-gem');
 return {W:inner?.clientWidth||1000,r:gem?gem.offsetWidth*Math.SQRT1_2+1:27,Y:JL_Y,H:JL_H,k:1};
}
function jlArcControl(a,b,idx,{W,r,Y=JL_Y,k=1}){
 const tip=Y-r,d=r*.62,xa=a/5*W,xb=b/5*W;
 return {x0:xb-d,y0:tip+d,x3:xa,y3:tip-JL_ARROW,peak:tip-(18+Math.abs(b-a)*5+idx*12)*k};
}
function jlArcPath(a,b,idx,g){const c=jlArcControl(a,b,idx,g);return `M${c.x0} ${c.y0} C${c.x0} ${c.peak} ${c.x3} ${c.peak} ${c.x3} ${c.y3}`;}
function jlLayout(root){
 const g=jlGeom(root),svg=root.querySelector('.jl-orbits');if(!svg)return g;
 svg.setAttribute('viewBox',`0 0 ${g.W} ${g.H}`);
 svg.querySelectorAll('[data-arc]').forEach(p=>{const [a,b]=p.dataset.arc.split('-').map(Number);p.setAttribute('d',jlArcPath(a,b,Number(p.dataset.idx),g));});
 root.querySelectorAll('.jl-arrow').forEach(el=>{el.style.top=`${g.Y-g.r}px`;}); const pin=root.querySelector('.jl-pin'),box=root.querySelector('.jl-rider');
 if(pin&&box){const top=box.offsetTop+box.offsetHeight;pin.style.top=`${top}px`;pin.style.height=`${Math.max(0,g.Y-g.r-top-3)}px`;}
 return g;
}
addEventListener('resize',()=>document.querySelectorAll('.jl-journey').forEach(jlLayout));
function jlPing(root,i){const el=root.querySelectorAll('.jl-station')[i];if(!el)return;el.classList.remove('ping');void el.offsetWidth;el.classList.add('ping');}
function jlSetLit(root,u){root.querySelector('.jl-lit-clip rect')?.setAttribute('width',Math.max(0,u*1000));root.querySelector('.jl-stage')?.style.setProperty('--pos',u*100);}
function jlFly(root,from,to,viaOrbit){
 const lane=jlRoot(root);cancelAnimationFrame(lane.raf);
 const rider=root.querySelector('.jl-rider'),pin=root.querySelector('.jl-pin'),orb=root.querySelector('.jl-orb');
 const trailBox=root.querySelector('.jl-trail'),trail=[...root.querySelectorAll('.jl-trail i')];
 const g=jlGeom(root),Y=g.Y;
 const place=p=>{rider?.style.setProperty('--x',p.x);if(pin)pin.style.left=p.x+'%';if(orb){orb.style.left=p.x+'%';orb.style.top=p.y+'px';orb.style.opacity=p.o??'';}};
 const end=()=>{place({x:to*20,y:Y});jlSetLit(root,to/5);orb?.classList.remove('flying');trailBox?.classList.remove('flying');lane.orbAt=to;jlPing(root,to);};
 if(from===to||reducedMotion()||!rider){end();return 0;}
 const dur=viaOrbit?1350:Math.min(1600,560+Math.abs(to-from)*300);
 /* The orb emerges from the gem centre, leaves along the rail (or from the gem's left point onto the orbit arc) and merges back into the destination gem. */
 const pct=px=>px/g.W*100,idx=Number(root.querySelector(`.jl-orbit[data-arc="${to}-${from}"]`)?.dataset.idx||0),c=jlArcControl(to,from,idx,g);
 const P=[[from/5*g.W-g.r,Y],[from/5*g.W-g.r,c.peak],[c.x3,c.peak],[c.x3,c.y3]];
 const bez=k=>{const m=1-k,w=[m*m*m,3*m*m*k,3*m*k*k,k*k*k];return {x:pct(w.reduce((s,v,i)=>s+v*P[i][0],0)),y:w.reduce((s,v,i)=>s+v*P[i][1],0)};};
 const lerp=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k});
 const point=t=>{
  const u=(from+(to-from)*t)/5;
  if(!viaOrbit)return {x:u*100,y:Y,u,o:t>.94?(1-t)/.06:1};
  if(t<.1)return {...lerp({x:from*20,y:Y},bez(0),t/.1),u};
  if(t<.88)return {...bez((t-.1)/.78),u};
  return {...lerp(bez(1),{x:to*20,y:Y},(t-.88)/.12),u,o:1-(t-.88)/.12};
 };
 orb?.classList.add('flying');trailBox?.classList.add('flying');
 const hist=[];let start=0,passed=from;
 const frame=now=>{
  if(!rider.isConnected)return;
  start||=now;const raw=Math.min(1,(now-start)/dur),t=raw<.5?4*raw**3:1-(-2*raw+2)**3/2,p=point(t);
  place(p);jlSetLit(root,p.u);
  if(!viaOrbit&&to>from){const k=Math.floor(p.u*5+1e-6);while(passed<Math.min(k,to-1)){passed++;jlPing(root,passed);const st=root.querySelectorAll('.jl-station')[passed];if(!st.classList.contains('off'))st.classList.add('done');}}
  hist.unshift(p);hist.length=Math.min(hist.length,trail.length*2);
  trail.forEach((el,i)=>{const h=hist[Math.min(hist.length-1,i*2)];el.style.left=h.x+'%';el.style.top=h.y+'px';});
  if(raw<1)lane.raf=requestAnimationFrame(frame);else end();
 };
 lane.raf=requestAnimationFrame(frame);
 return dur;
}
const LIVE_FRESH=15*60e3,LIVE_RUN_RECENT=15*60e3;
const jl={mode:'autopilot',userMode:false,step:0,prev:0,playing:null,timer:0,cycle:0,landed:0,livePr:'',livePicked:false,rotateTimer:0,liveSeen:new Map()};
const liveLocal={items:[],observedAt:null,at:0,loading:false,github:null};

/* In motion: a running or recent Pulsar run, or a local worktree on the PR branch with recent git activity. With all, every
   other open PR in scope follows as idle, placed at its real stage (the Workspace Live tab). */
function prRun(pr){return state.runs.find(r=>r.kind==='command'&&!r.issueTask&&prRunActivity(r,pr)&&(r.status==='running'||Date.now()-Date.parse(r.finishedAt||r.lastActivityAt||r.startedAt)<LIVE_RUN_RECENT));}
function liveEntries(p,{all=false}={}){
 const out=[];
 for(const pr of state.prs){
  const owner=projectByRepo(pr.repo);
  if(p?pr.repo.toLowerCase()!==p.repo.toLowerCase():!owner)continue;
  const run=prRun(pr);
  const local=liveLocal.items.filter(i=>i.prId===pr.id).sort((a,b)=>Date.parse(b.lastActivityAt)-Date.parse(a.lastActivityAt))[0];
  const localLive=pr.state==='OPEN'&&localInMotion(local);
  if(run||localLive){const frame=liveFrame(pr,run,localLive?local:null,local);out.push({pr,run,local:localLive?local:null,frame,motion:true,running:run?.status==='running',at:frame.at});continue;}
  if(!all||pr.state!=='OPEN'||(!p&&owner.queueTracked===false))continue;
  const frame=idleFrame(pr,local);
  out.push({pr,run:null,local:null,frame,motion:false,running:false,at:frame.at});
 }
 return orderLive(out);
}
/* An open PR with no run and no recent local work: its real GitHub stage, marked idle. Nothing here implies activity. */
function idleFrame(pr,local){
 const f=liveFrame(pr,null,null),since=idleSince(pr,local),span=idleSpan(since);
 return {...f,at:since,idle:true,idleFor:span,fresh:false,caption:span?`Idle for ${span}. ${f.caption}`:f.caption,detail:`Last updated on GitHub ${relative(pr.updatedAt||pr.observedAt)}. ${liveLocal.at?'No Pulsar run or recent local activity.':'Checking local activity…'}`};
}
/* Live captions are short stage phrases: known commands in the current stage map to a phrase, anything else (agent prose,
   raw output) falls back to the stage sentence. The full log stays in Live output. */
const STAGE_SENTENCE={prepare:'Preparing the checkout and project guidance',review:'Reviewing the change',repair:'Repairing the change',checks:'Checking CI results',delivery:'Preparing the handoff',result:'Wrapping up the report'};
const COMMAND_PHRASES=[
 [/gh auth status|gh pr list|gh search/,'Looking up related PRs and issues'],
 [/gh issue list/,'Looking up open issues'],
 [/gh run list/,'Checking recent CI runs'],
 [/\/compare\//,'Comparing against the base branch'],
 [/\/pulls\/\d+\/files|gh pr diff[^|]*--name-only/,'Reading the changed files'],
 [/gh pr diff|git diff/,'Reviewing the diff'],
 [/--log-failed|\/actions\/jobs\/\d+\/logs|\/annotations|gh run view/,'Reading the failing CI logs'],
 [/gh pr checks|check-runs|check-suites|statusCheckRollup|\/commits\/\S+\/status|\/actions\/(runs|jobs)/,'checks'],
 [/\/(reviews|comments)\b|reviewThreads|gh pr view[^|]*comments/,'Reading review comments'],
 [/gh issue view|\/issues\/\d+/,'Reading the linked issue'],
 [/gh pr view|\/pulls\/\d+/,'Reading the PR description'],
 [/\b(npm|pnpm|yarn)( run)? test\b|vitest|jest\b|pytest|go test|cargo test|node --test/,'Running tests'],
 [/\b(npm|pnpm|yarn) run (lint|build|typecheck|check)|\btsc\b|eslint|prettier/,'Running lint and build checks'],
 [/git push|gh pr (create|edit|comment|ready)/,'Publishing to GitHub'],
 [/git (commit|add)\b/,'Committing the change'],
 [/git (fetch|pull|checkout|switch|worktree|rebase|merge)\b/,'Syncing the branch'],
 [/git (log|show|blame)\b/,'Reading the history'],
 [/SKILL\.md|AGENTS\.md|CONTRIBUTING|\.cursor\/rules/,'Reading the project guidance'],
 [/\/contents\/|\b(rg|grep|sed|cat|head|tail|nl|awk|find|ls|wc)\b/,'Reading the code'],
 [/apply_patch|\bpatch\b|tee |cat\s*>/,'Editing files'],
];
const COMMAND_START=/^(\$\s*)?(\/bin\/\w*sh\b|(sudo\s+)?(gh|git|rg|grep|sed|cat|npm|npx|pnpm|yarn|node|python3?|pytest|jq|ls|find|head|tail|curl|make|cargo|go|awk|nl|wc|cd|bash|zsh|sh|apply_patch)\s)/;
function humanCommand(line,pr){
 const cmd=line.replace(/^\$\s*/,'').replace(/^\/bin\/\w*sh\s+-l?c\s+/,'').replace(/^["']/,'').replace(/\bgit\s+(-[Cc]\s+\S+\s+)+/g,'git ');
 const hit=COMMAND_PHRASES.find(([re])=>re.test(cmd))?.[1];
 if(hit!=='checks')return hit||'';
 const c=pr?.summary?.checks||{};
 return c.total?`Checking CI results (${c.passed} of ${c.total} passed)`:'Checking CI results';
}
function humanStep(text,pr){
 const lines=String(text||'').replace(/\[PULSAR_[A-Z]+:[^\]]*\]/g,'').split('\n').map(l=>l.trim()).filter(Boolean);
 if(!lines.length)return '';
 return COMMAND_START.test(lines[0])?humanCommand(lines[0],pr):'';
}
/* Diffstat for the moving box: the worktree's changes not yet on the pushed head, or the PR's own total when no worktree is
   visible (labelled so it is never mistaken for the agent's in-progress edit). */
function liveDiff(pr,worktree,{repairing,repaired}){
 const d=worktree?.diff,unpushed=d&&(d.additions||d.deletions);
 if(unpushed&&(repairing||repaired))return {additions:d.additions,deletions:d.deletions,label:d.files?plural(d.files,'file'):''};
 if(repairing&&(pr.additions||pr.deletions))return {additions:pr.additions||0,deletions:pr.deletions||0,label:'PR total'};
 return null;
}
function liveFrame(pr,run,local,worktree=local){
 const s=pr.summary||{},checks=s.checks||{},folder=local?.path?.split('/').pop();
 const base={num:`#${pr.number}`,title:pr.title,marks:[],note:'',layers:0,loopish:!run||run.action==='loop',at:local?.lastActivityAt||pr.updatedAt,diff:null};
 const checkNote=checks.total?`${checks.passed}/${checks.total} checks passed`:'no checks yet';
 if(pr.state==='MERGED'||s.merged)return {...base,station:5,status:'merged',tone:'emerald',caption:'Landed on main.',detail:`Merged ${relative(pr.mergedAt)}. Confirmed by GitHub.`,marks:['good'],note:'merged',layers:1,fresh:false};
 if(run?.status==='running'){
  const stage=run.progress?.at(-1)?.stage||(run.agentStartedAt?'review':'prepare');
  const map={prepare:0,review:1,repair:base.loopish?0:2,checks:3,delivery:4};
  const verbs={prepare:'preparing',review:'reviewing',repair:'repairing',checks:'checking',delivery:'delivering'};
  let caption='';for(const l of [...(prRunActivity(run,pr)?.logs||[])].reverse().slice(0,40)){if(l.stage&&l.stage!==stage)break;if((caption=humanStep(l.text,pr)))break;}
  const diff=liveDiff(pr,worktree,{repairing:stage==='repair',repaired:(run.progress||[]).some(p=>p.stage==='repair')});
  return {...base,diff,station:map[stage]??1,status:verbs[stage]||stage,tone:'amethyst',caption:caption||STAGE_SENTENCE[stage]||`${ACTIONS[runAction(run)]?.label||'Pulsar'} run · ${stage} stage`,detail:`${ACTIONS[runAction(run)]?.label||'Pulsar'} run · ${stage} stage · last activity ${relative(run.lastActivityAt||run.startedAt)}`,note:checkNote,at:run.lastActivityAt||run.startedAt,fresh:true};
 }
 const since=local?`No local changes in ${folder} for ${duration(local.lastActivityAt)}.`:`Observed on GitHub ${relative(pr.observedAt)}.`;
 const finished=run?` Last Pulsar ${ACTIONS[runAction(run)]?.label||''} run ${runStatus(run.status)[0].toLowerCase()} ${relative(run.finishedAt||run.lastActivityAt)}.`:'';
 const fresh=Boolean(local&&Date.now()-Date.parse(local.lastActivityAt)<LIVE_FRESH);
 if(local&&(local.ahead>0||local.dirty>0)){
  const parts=[local.ahead>0&&plural(local.ahead,'unpushed commit'),local.dirty>0&&plural(local.dirty,'changed file')].filter(Boolean).join(' and ');
  return {...base,diff:liveDiff(pr,local,{repairing:true}),station:0,status:'repairing locally',tone:'amethyst',caption:`Your agent is repairing locally: ${parts}.`,detail:`Latest commit "${local.subject}" ${relative(local.committedAt)} in ${folder}.${finished}`,marks:Array(Math.min(6,local.ahead||1)).fill('work'),note:parts,fresh};
 }
 if(pr.mergeable==='CONFLICTING')return {...base,station:0,status:'merge conflict',tone:'ruby',caption:'Merge conflict with the base branch.',detail:since+finished,marks:['bad'],note:'conflict',fresh};
 if(checks.pending)return {...base,station:3,status:'checks running',tone:'amethyst',caption:`${checks.pending} of ${checks.total} checks still running on the pushed head.`,detail:since+finished,note:checkNote,fresh};
 if(checks.failed)return {...base,station:3,status:`${checks.failed} failing`,tone:'ruby',caption:`${plural(checks.failed,'check')} failing on the pushed head.`,detail:since+finished,marks:Array(Math.min(6,checks.failed)).fill('bad'),note:checkNote,fresh};
 if(pr.reviewDecision==='CHANGES_REQUESTED')return {...base,station:1,status:'changes requested',tone:'ruby',caption:'A reviewer requested changes.',detail:since+finished,marks:['bad'],note:checkNote,fresh};
 if(pr.reviewDecision==='APPROVED')return {...base,station:4,status:'approved',tone:'emerald',caption:'Approved. Repository gates still apply before landing.',detail:since+finished,marks:['good'],note:checkNote,fresh};
 return {...base,station:1,status:pr.isDraft?'draft · review pending':'awaiting review',tone:'amethyst',caption:pr.isDraft?'Draft PR. Checks are green and review is pending.':'Checks are green. Waiting for review.',detail:since+finished,marks:['good'],note:checkNote,fresh};
}
function demoFrame(f){
 const m=JOURNEY_MODES[jl.mode],failed=/failed/.test(f[1]);
 return {station:f[0],status:f[1],caption:f[2],detail:f[3],tone:failed?'ruby':f[0]===5?'emerald':'amethyst',marks:f[4]?Array(f[4]).fill('bad'):['good'],note:f[4]?plural(f[4],'finding'):f[5]?`+${plural(f[5],'commit')}`:'new PR',layers:f[6],failed,
  num:jl.mode==='chain'?`#${2046+jl.cycle*5}-${2050+jl.cycle*5}`:`#${2041+jl.cycle}`,title:m.titles[jl.cycle%m.titles.length],loopish:jl.mode==='loop'};
}
async function loadLiveActivity(force=false){
 if(liveLocal.loading||(!force&&Date.now()-liveLocal.at<20000))return;
 liveLocal.loading=true;
 try{
  const shape=()=>liveEntries(null,{all:true}).map(e=>`${e.pr.id}${e.motion?'*':''}`).join();
  const before=shape();
  const r=await api('/api/live-activity');
  liveLocal.items=r.items||[];liveLocal.observedAt=r.observedAt;liveLocal.github=r.github||null;liveLocal.at=Date.now();
  if(shape()!==before&&['guide','workspace'].includes(ui.page))render();
  else if(document.getElementById('journey-live')?.classList.contains('compact')||jl.mode==='live')journeyRerender();
 }catch{liveLocal.at=Date.now();}
 finally{liveLocal.loading=false;}
}
setInterval(()=>{if(!document.hidden&&['guide','workspace'].includes(ui.page))loadLiveActivity();if(!document.hidden)receiptMount();},30000);

function journeyResolve(){
 const live=liveEntries();
 if(jl.mode==='live'&&!live.length)jl.mode='autopilot';
 if(live.length&&!jl.userMode&&jl.mode!=='live'){jl.mode='live';jl.step=0;jl.prev=0;}
 return live;
}
function jlTrack({key,arcs,loopish,isLive,at,chain=false}){
 const Y=JL_Y,H=JL_H,k=1;
 const wave=`M0 ${Y} L1000 ${Y}`,clip=`jl-lit-${String(key).replace(/[^\w-]/g,'')}`;
 return `<div class="jl-track"><div class="jl-inner">
   <svg class="jl-sky" viewBox="0 0 1000 ${H}" preserveAspectRatio="none" aria-hidden="true">
    <clipPath id="${clip}" class="jl-lit-clip"><rect x="0" y="0" height="${H}" width="${at*200}"/></clipPath>
    <path class="jl-wave" d="${wave}"/><path class="jl-wave lit" d="${wave}" clip-path="url(#${clip})"/>
   </svg>
   <svg class="jl-sky jl-orbits" viewBox="0 0 1000 ${H}" aria-hidden="true">${arcs.map(([a,b],idx)=>`<path class="jl-orbit" data-arc="${a}-${b}" data-idx="${idx}" d="${jlArcPath(a,b,idx,{W:1000,r:27,Y,k})}"/>`).join('')}</svg>
   ${arcs.map(([a,b])=>`<i class="jl-arrow" data-arc="${a}-${b}" style="left:${a*20}%;top:${Y-27}px" aria-hidden="true"></i>`).join('')}
   <ol class="jl-stations">${JOURNEY_STATIONS.map(([ic,label,sub],i)=>{const off=loopish&&i===2;return `<li class="jl-station ${off?'off':''} ${i===5?'crown':''}" style="left:${i*20}%;top:${Y}px"><span class="jl-gem">${icon(ic)}</span><span class="jl-label"><strong>${label}</strong><small>${off?'bypassed':i===0&&loopish?'repairs too':i===1&&isLive?'review':sub}</small></span>${i===5?'<span class="jl-burst" aria-hidden="true"></span>':''}</li>`;}).join('')}</ol>
   <span class="jl-trail" aria-hidden="true">${'<i></i>'.repeat(8)}</span>
   <span class="jl-orb" style="left:${at*20}%;top:${Y}px" aria-hidden="true"><i class="jl-orb-ring"></i><i class="jl-orb-ring late"></i><i class="jl-orb-star"></i><i class="jl-orb-core"></i></span>
   <i class="jl-pin" style="left:${at*20}%" aria-hidden="true"></i>
   <div class="jl-rider" style="--x:${at*20}"><article class="jl-ticket ${chain?'stacked':''}"><div class="jl-stub"><span class="jl-ticket-gem"></span><span class="jl-num"></span></div><div class="jl-ticket-body"><span class="jl-status"></span><strong class="jl-title"></strong><footer><span class="jl-findings"></span><span class="jl-commits"></span><span class="jl-diff" hidden><b class="add"></b><b class="del"></b><span class="jl-diffbar" aria-hidden="true">${'<i></i>'.repeat(5)}</span><small></small></span>${chain?'<span class="jl-layers"><i></i><i></i><i></i><i></i><i></i></span>':''}</footer></div></article></div>
  </div></div>`;
}
const jlRateNote=()=>liveLocal.github?.backoff?`<span class="jl-slow" role="status"><i></i>GitHub rate limit low, refreshing less often</span>`:'';
function journeyLive({compact=false,project=null}={}){
 const live=compact?liveEntries(project,{all:true}):journeyResolve(),isLive=compact||jl.mode==='live',moving=live.filter(e=>e.motion).length;
 if(compact&&!live.length)return '';
 if(isLive&&!live.some(e=>e.pr.id===jl.livePr))jl.livePr=live[0]?.pr.id||'';
 const entry=live.find(e=>e.pr.id===jl.livePr);
 const m=isLive?null:JOURNEY_MODES[jl.mode],frames=isLive?[]:journeyScenes[jl.mode];
 const loopish=isLive?entry?.frame.loopish:jl.mode==='loop';
 const arcs=isLive?(loopish?[[0,1],[0,3]]:[[1,2],[2,3]]):m.arcs;
 const source=entry?.run?`Pulsar ${esc((ACTIONS[runAction(entry.run)]?.label||'').toLowerCase())} run`:entry?.local?'Your agent, local worktree':'GitHub status';
 const facts=isLive?[`<span class="jl-fact live ${entry?.frame.fresh?'':'quiet'}"><i></i>${entry?.frame.fresh?'Live':entry?.frame.idle?`Idle${entry.frame.idleFor?` ${entry.frame.idleFor}`:''}`:'Quiet'}</span>`,`<span class="jl-fact"><i></i>${source}</span>`,entry?.run?.permissions?`<span class="jl-fact ${entry.run.permissions.publish?'':'off'}"><i></i>${entry.run.permissions.publish?'May push repairs':'Stays local'}</span>`:'']:m.facts.map(t=>`<span class="jl-fact"><i></i>${t}</span>`);
 const tab=(key,kicker,label,active,extra='')=>`<button role="tab" class="jl-tab ${key==='live'?'live-tab':''} ${active?'active':''}" aria-selected="${active}" data-do="jlMode" data-mode="${key}">${key==='live'?'<i class="jl-live-dot"></i>':`<i class="jl-tab-gem"></i>`}<span><strong>${label}</strong><small>${kicker}${extra}</small></span><i class="jl-tab-bar"><b></b></i></button>`;
 const tabs=compact?'':`<div class="jl-tabs" role="tablist" aria-label="Journey modes">${live.length?tab('live','Live signal','Your PRs',isLive,` · ${live.length}`):''}${Object.entries(JOURNEY_MODES).map(([k,v])=>tab(k,v.kicker,v.label,k===jl.mode)).join('')}</div>`;
 const at=jlRoots.get('guide')?.orbAt??0;
 const controls=isLive?`<div class="jl-picker" role="group" aria-label="Live PRs">${live.map(e=>`<button class="jl-pick tone-${e.frame.tone} ${e.frame.idle?'idle':''} ${e.pr.id===jl.livePr?'on':''} ${e.pr.id===jl.livePr&&jlRotating(live)?'auto':''}" style="--dwell:${jlDwell(e)}ms" data-do="jlLivePick" data-id="${esc(e.pr.id)}" aria-pressed="${e.pr.id===jl.livePr}">${gemDot(e.frame.tone,e.frame.fresh?'pulse':'')}<b>#${e.pr.number}</b><span>${esc(e.frame.status)}</span>${e.frame.idle?`<small class="jl-idle">idle${e.frame.idleFor?` ${e.frame.idleFor}`:''}</small>`:''}</button>`).join('')}</div>
   <span class="jl-count">${jlRateNote()||(liveLocal.observedAt?`Local activity checked ${relative(liveLocal.observedAt)}`:'Checking local activity…')}</span>
`
  :`<div class="jl-buttons"><button class="icon-button" data-do="jlBack" aria-label="Previous step">${icon('left')}</button><button class="jl-play" data-do="jlToggle"></button><button class="icon-button" data-do="jlNext" aria-label="Next step">${icon('right')}</button></div>
   <div class="jl-dots">${frames.map((_,i)=>`<button data-do="jlJump" data-step="${i}" aria-label="Step ${i+1}"></button>`).join('')}</div>
   <span class="jl-count"></span>`;
 return `<section class="jl jl-journey panel ${compact?'compact':''}" id="journey-live" data-key="guide" data-project="${esc(project?.id||'')}" aria-label="${isLive?'Live PR journey':'Animated PR journey'}">
 ${compact?`<header class="jl-compact-head"><span class="jl-live-dot ${moving?'':'quiet'}"></span><strong>Live journey</strong><span class="muted">${plural(live.length,'open PR')}${project?` in ${esc(project.name)}`:' across your projects'}, ${moving?`${moving} in motion`:liveLocal.at?'none in motion':'checking which are in motion'}. Stages come from Pulsar runs, your local worktrees and GitHub.</span></header>`:`<header class="jl-intro"><small>The journey</small><h2>Your agent opens the PR. Pulsar takes it to main.</h2><p>${live.length?'Your PRs in motion appear first, placed by their real stage. The levels after them are a simulation that shows how each mode moves a change toward main.':'Watch one change travel through review, repair, checks and the merge queue. When a review finds something, the PR goes back and tries again. This is a simulation, so nothing on GitHub changes.'}</p></header>`}
 ${tabs}
 <div class="jl-stage mode-${isLive?'live':jl.mode} ${isLive&&entry?.frame.idle?'idle':''}" style="--pos:${at*20}">
  <div class="jl-top"><div class="jl-facts">${facts.join('')}</div><span class="jl-level">${isLive?`${esc(entry?.pr.repo||'')} · real stage`:`${m.kicker} · simulation`}</span></div>
  ${jlTrack({key:'guide',arcs,loopish,isLive,at,chain:jl.mode==='chain'&&!isLive})}
  <div class="jl-caption" aria-live="polite"><h3></h3><p></p></div>
  <div class="jl-controls ${isLive?'live':''}">${controls}</div>
 </div>
</section>`;
}
function journeyApply(animate){
 const root=document.getElementById('journey-live');if(!root)return;
 const isLive=root.querySelector('.jl-stage').classList.contains('mode-live');
 let f,prevStation,frames=[],samePr=true;
 if(isLive){
  const scoped=liveEntries(state.projects.find(p=>p.id===root.dataset.project)||null,{all:root.classList.contains('compact')}),entry=scoped.find(e=>e.pr.id===jl.livePr);
  if(!entry)return;
  f=entry.frame;prevStation=jl.liveSeen.get(entry.pr.id)??f.station;samePr=jl.liveSeen.get('shown')===entry.pr.id;
  const moved=prevStation!==f.station||!samePr;
  if(animate===undefined||f.idle)animate=moved&&!f.idle;
  jl.liveSeen.set(entry.pr.id,f.station);jl.liveSeen.set('shown',entry.pr.id);
  root.querySelectorAll('.jl-pick').forEach(el=>{const e=scoped.find(x=>x.pr.id===el.dataset.id);if(e)el.querySelector('span').textContent=e.frame.status;});
 }else{
  frames=journeyScenes[jl.mode];f=demoFrame(frames[jl.step]);prevStation=(frames[jl.prev]||frames[jl.step])[0];
  if(animate===undefined)animate=false;
 }
 const node=f.station,back=animate&&samePr&&prevStation>node,landingNew=isLive?prevStation!==5:f.layers>((frames[jl.prev]||[])[0]===5?frames[jl.prev][6]:0);
 const flight=jlShow(root,f,{prevStation,animate,back,isLive,frames,landingNew});
 root.querySelector('.jl-station:last-child small').textContent=isLive?(node===5?'landed':''):`${jl.landed} landed`;
 const bar=root.querySelector('.jl-tab.active .jl-tab-bar b');if(bar)bar.style.width=isLive?`${(node+1)/6*100}%`:`${(jl.step+1)/frames.length*100}%`;
 if(!isLive){
  root.querySelectorAll('.jl-dots button').forEach((el,i)=>{el.classList.toggle('on',i===jl.step);el.classList.toggle('seen',i<jl.step);});
  root.querySelector('.jl-count').textContent=`Step ${jl.step+1} of ${frames.length}`;
  const play=root.querySelector('.jl-play');play.innerHTML=`${icon(jl.playing?'stop':'play')}<span>${jl.playing?'Pause':'Play'}</span>`;play.setAttribute('aria-pressed',String(!jl.playing));
  root.querySelector('[data-do="jlBack"]').disabled=jl.step===0;
 }
 return flight;
}
/* Fly the orb and box, then mark stations and fill the ticket. */
function jlShow(root,f,{prevStation,animate,back,isLive,frames=[],landingNew}){
 const lane=jlRoot(root),stage=root.querySelector('.jl-stage'),node=f.station,failed=f.tone==='ruby',landing=node===5;
 jlLayout(root);
 const from=animate?(isLive?lane.orbAt??prevStation:prevStation):node;
 stage.dataset.tone=f.tone;
 const flight=jlFly(root,from,node,back);
 const mark=()=>root.querySelectorAll('.jl-station').forEach((el,i)=>{
  el.classList.toggle('done',i<node&&!el.classList.contains('off'));el.classList.toggle('active',i===node);
  const broken=i===node&&failed;
  if(el.classList.contains('failed')!==broken){el.classList.toggle('failed',broken);el.querySelector('.jl-gem').innerHTML=icon(broken?'alert':JOURNEY_STATIONS[i][0]);}
 });
 clearTimeout(lane.markTimer);
 if(flight){root.querySelectorAll('.jl-station.active').forEach(el=>el.classList.remove('active'));lane.markTimer=setTimeout(mark,flight*.92);}else mark();
 root.querySelectorAll('[data-arc]').forEach(el=>{
  const [a,b]=el.dataset.arc.split('-').map(Number),hit=(q,r)=>Math.min(q,r)===a&&Math.max(q,r)===b;
  el.classList.toggle('live',back&&hit(prevStation,node));
  el.classList.toggle('used',!isLive&&jl.step>0&&frames.slice(1,jl.step+1).some((q,i)=>q[0]<frames[i][0]&&hit(q[0],frames[i][0])));
 });
 root.querySelector('.jl-num').textContent=f.num;
 root.querySelector('.jl-status').textContent=f.status;
 root.querySelector('.jl-title').textContent=f.title;
 root.querySelector('.jl-findings').innerHTML=f.marks.map(k=>`<i class="${k}"></i>`).join('');
 root.querySelector('.jl-commits').textContent=f.note;
 root.querySelectorAll('.jl-layers i').forEach((el,i)=>{el.className=f.failed&&i===2?'bad':i<f.layers?'good':'';});
 root.querySelector('.jl-ticket-gem').className=`jl-ticket-gem tone-${f.tone}`;
 jlDiff(root,f.diff,f.num);
 const cap=root.querySelector('.jl-caption');for(const [el,text] of [[cap.querySelector('h3'),f.caption],[cap.querySelector('p'),f.detail]]){el.textContent=text;el.title=text;}
 if(animate){
  restartAnimation(root.querySelector('.jl-ticket'),back?'hop-back':'hop');
  restartAnimation(cap,'swap');
  if(landing&&landingNew){const burst=root.querySelector('.jl-burst');setTimeout(()=>journeyBurst(burst),flight);}
 }
 return flight;
}
/* GitHub-style diffstat: +N and -M counters plus five gem blocks split between additions and deletions. */
function jlDiffBlocks(d){
 if(!d)return ['','','','',''];
 const total=d.additions+d.deletions,filled=Math.min(5,total),add=total?Math.round(filled*d.additions/total):0;
 return Array.from({length:5},(_,i)=>i<add?'add':i<filled?'del':'');
}
function jlDiff(root,d,key){
 const el=root.querySelector('.jl-diff');if(!el)return;
 const diffs=jlRoot(root).diffs,prev=diffs.get(key);diffs.set(key,d);
 el.hidden=!d;root.querySelector('.jl-ticket')?.classList.toggle('has-diff',Boolean(d));
 if(!d)return;
 const motion=!reducedMotion();
 const [addEl,delEl]=el.querySelectorAll('b'),label=el.querySelector('small');
 const count=(node,sign,from,to)=>{
  node.textContent=sign+to;
  if(!motion||from===to)return;
  node.classList.remove('bump');void node.offsetWidth;node.classList.add('bump');
  const t0=performance.now(),tick=now=>{if(!node.isConnected)return;const k=Math.min(1,(now-t0)/700);node.textContent=sign+Math.round(from+(to-from)*(1-(1-k)**3));if(k<1)requestAnimationFrame(tick);};
  requestAnimationFrame(tick);
 };
 count(addEl,'+',prev?.additions??0,d.additions);
 count(delEl,'\u2212',prev?.deletions??0,d.deletions);
 const before=jlDiffBlocks(prev),after=jlDiffBlocks(d);
 el.querySelectorAll('.jl-diffbar i').forEach((b,i)=>{b.className=after[i];if(motion&&after[i]&&after[i]!==before[i]){b.style.animationDelay=`${i*60}ms`;b.classList.add('pop');}});
 label.textContent=d.label;
 el.title=`${plural(d.additions,'addition')} and ${plural(d.deletions,'deletion')}${d.label==='PR total'?' across the whole PR':d.label?` in ${d.label}, not yet pushed`:''}`;
}
function journeyRerender(){
 const root=document.getElementById('journey-live');if(!root)return;
 const compact=root.classList.contains('compact'),project=state.projects.find(p=>p.id===root.dataset.project)||null;
 const html=journeyLive({compact,project});
 if(!html){root.remove();return;}
 root.outerHTML=html;journeyApply();jlRotateSchedule();
}
/* With several live PRs and no chip picked, the live journey rotates through them. In-motion PRs dwell longer than idle ones. */
const JL_ROTATE=8000,JL_ROTATE_IDLE=5000;
const jlRotating=live=>!jl.livePicked&&live.length>1&&!reducedMotion();
const jlDwell=e=>e?.motion===false?JL_ROTATE_IDLE:JL_ROTATE;
function jlLiveNow(){
 const root=document.getElementById('journey-live');if(!root)return null;
 const compact=root.classList.contains('compact');if(!compact&&jl.mode!=='live')return null;
 return compact?liveEntries(state.projects.find(p=>p.id===root.dataset.project)||null,{all:true}):liveEntries();
}
function jlRotateSchedule(){
 clearTimeout(jl.rotateTimer);jl.rotateTimer=0;
 const now=jlLiveNow()||[];
 if(!jlRotating(now))return;
 jl.rotateTimer=setTimeout(()=>{
  jl.rotateTimer=0;const live=jlLiveNow()||[],r=document.getElementById('journey-live')?.getBoundingClientRect();
  if(!jlRotating(live))return;
  if(document.hidden||!r||r.bottom<0||r.top>innerHeight){jlRotateSchedule();return;}
  const i=live.findIndex(e=>e.pr.id===jl.livePr);jl.livePr=live[(i+1)%live.length].pr.id;journeyRerender();
 },jlDwell(now.find(e=>e.pr.id===jl.livePr)));
}
function restartAnimation(el,cls){if(!el)return;el.classList.remove('hop','hop-back','swap');void el.offsetWidth;el.classList.add(cls);}
function journeyBurst(el){
 if(!el||reducedMotion())return;
 const colors=['#34d399','#a78bfa','#fbbf24','#60a5fa','#f472b6'];
 el.innerHTML=Array.from({length:22},(_,i)=>`<i style="--a:${i*16.4+Math.random()*10}deg;--d:${36+Math.random()*46}px;--c:${colors[i%colors.length]};--t:${.7+Math.random()*.5}s"></i>`).join('');
 setTimeout(()=>{if(el.isConnected)el.innerHTML='';},1400);
}
function journeyGo(step){
 const frames=journeyScenes[jl.mode];
 step=Math.max(0,Math.min(frames.length-1,step));
 if(step>jl.step){for(let s=jl.step+1;s<=step;s++){const f=frames[s],p=frames[s-1];if(f[0]===5)jl.landed+=f[6]-(p[0]===5?p[6]:0);}}
 jl.prev=jl.step;jl.step=step;journeyApply(true);journeySchedule();
}
function journeyMode(mode,{advanceCycle=false,user=false}={}){
 if(user)jl.userMode=true;
 jl.mode=mode;jl.step=0;jl.prev=0;if(advanceCycle)jl.cycle++;
 const root=document.getElementById('journey-live');if(!root||root.classList.contains('compact'))return;
 root.outerHTML=journeyLive();
 document.querySelector('#journey-live .jl-stage')?.classList.add('enter');
 journeyApply(mode==='live'?true:false);journeySchedule();jlRotateSchedule();
}
function journeySchedule(){
 clearTimeout(jl.timer);jl.timer=0;
 if(!jl.playing||jl.mode==='live'||document.getElementById('journey-live')?.classList.contains('compact'))return;
 const last=jl.step===journeyScenes[jl.mode].length-1;
 jl.timer=setTimeout(journeyTick,last?JOURNEY_HOLD:JOURNEY_BEAT);
}
function journeyTick(){
 jl.timer=0;
 const root=document.getElementById('journey-live');if(!root||!jl.playing||jl.mode==='live')return;
 const r=root.getBoundingClientRect();
 if(document.hidden||r.bottom<0||r.top>innerHeight){journeySchedule();return;}
 const keys=Object.keys(JOURNEY_MODES);
 if(jl.step===journeyScenes[jl.mode].length-1)journeyMode(keys[(keys.indexOf(jl.mode)+1)%keys.length],{advanceCycle:jl.mode===keys[keys.length-1]});
 else journeyGo(jl.step+1);
}
function journeyMount(){
 if(['guide','workspace'].includes(ui.page))loadLiveActivity();
 if(!document.getElementById('journey-live')){clearTimeout(jl.timer);jl.timer=0;clearTimeout(jl.rotateTimer);jl.rotateTimer=0;return;}
 if(jl.playing===null)jl.playing=!reducedMotion();
 journeyApply();if(!jl.timer)journeySchedule();if(!jl.rotateTimer)jlRotateSchedule();
}

/* ───────────────────────── Settings ───────────────────────── */

async function loadConnections(){try{connections=await api('/api/connections');render();}catch{}}
const AGENT_NAMES={codex:'Codex',cursor:'Cursor'};
const selectedAgent=()=>state.settings?.agent==='cursor'?'cursor':'codex';
function cursorModels(){
 const model=state.settings?.model||'',list=[...(connections.cursor?.models||[])];
 if(model&&!list.some(m=>m.id===model))list.unshift({id:model,label:model});
 return list;
}
const modelLabel=id=>id?cursorModels().find(m=>m.id===id)?.label||id:'';
function agentSummary(){
 const model=state.settings?.model||'';
 return selectedAgent()==='cursor'?`Cursor · ${model&&model!=='auto'?modelLabel(model):'Cursor default model'}`:'Codex · Codex default model';
}
function runAgentLabel(run){return run.agent?[AGENT_NAMES[run.agent]||run.agent,run.agentModel||(run.model&&modelLabel(run.model))].filter(Boolean).join(' · '):'';}
function modelOptions(){
 const model=state.settings?.model||'',all=cursorModels(),groups=modelGroups(all,{query:ui.modelFilter||''});
 const auto=!model||model==='auto',shown=groups.flatMap(([,list])=>list).some(m=>m.id===model);
 const opt=m=>`<option value="${esc(m.id)}" ${m.id===model?'selected':''}>${esc(String(m.label).replace(/\s+/g,' '))}</option>`;
 const current=!auto&&!shown?`<option value="${esc(model)}" selected disabled>Current: ${esc(modelLabel(model))} (outside this list)</option>`:'';
 const body=groups.filter(([,list])=>list.length).map(([name,list])=>`<optgroup label="${name}">${list.map(opt).join('')}</optgroup>`).join('');
 return `<option value="" ${auto?'selected':''}>Auto (Cursor default)</option>`+current+body;
}
function agentSetupSteps(id,c){
 if(!c||c.connected)return '';
 const copyRow=cmd=>`<div class="command-row"><code>${esc(cmd)}</code><button class="icon-button small" data-do="copy" data-text="${esc(cmd)}" aria-label="Copy command">${icon('copy')}</button></div>`;
 if(id==='codex')return `<ol class="steps-list"><li>Open the Codex app and sign in with your ChatGPT account.</li>${c.loginCommand?`<li>Still disconnected? Run this in Terminal and finish the browser sign-in:${copyRow(c.loginCommand)}</li>`:'<li>Install or reopen the Codex app so Pulsar can find it.</li>'}<li>Choose <strong>Check again</strong>.</li></ol>`;
 const cmd=c.state==='missing'?c.installCommand:c.loginCommand,row=cmd?copyRow(cmd):'';
 return `<ol class="steps-list">${c.state==='missing'?`<li>Install the Cursor CLI in Terminal:${row}</li><li>Sign in with <code>cursor-agent login</code>.</li>`:`<li>Sign in to Cursor in Terminal and finish the browser sign-in:${row}</li>`}<li>Choose <strong>Check again</strong>.</li></ol>`;
}
function agentModelRow(id,c){
 if(id==='codex')return `<div class="agent-model"><span class="agent-model-label">Model</span><span class="agent-model-fixed">Codex default</span><small>Codex uses the default model from your Codex sign-in.</small></div>`;
 const note=!c?'Checking models…':c.modelSource==='cli'?'High or medium recommendations, plus other releases from the last six months. Unverified release dates are hidden.':'Cursor could not list models, so a default list is shown.';
 return `<div class="agent-model"><label class="agent-model-label" for="agent-model">Model</label>
  ${modelGroups(cursorModels()).flatMap(([,list])=>list).length>12?`<input id="model-filter" class="field agent-model-filter" type="search" placeholder="Filter models, for example opus" data-input="modelFilter" value="${esc(ui.modelFilter||'')}" aria-label="Filter Cursor models" autocomplete="off">`:''}
  <label class="select-pill agent-model-select"><select id="agent-model" data-change="agentModel" aria-label="Cursor model">${modelOptions()}</select>${icon('down','select-caret')}</label>
  <small>${esc(note)}</small></div>`;
}
function agentCard(id,c){
 const on=selectedAgent()===id,name=AGENT_NAMES[id],locked=!on&&!c?.connected;
 const [status,tone]=!c?['Checking…','muted']:c.connected?['Connected','green']:[c.state==='missing'?'Not installed':c.state==='signed-out'?'Sign-in needed':'Check needed','amber'];
 const detail=!c?'Checking sign-in…':c.connected?(id==='cursor'?c.account||c.method:c.method)||'Signed in':c.message||'Not connected';
 return `<div class="agent-card ${on?'is-selected':''} ${locked?'is-locked':''}">
  <button type="button" class="agent-pick" role="radio" aria-checked="${on}" data-do="agentChoice" data-value="${id}" ${locked?'disabled':''} title="${esc(on?`Pulsar runs with ${name}`:locked?`Connect ${name} to use it`:`Use ${name} for new runs`)}">
   <span class="agent-radio" aria-hidden="true"></span><span class="connection-icon">${icon(id==='codex'?'sparkles':'terminal')}</span>
   <span class="agent-name"><strong>${name}</strong><small>${esc(detail)}</small></span>
   <span class="agent-badges">${on?`<span class="in-use">${gemDot('amethyst')}In use</span>`:''}${badge(status,tone)}</span>
  </button>
  ${on?agentModelRow(id,c):''}
  ${on&&c&&!c.connected?`<p class="error-text agent-warning">${name} is not ready. Runs will fail until it is connected.</p>`:''}
  ${agentSetupSteps(id,c)}
 </div>`;
}
async function saveAgent(data){try{state.settings=await api('/api/settings',data);render();toast(data.agent?`Pulsar now runs with ${AGENT_NAMES[data.agent]}.`:`Cursor now uses ${data.model&&data.model!=='auto'?modelLabel(data.model):'its default model'}.`);}catch(e){toast(e.message,'error');}}
function settingsPage(){
 const gh=connections.github,cx=connections.codex,cu=connections.cursor,p=project(),theme=document.documentElement.dataset.theme;
 const conn=(ic,name,ok,detail,label)=>`<div class="connection"><span class="connection-icon">${icon(ic)}</span><span><strong>${name}</strong><small>${esc(detail)}</small></span>${badge(label,ok?'green':'amber')}</div>`;
 return `${pageHeader('Settings','Tools, AI agents, appearance and where your code lives.')}
 <div class="settings-grid">
  <section class="panel"><header class="panel-head"><h3>Tools</h3></header>
   ${gh?conn('github','GitHub',gh.connected,gh.connected?gh.login:'Run gh auth login in your terminal',gh.connected?'Connected':'Not connected'):loadingBlock('Checking GitHub…')}
   <div class="connection-foot"><button type="button" class="button ghost small" data-do="checkConnection">${icon('refresh')}Check again</button><small>${cx?.verifiedAt?`Checked ${relative(cx.verifiedAt)}. `:''}Rechecks GitHub and both agents. No agent is started and no tokens are used.</small></div>
  </section>
  <section class="panel"><header class="panel-head"><h3>AI agents</h3></header>
   <p class="hint pad agent-intro">Pick the agent Pulsar starts for reviews, fixes and commands. The choice applies to new runs.</p>
   <div class="agent-list" role="radiogroup" aria-label="Agent Pulsar runs with">${agentCard('codex',cx)}${agentCard('cursor',cu)}</div>
   <p class="hint pad">Both agents get the same permissions. Nothing is pushed unless you allow Push for that run.</p>
  </section>
  <section class="panel"><header class="panel-head"><h3>Appearance</h3></header>
   <div class="setting-row"><span><strong>Theme</strong><small>Saved on this device.</small></span>${segmented('themeChoice',[['light','Light'],['dark','Dark']],theme)}</div>
   <div class="setting-row"><span><strong>Font style</strong><small>Varsity turns headings and buttons into stitched patches.</small></span>${segmented('styleChoice',[['classic','Classic'],['varsity','Varsity']],varsity()?'varsity':'classic')}</div>
   <form id="settings-form" class="settings-form">
    <label class="switch-row"><input type="checkbox" name="reducedMotion" role="switch" ${state.settings.reducedMotion?'checked':''}><span class="switch" aria-hidden="true"></span><span><strong>Reduce motion</strong><small>Calmer animations and a static merge celebration.</small></span></label>
    <label class="field-label" for="settings-workspace">Local checkout${p?` for <strong>${esc(p.name)}</strong>`:' · default'}</label>
    <input class="field" id="settings-workspace" name="workspace" value="${esc(state.settings.workspaces?.[p?.repo.toLowerCase()]||state.settings.workspace||'')}" placeholder="/Users/you/projects/repository">
    <p class="hint">Pulsar verifies the repository remote and uses a separate worktree for each run. ${p?'Choose “All projects” in Workspace to edit the default.':'Pick a project in Workspace to set its own path.'}</p>
    <p class="error-text" role="alert" data-form-error></p>
    <div class="row-actions"><button class="button primary" type="submit">${icon('check')}Save settings</button></div>
   </form>
  </section>
  <section class="panel"><header class="panel-head"><h3>Skill library</h3></header><p class="hint pad">Skills and project guidance live inside this Pulsar installation and are shared with chat commands.</p><div class="row-actions pad"><button class="button ghost small" data-do="nav" data-page="skills">${icon('book')}Browse skills</button></div></section>
 </div>`;
}

/* ───────────────────────── Modal, toast, celebration ───────────────────────── */

function openModal(content,{kind='dialog',label='',render:renderer=null}={}){
 modalRender=renderer;
 modal.className=kind;
 if(label)modal.setAttribute('aria-labelledby',label);else modal.removeAttribute('aria-labelledby');
 modal.innerHTML=`<button class="icon-button modal-close" data-do="closeModal" aria-label="Close">${icon('x')}</button><div class="modal-body">${content}</div>`;
 if(!modal.open)modal.showModal();
}
function refreshModal(){
 if(!modal.open||!modalRender)return;
 const body=modal.querySelector('.modal-body'),top=body?.scrollTop||0;
 if(body){body.innerHTML=modalRender();body.scrollTop=top;}
}
modal.addEventListener('close',()=>{modalRender=null;});
modal.addEventListener('click',e=>{if(e.target===modal)modal.close();});

let toastTimer;
function toast(message,tone='default'){
 const el=document.querySelector('#toast');
 if(tone!=='error'&&el.classList.contains('error-toast')&&el.classList.contains('visible'))return;
 clearTimeout(toastTimer);
 el.classList.toggle('error-toast',tone==='error');el.setAttribute('role',tone==='error'?'alert':'status');
 el.innerHTML=`${icon(tone==='error'?'alert':'check')}<span>${esc(message)}</span><button aria-label="Dismiss notification">${icon('x')}</button>`;
 el.querySelector('button').onclick=()=>el.classList.remove('visible');
 el.classList.add('visible');toastTimer=setTimeout(()=>el.classList.remove('visible'),tone==='error'?10000:5000);
}
function celebrate(message){
 toast(message);if(reducedMotion())return;
 const el=document.querySelector('#confetti');
 el.innerHTML=Array.from({length:70},(_,i)=>`<i style="--x:${Math.random()*100}vw;--delay:${Math.random()*.8}s;--rot:${Math.random()*720-360}deg;--color:${['#a78bfa','#34d399','#fbbf24','#60a5fa','#f472b6'][i%5]};--drift:${Math.random()*300-150}px"></i>`).join('');
 setTimeout(()=>el.innerHTML='',4500);
}
function celebrateNew(){
 const seen=JSON.parse(localStorage.getItem('pulsar-celebrated')||'[]');
 for(const c of state.celebrations||[])if(!seen.includes(c.id)){seen.push(c.id);celebrate(`${c.title} landed. Confirmed by GitHub.`);}
 localStorage.setItem('pulsar-celebrated',JSON.stringify(seen));
}

/* ───────────────────────── Actions ───────────────────────── */

async function syncProject(p,quiet=false){
 try{const result=await api(`/api/projects/${p.id}/sync`,{});await load();if(result.error)toast(result.error,'error');else if(!quiet)toast(`${p.name}: ${plural(result.openCount,'open PR')} read from GitHub.`);}
 catch(e){toast(e.message,'error');}
}
async function startCommand(data,success){
 const run=await api('/api/commands',data);
 state.runs.unshift(run);
 toast(success||`${runTitle(run)} started.`);
 await load();
 return run;
}
function setTheme(theme){
 document.documentElement.dataset.theme=theme;localStorage.setItem('pulsar-theme',theme);
 document.querySelector('meta[name="theme-color"]').content=theme==='dark'?'#0b0d14':'#f6f5fb';
 render();
}
function varsity(){return document.documentElement.dataset.style==='varsity';}
function setStyle(style){
 if(style==='varsity')document.documentElement.dataset.style='varsity';else delete document.documentElement.dataset.style;
 try{localStorage.setItem('pulsar-style',style);}catch{}
 render();
 toast(`Style: ${style==='varsity'?'Varsity':'Classic'}`);
}

const actions={
 nav:t=>go(t.dataset.page),
 heroGem:t=>{if(t.dataset.page==='prs'){ui.projectId='all';ui.prState=t.dataset.filter==='merged'?'merged':'open';ui.prNeedsYou=t.dataset.filter==='needs';if(ui.prState==='merged')loadHistory();}go(t.dataset.page);},
 openProject:t=>{setProject(t.dataset.id);ui.tab='prs';go('workspace');},
 tab:t=>{ui.tab=t.dataset.value;if(ui.tab==='receipt')receiptJobs.clear();else{receiptStopTimer();receiptSoundLib?.stop();receiptWant=null;}writeRoute(true);render();document.getElementById('tab-'+ui.tab)?.focus();},
 projectSort:t=>{ui.projectSort=t.dataset.value;localStorage.setItem('pulsar-project-sort',ui.projectSort);render();},
 onboardingOpen:()=>{ui.onboardingOpen=true;render();document.getElementById('onboarding-repository')?.focus();},
 onboardingClose:()=>{ui.onboardingOpen=false;render();},
 syncProject:()=>{const p=project();if(p)syncProject(p);},
 projectSkills:()=>{ui.skillGroup='project:'+ui.projectId;ui.skillQuery='';go('skills');},
 prFilter:t=>{ui.prFilter=t.dataset.value;render();if(ui.prFilter==='closed'&&!project()?.historyObservedAt)loadHistory();},
 loadHistory:()=>loadHistory(true),
 clearSelection:()=>{ui.selectedPRs=[];render();},
 openAction:t=>actionDialog(t.dataset.action),
 chainMove:t=>{const f=t.form?.elements,prefs={publish:f?.publish?.checked,merge:f?.merge?.checked,workspace:f?.workspace?.value};const ids=ui.selectedPRs,i=ids.indexOf(t.dataset.id),j=i+Number(t.dataset.dir);if(i>=0&&j>=0&&j<ids.length)[ids[i],ids[j]]=[ids[j],ids[i]];actionDialog('chain',prefs);},
 prActivity:t=>{ui.expandedPR=ui.expandedPR===t.dataset.id?'':t.dataset.id;render();},
 prDetail:t=>prDetail(t.dataset.id),
 workOnPR:t=>{const pr=state.prs.find(p=>p.id===t.dataset.id),p=pr&&projectByRepo(pr.repo);if(!p)return;setProject(p.id);ui.tab='prs';ui.prFilter='open';ui.selectedPRs=[pr.id];go('workspace');},
 localRun:async t=>{t.disabled=true;try{await api(`/api/prs/${t.dataset.id}/run`,{action:t.dataset.kind});toast(`${ACTIONS[t.dataset.kind].label} started. The report streams below.`);await load();}catch(e){toast(e.message,'error');t.disabled=false;}},
 stopRun:async t=>{t.disabled=true;try{await api(`/api/runs/${t.dataset.id}/stop`,{});toast('Stopping the run…');await load();}catch(e){toast(e.message,'error');t.disabled=false;}},
 stopBatch:async t=>{t.disabled=true;try{await api(`/api/project-runs/${t.dataset.id}/stop`,t.dataset.project?{projectId:t.dataset.project}:{});toast(t.dataset.project?'Stopping that project…':'Stopping all projects…');await load();}catch(e){toast(e.message,'error');t.disabled=false;}},
 journeyStage:t=>{journeySelection.set(t.dataset.run,t.dataset.stage);render();refreshModal();},
 journeyFollow:t=>{journeySelection.delete(t.dataset.run);render();refreshModal();},
 findIssues:async t=>{t.disabled=true;try{const run=await startCommand({command:'status',target:ui.projectId,issueTask:'discover',issueUrls:[]},'Searching for issues. Results appear below when the agent finishes.');expandedIssueRuns.add(run.id);}catch(e){toast(e.message,'error');t.disabled=false;}},
 launchIssues:()=>{const p=project(),urls=issueSelections.get(p.id)||[],ready=eligibleIssues(p);openModal(`<form id="issue-launch-form" class="dialog-form"><header class="dialog-head"><span class="dialog-icon">${icon('rocket')}</span><div><h2 id="dialog-title">Launch ${plural(urls.length,'issue')}</h2><p>Pulsar rechecks readiness, then implements the eligible issues within the project’s limits.</p></div></header><section class="dialog-section"><ol class="picked-list">${urls.map(u=>{const i=ready.find(x=>x.url===u);return `<li><span class="num">#${esc(i?.number)}</span><span class="title">${esc(i?.title||u)}</span></li>`;}).join('')}</ol></section><section class="dialog-section"><h3>Permissions</h3>${switchRow('publish',false,'Push changes and publish PRs','Off: work stays local. You can review and publish it later.')}</section>${agentLine()}<p class="error-text" role="alert" data-form-error></p><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit" ${isBusy()?'disabled':''}>${icon('rocket')}Run Launch</button></footer></form>`,{label:'dialog-title'});},
 issuePublish:t=>openModal(`<form id="issue-publish-form" class="dialog-form" data-run="${esc(t.dataset.id)}"><header class="dialog-head"><span class="dialog-icon">${icon('rocket')}</span><div><h2 id="dialog-title">Review &amp; publish PR</h2><p>Pulsar checks your saved work and publishes or updates the PR once it’s ready. The PR stays open for maintainer review.</p></div></header>${!state.capabilities?.issueRecovery?'<p class="hint" role="status">Server update pending. The active run must finish before Pulsar can restart.</p>':''}<p class="error-text" role="alert" data-form-error></p><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit" ${!state.capabilities?.issueRecovery||isBusy()?'disabled':''}>Review &amp; publish PR</button></footer></form>`,{label:'dialog-title'}),
 toggleIssueRun:t=>{const id=t.dataset.id;expandedIssueRuns.has(id)?expandedIssueRuns.delete(id):expandedIssueRuns.add(id);render();document.querySelector(`[data-do="toggleIssueRun"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});},
 batchMode:t=>{ui.batch.mode=t.dataset.value;if(ui.batch.mode==='selected'&&!ui.batch.ids.size)state.projects.filter(p=>p.queueTracked!==false).forEach(p=>ui.batch.ids.add(p.id));render();},
 batchNext:t=>{ui.batch.next=t.dataset.value==='true';render();},
 toggleBatchRow:t=>{const k=t.dataset.id;expandedBatchRows.has(k)?expandedBatchRows.delete(k):expandedBatchRows.add(k);render();},
 prState:t=>{ui.prState=t.dataset.value;ui.prLimit=30;render();if(ui.prState!=='open')loadHistory();},
 toggleNeedsYou:()=>{ui.prNeedsYou=!ui.prNeedsYou;render();},
 morePRs:()=>{ui.prLimit+=30;render();},
 trackPR:()=>openModal(`<form id="import-form" class="dialog-form"><header class="dialog-head"><span class="dialog-icon">${icon('pr')}</span><div><h2 id="dialog-title">Track a pull request</h2><p>Paste any GitHub PR. Pulsar reads its checks and reviews with your GitHub sign-in. Read-only.</p></div></header><label class="field-label" for="pr-url">Pull request URL</label><input class="field" type="url" id="pr-url" name="url" required placeholder="https://github.com/owner/repo/pull/123" autofocus><p class="error-text" role="alert" data-form-error></p><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit">${icon('plus')}Track PR</button></footer></form>`,{label:'dialog-title'}),
 activityFilter:t=>{ui.activityFilter=t.dataset.value;render();},
 toggleRun:t=>{const id=t.dataset.id;expandedRuns.has(id)?expandedRuns.delete(id):expandedRuns.add(id);render();},
 moreActivity:()=>{ui.activityLimit+=25;render();},
 skillGroup:t=>{ui.skillGroup=t.dataset.value;ui.skillQuery='';ui.skillLimit=150;render();},
 skillDoc:t=>{ui.skillDocId=t.dataset.id;writeRoute();render();window.scrollTo({top:0});loadSkills();},
 skillBack:()=>{ui.skillDocId='';ui.skillDoc=null;writeRoute();render();},
 moreSkills:()=>{ui.skillLimit+=150;render();},
 copy:async t=>{try{await navigator.clipboard.writeText(t.dataset.text);toast('Copied to clipboard.');}catch{toast('Select the text and copy it manually.');}},
 receiptRange:t=>{receiptReset();ui.receiptRange=t.dataset.value;receiptReset();writeRoute(true);render();},
 receiptPrintKey:()=>{
  if(!receiptLib)return;
  receiptReset();
  const s=receiptSound();s?.unlock();s?.click();
  receiptWant={key:receiptKey(),at:Date.now()};
  loadReceipt(ui.receiptRange);render();
 },
 receiptShare:async()=>{
  if(!receiptLib)return;
  const file=await receiptPng();if(!file)return;
  try{
   if(receiptCanShare(file)){await navigator.share({files:[file],title:file.name.replace(/\.png$/,''),text:'My merged PRs, printed by the MERGE-O-MATIC 40.'});return;}
  }catch(e){if(e?.name==='AbortError')return;}
  receiptSaveFile(file,file.name);toast(`Saved ${file.name}.`);
 },
 receiptDownload:async()=>{
  const file=await receiptPng();if(!file)return;
  receiptSaveFile(file,file.name);toast(`Saved ${file.name}.`);
 },
 receiptClipSave:()=>{
  if(!receiptClip)return;
  const {name}=receiptClip;receiptSaveFile(receiptClip,name);
  modal.close();toast(`Saved ${name}.`);
 },
 receiptRecord:()=>{
  if(!receiptRecorder()||!receiptLib){toast('Recording is not available in this browser.','error');return;}
  if(receiptBusy()){toast('Wait for this print to finish, then record.');return;}
  receiptSound();receiptRecAsk={error:'',waiting:false};
  openModal(receiptRecDialog(),{label:'dialog-title',render:receiptRecDialog});
 },
 // The click on Record & Print is the gesture getDisplayMedia needs, so the capture is requested right here.
 receiptRecGo:()=>{
  const rec=receiptRecorder(),el=document.querySelector('.rm-frame');
  if(!rec||!el||!receiptLib||rec.state!=='idle'||receiptBusy())return;
  const s=receiptSound(),want=modal.querySelector('input[name="recSound"]')?.checked!==false;
  if(s&&s.muted===want)s.setMuted(!want);
  s?.unlock();
  const dpr=Math.min(2,window.devicePixelRatio||1),even=n=>Math.max(2,Math.round(n/2)*2);
  const bar=Math.round(Math.max(0,document.querySelector('.topbar')?.getBoundingClientRect().bottom||0));
  // Element Capture paints the frame even where the app bar covers it; drop those rows so the video matches the view.
  const hidden=f=>{const r=el.getBoundingClientRect();return r.width?Math.max(0,bar-Math.max(0,r.top))*f.width/r.width:0;};
  const box=receiptRecLayout(el,bar);
  receiptRecEnv.compose=receiptRecLib.canvasCompositor(document,{width:even(el.getBoundingClientRect().width*dpr),height:even(box*dpr),background:getComputedStyle(el).backgroundColor,hidden});
  receiptRecTarget=el;receiptRecAsk={error:'',waiting:true};
  const started=rec.start({element:el,title:receiptLib.printTitle(project()?.name,ui.receiptRange),audio:s?.captureStream?.()||null,onPress:receiptPressKey,view:{width:window.innerWidth,height:window.innerHeight,dpr}});
  refreshModal();
  started.then(mode=>{
   if(!mode){receiptRecUnfit();el.classList.remove('is-recording');receiptRecTarget=null;receiptSoundLib?.releaseCapture?.();if(receiptRecAsk){receiptRecAsk.waiting=false;refreshModal();}return;}
   receiptRecAsk=null;if(modal.open)modal.close();
   if(mode==='tab')toast('Recording the whole tab: this browser cannot crop to the machine.');
  });
 },
 receiptRecStop:()=>receiptRec?.stop('stop'),
 receiptTear:()=>{const job=receiptJobs.get(receiptKey());if(!job||receiptLib?.jobPhase(job,Date.now()).phase!=='ready')return;job.tearAt=Date.now();const s=receiptSound();s?.stop();s?.unlock();s?.tear();render();},
 receiptMute:()=>{const s=receiptSound();if(!s)return;if(s.status==='locked')s.unlock();else s.setMuted(!s.muted);receiptSoundChanged();},
 jlMode:t=>{if(t.dataset.mode!==jl.mode)journeyMode(t.dataset.mode,{user:true});},
 jlLivePick:t=>{jl.livePicked=true;if(t.dataset.id===jl.livePr){journeyRerender();return;}jl.livePr=t.dataset.id;journeyRerender();},
 jlToggle:()=>{jl.playing=!jl.playing;if(jl.playing&&jl.step===journeyScenes[jl.mode].length-1)journeyMode(jl.mode);else{journeyApply(false);journeySchedule();}},
 jlNext:()=>{const last=jl.step===journeyScenes[jl.mode].length-1;if(last)journeyMode(jl.mode);else journeyGo(jl.step+1);},
 jlBack:()=>journeyGo(jl.step-1),
 jlJump:t=>journeyGo(Number(t.dataset.step)),
 theme:()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'),
 themeChoice:t=>setTheme(t.dataset.value),
 style:()=>{setStyle(varsity()?'classic':'varsity');document.querySelector('.style-toggle')?.focus({preventScroll:true});},
 styleChoice:t=>setStyle(t.dataset.value),
 agentChoice:t=>{if(t.dataset.value!==selectedAgent())saveAgent({agent:t.dataset.value});},
 agentSettings:()=>{modal.close();go('settings');},
 checkConnection:async t=>{t.disabled=true;try{connections=await api('/api/connections');render();toast('Connections checked.');}catch{toast('Could not reach Pulsar. Check that the local server is running.','error');}finally{t.disabled=false;}},
 closeModal:()=>modal.close()
};
document.addEventListener('click',async e=>{
 const t=e.target.closest('[data-do]');
 if(t&&!t.disabled&&actions[t.dataset.do]){if(t.tagName==='A')e.preventDefault();await actions[t.dataset.do](t,e);return;}
 const stop=e.target.closest('[data-command-stop]');
 if(stop){stop.disabled=true;try{await api(`/api/runs/${stop.dataset.commandStop}/stop`,{});await load();}catch(err){toast(err.message,'error');stop.disabled=false;}}
});

const changes={
 project:t=>{setProject(t.value);writeRoute();render();},
 onboardingRun:t=>{ui.onboardingRunId=t.value;render();},
 selectAll:t=>{const p=project();if(!p)return;const rows=[...document.querySelectorAll('[data-change="selectPR"]')].map(x=>x.value);ui.selectedPRs=t.checked?[...new Set([...ui.selectedPRs,...rows])]:ui.selectedPRs.filter(id=>!rows.includes(id));render();},
 selectPR:t=>{ui.selectedPRs=t.checked?[...new Set([...ui.selectedPRs,t.value])]:ui.selectedPRs.filter(id=>id!==t.value);render();},
 selectIssue:t=>{const p=project(),set=new Set(issueSelections.get(p.id)||[]);t.checked?set.add(t.value):set.delete(t.value);issueSelections.set(p.id,[...set]);render();},
 batchCommand:t=>{ui.batch.command=t.value;ui.batch.publish=false;render();},
 batchProject:t=>{const b=ui.batch;if(b.mode==='all'){b.mode='selected';b.ids=new Set(state.projects.filter(p=>p.queueTracked!==false).map(p=>p.id));}t.checked?b.ids.add(t.value):b.ids.delete(t.value);render();},
 batchPublish:t=>{ui.batch.publish=t.checked;},
 agentModel:t=>saveAgent({model:t.value})
};
document.addEventListener('change',e=>{
 const fn=changes[e.target.dataset?.change];if(fn){fn(e.target);return;}
 const form=e.target.closest('#action-form');
 if(form&&e.target.name==='publish')for(const dependent of [form.elements.merge,form.elements.markReady]){if(dependent){dependent.disabled=!e.target.checked;if(!e.target.checked)dependent.checked=false;dependent.closest('.switch-row').classList.toggle('is-disabled',!e.target.checked);}}
});
document.addEventListener('input',e=>{
 const key=e.target.dataset?.input;if(!key)return;
 ui[key]=e.target.value;
 if(key==='prQuery')ui.prLimit=30;
 if(key!=='onboardingRepository')render();
});
document.addEventListener('keydown',e=>{
 if(e.key==='/'&&!e.target.closest('input,textarea,select')&&!modal.open){const s=app.querySelector('.search input');if(s){e.preventDefault();s.focus();}}
 const tab=e.target.closest?.('[role="tab"][data-do="tab"]');
 if(tab&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const keys=[...tab.parentElement.querySelectorAll('[data-do="tab"]')].map(b=>b.dataset.value),i=keys.indexOf(ui.tab);ui.tab=e.key==='Home'?keys[0]:e.key==='End'?keys.at(-1):keys[(i+(e.key==='ArrowRight'?1:keys.length-1))%keys.length];writeRoute(true);render();document.getElementById('tab-'+ui.tab)?.focus();}
});

async function submitForm(form,work){
 const button=form.querySelector('[type="submit"]'),error=form.querySelector('[data-form-error]');
 if(button)button.disabled=true;if(error)error.textContent='';
 try{await work();}catch(err){if(error&&modal.contains(form))error.textContent=err.message;else toast(err.message,'error');if(button)button.disabled=false;}
}
const submits={
 'action-form':form=>submitForm(form,async()=>{
  const action=form.dataset.action,p=project(),data=new FormData(form);
  const payload=action==='explain'?{command:'status',intent:'explain',target:p.id,prIds:ui.selectedPRs}:{command:action,target:p.id,prIds:ui.selectedPRs,prUrls:'',publish:data.has('publish'),merge:data.has('merge'),markReady:data.has('markReady'),workspace:data.get('workspace')||'',next:true};
  await startCommand(payload,`${ACTIONS[action].label} started for ${plural(ui.selectedPRs.length,'PR')}.`);
  ui.selectedPRs=[];modal.close();render();window.scrollTo({top:0,behavior:reducedMotion()?'auto':'smooth'});
 }),
 'issue-launch-form':form=>submitForm(form,async()=>{
  const p=project(),urls=(issueSelections.get(p.id)||[]).filter(u=>eligibleIssues(p).some(i=>i.url===u));
  if(!urls.length)throw new Error('Select an available issue first.');
  const run=await startCommand({command:'launch',target:p.id,issueTask:'implement',issueUrls:urls,publish:form.elements.publish.checked},'Launch started. Follow it below or in Activity.');
  expandedIssueRuns.add(run.id);issueSelections.set(p.id,[]);modal.close();render();
 }),
 'issue-publish-form':form=>submitForm(form,async()=>{const run=await startCommand({target:ui.projectId,resumeRunId:form.dataset.run},'Resuming your contribution.');expandedIssueRuns.add(run.id);modal.close();render();}),
 'batch-form':form=>submitForm(form,async()=>{
  const d=ui.batch;
  const batch=await api('/api/project-runs',{command:d.command,...(d.mode==='selected'?{projectIds:[...d.ids]}:{}),next:d.next,publish:['repair','launch','train'].includes(d.command)&&d.publish});
  toast(`${ACTIONS[batch.command].label} started across ${plural(batch.projects.filter(x=>x.status!=='skipped').length,'project')}.`);await load();
 }),
 'onboarding-form':form=>submitForm(form,async()=>{ui.onboardingError='';try{const run=await api('/api/commands',{command:'bootstrap',repository:ui.onboardingRepository,publish:false,merge:false});ui.onboardingRunId=run.id;await load();}catch(e){ui.onboardingError=e.message;render();}}),
 'import-form':form=>submitForm(form,async()=>{
  const pr=await api('/api/prs',{url:new FormData(form).get('url'),mode:'loop'});
  const p=projectByRepo(pr.repo);if(p)setProject(p.id);else ui.projectId='all';
  await load();modal.close();ui.prState=pr.state==='OPEN'?'open':pr.state==='MERGED'?'merged':'unmerged';ui.prNeedsYou=false;go('prs');toast('Pull request tracked. You’re looking at live GitHub data.');prDetail(pr.id);
 }),
 'settings-form':form=>submitForm(form,async()=>{
  const data=new FormData(form);
  await api('/api/settings',{workspace:data.get('workspace'),repo:project()?.repo,reducedMotion:data.has('reducedMotion')});
  await api('/api/projects/discover',{});await load();toast('Settings saved.');
  form.querySelector('[type="submit"]').disabled=false;
 })
};
document.addEventListener('submit',e=>{const fn=submits[e.target.id];if(fn){e.preventDefault();fn(e.target);}});

/* ───────────────────────── Boot ───────────────────────── */

readRoute();render();
load().then(()=>{if(ui.page==='skills')loadSkills();const p=project();if(p&&!p.observedAt&&p.provider==='github')syncProject(p,true);});
loadConnections();
let backgroundTimer,backgroundLoading=false;
const stream=new EventSource('/api/events');
// Dev-mode live reload. Events are queued until the lazily loaded module is ready; they are never sent outside dev mode.
let devHandler=null;const devQueue=[],onDev=e=>devHandler?devHandler(e):devQueue.push(e);
stream.addEventListener('dev-hello',onDev);stream.addEventListener('dev-reload',onDev);
import('./dev-reload.js').then(m=>{devHandler=m.devReload();devQueue.splice(0).forEach(devHandler);},()=>{});
stream.onmessage=()=>{clearTimeout(backgroundTimer);backgroundTimer=setTimeout(async()=>{if(backgroundLoading){stream.onmessage();return;}backgroundLoading=true;try{await load(true);}finally{backgroundLoading=false;}},300);};
