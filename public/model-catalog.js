/* The Cursor model picker, laid out like Cursor's own: Auto, then one row per current model at the effort it runs
   with, and every other model and effort the Cursor CLI lists when you search. Only models the CLI lists are shown,
   because Starfighter runs Cursor through the CLI. */
export const FEATURED=[
 ['claude-opus-5-5','medium'],
 ['claude-sonnet-5-5','high'],
 ['gpt-5.6-sol','medium'],
 ['gemini-4-carbon','medium'],
 ['gemini-4-argon','medium'],
 ['cursor-grok-4.6','xhigh'],
 ['composer-2.5',''],
];
const EFFORTS={none:'None',low:'Low',medium:'Medium',high:'High',xhigh:'Extra High','extra-high':'Extra High',max:'Max'};
const EFFORT_ID=/-(none|low|medium|high|xhigh|extra-high|max)(?=(?:-fast|-thinking)*$)/;
const EFFORT_WORDS=/\s(?:None|Low|Medium|High|Extra High|Max)(?=\s|$)/g;

// "Claude Opus 5.5 1M High Fast" with id claude-opus-5-5-high-fast -> {name:"Claude Opus 5.5 Fast", effort:"High"}.
export function modelRow(m){
 const effort=EFFORTS[EFFORT_ID.exec(m.id)?.[1]]||'';
 const name=String(m.label||m.id).replace(/\s+/g,' ').replace(/\s1M\b/g,'').replace(EFFORT_WORDS,'').replace(/\s+/g,' ').trim()||m.id;
 return {id:m.id,name,effort,search:`${name} ${effort} ${m.id}`.toLowerCase()};
}
export function modelRows(models){
 const all=models.filter(m=>m.id&&m.id!=='auto').map(modelRow),byId=new Map(all.map(r=>[r.id,r]));
 const featured=FEATURED.map(([family,effort])=>byId.get(effort?`${family}-${effort}`:family)).filter(Boolean);
 const top=new Set(featured.map(r=>r.id));
 return {featured,rest:all.filter(r=>!top.has(r.id))};
}
// Without a search: Auto, the featured rows and the current choice. With one: every row whose words all match.
export function modelShown(row,{query='',featured=false,selected=false}={}){
 const words=String(query).toLowerCase().split(/\s+/).filter(Boolean);
 return words.length?words.every(w=>row.search.includes(w)):featured||selected;
}
