// Separate provider choices: changing agents never passes a Claude model to Codex.
export const CODEX_MODELS=[
 {id:'gpt-6.2-sol',label:'GPT-6.2 Sol'},
 {id:'gpt-6.2-astra',label:'GPT-6.2 Astra'},
 {id:'gpt-6.1-sol',label:'GPT-6.1 Sol'},
 {id:'gpt-6.1-terra',label:'GPT-6.1 Terra'},
 {id:'gpt-6-astra',label:'GPT-6 Astra'},
 {id:'gpt-6-sol',label:'GPT-6 Sol'},
 {id:'gpt-6-luna',label:'GPT-6 Luna'},
];
export const CODEX_RECOMMENDED={default:'gpt-6.2-sol',triage:'gpt-6-luna',research:'gpt-6.2-sol',build:'gpt-6.2-astra',repair:'gpt-6.2-astra',review:'gpt-6.2-sol',shepherd:'gpt-6.2-sol',learn:'gpt-6.2-sol',testing:'gpt-6.2-sol'};
export const codexModel=id=>typeof id==='string'&&CODEX_MODELS.some(m=>m.id===id);
export function codexChoices(settings={},stage='default'){
 const saved=settings.codexModels||{};
 return saved[stage]||saved.default||CODEX_RECOMMENDED[stage]||CODEX_RECOMMENDED.default;
}
export function updateCodexModels(settings,models){
 if(!models||typeof models!=='object'||Array.isArray(models))throw Error('Choose Codex models by stage.');
 const next={...(settings.codexModels||{})};
 for(const [stage,model] of Object.entries(models)){
  if(!Object.hasOwn(CODEX_RECOMMENDED,stage)||model!==''&&!codexModel(model))throw Error('Choose a supported Codex model for each stage.');
  if(model)next[stage]=model;else delete next[stage];
 }
 return next;
}
