// Verified release dates, not dates inferred from a model's version or CLI order.
// Unknown releases stay hidden until this catalog is updated from primary sources.
const opusSource='https://www.anthropic.com/claude/opus';
const openaiSource='https://developers.openai.com/api/docs/changelog';
export const releases=[
 ['claude-opus-5-5','2026-09-22','Claude',opusSource],
 ['claude-sonnet-5-5','2026-09-28','Claude','https://www.anthropic.com/claude-sonnet-5-5'],
 ['claude-opus-5','2026-07-24','Claude',opusSource],
 ['claude-opus-4-8','2026-05-28','Claude',opusSource],
 ['claude-opus-4-7','2026-04-16','Claude',opusSource],
 ['gpt-5.6-sol','2026-07-09','OpenAI',openaiSource],
 ['gpt-5.6-terra','2026-07-09','OpenAI',openaiSource],
 ['gpt-5.6-luna','2026-07-09','OpenAI',openaiSource],
 ['gpt-5.5','2026-04-23','OpenAI','https://openai.com/index/introducing-gpt-5-5/'],
 ['composer-2.5','2026-05-18','Cursor','https://cursor.com/blog/composer-2-5'],
 ['cursor-grok-4.6','2026-08-12','Cursor / xAI','https://cursor.com/blog/grok-4-6'],
 ['gemini-3.8-flash','2026-09-02','Google','https://blog.google/innovation-and-ai/models-and-research/gemini-models/3-8-flash-and-3-8-flash-cyber/'],
].map(([id,date,provider,source])=>({id,date,provider,source}));
const recommended={
 high:['claude-opus-5-5-high','gpt-5.6-sol-high','cursor-grok-4.6-high','gemini-3.8-flash-high'],
 medium:['claude-opus-5-5-medium','gpt-5.6-sol-medium','composer-2.5','gemini-3.8-flash-medium'],
};
export function recentRelease(release,now=new Date()){
 const cutoff=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-6,1));
 const lastDay=new Date(Date.UTC(cutoff.getUTCFullYear(),cutoff.getUTCMonth()+1,0)).getUTCDate();
 cutoff.setUTCDate(Math.min(now.getUTCDate(),lastDay));
 const date=new Date(`${release.date}T00:00:00Z`);
 return date>=cutoff&&date<=now;
}
export function modelGroups(models,{now=new Date(),query=''}={}){
 const available=new Map(models.map(m=>[m.id,m]));
 const releaseFor=m=>releases.find(r=>m.id===r.id||m.id.startsWith(`${r.id}-`));
 const recent=models.filter(m=>{const r=releaseFor(m);return r&&recentRelease(r,now);});
 const eligible=new Map(recent.map(m=>[m.id,m]));
 const used=new Set(),recommendedReleases=new Set();
 const pick=effort=>recommended[effort].flatMap(id=>{
  const m=eligible.get(id);if(!m)return [];
  const r=releaseFor(m);used.add(id);recommendedReleases.add(r.id);
  const label=m.label.replace(/\s+/g,' ').trim();
  return [{...m,label:`${r.provider} · ${label}${effort==='medium'&&!/medium/i.test(label)?id==='composer-2.5'?' · Default':' · Medium':''}`}];
 });
 const high=pick('high'),medium=pick('medium');
 // One representative per remaining release; avoid dozens of effort/fast duplicates.
 const rest=releases.filter(r=>!recommendedReleases.has(r.id)&&recentRelease(r,now)).flatMap(r=>{
  const choices=recent.filter(m=>releaseFor(m)===r&&!used.has(m.id));
  const m=choices.find(m=>m.id===`${r.id}-high`)||choices.find(m=>m.id===r.id)||choices.find(m=>m.id===`${r.id}-medium`);
  return m?[m]:[];
 }).sort((a,b)=>a.label.localeCompare(b.label));
 const q=query.trim().toLowerCase();
 return [['Recommended — High',high],['Recommended — Medium',medium],['Other recent models',rest]].map(([name,list])=>[name,list.filter(m=>available.has(m.id)&&(!q||`${m.label} ${m.id}`.toLowerCase().includes(q)))]);
}
