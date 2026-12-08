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
/* Claude Code takes the model and the effort separately; a choice is saved as one id, claude-opus-5-5-xhigh, like the
   Grok Build ids. Coding stages get Opus at extra high; reading stages get Sonnet. */
export const CLAUDE_MODELS=[{id:'claude-opus-5-5',label:'Claude Opus 5.5'},{id:'claude-sonnet-5-5',label:'Claude Sonnet 5.5'}];
export const CLAUDE_EFFORTS=['low','medium','high','xhigh','max'];
export const CLAUDE_RECOMMENDED={default:'claude-sonnet-5-5-high',triage:'claude-sonnet-5-5-medium',research:'claude-sonnet-5-5-high',build:'claude-opus-5-5-xhigh',repair:'claude-opus-5-5-xhigh',review:'claude-opus-5-5-high',shepherd:'claude-sonnet-5-5-medium',learn:'claude-sonnet-5-5-high',testing:'claude-sonnet-5-5-high'};
export function claudeModel(id){
 const m=/^(.+)-(low|medium|high|xhigh|max)$/.exec(String(id||''));
 return m&&CLAUDE_MODELS.some(x=>x.id===m[1])?{model:m[1],effort:m[2]}:null;
}
export const claudeChoice=(settings={},stage='default')=>claudeModel(settings.claudeModels?.[stage])||claudeModel(CLAUDE_RECOMMENDED[stage])||claudeModel(CLAUDE_RECOMMENDED.default);
export function updateClaudeModels(settings,models){
 if(!models||typeof models!=='object'||Array.isArray(models))throw Error('Choose Claude models by stage.');
 const next={...(settings.claudeModels||{})};
 for(const [stage,id] of Object.entries(models)){
  if(!Object.hasOwn(CLAUDE_RECOMMENDED,stage)||id!==''&&!claudeModel(id))throw Error('Choose a supported Claude model for each stage.');
  if(id)next[stage]=id;else delete next[stage];
 }
 return next;
}
// Grok Build runs Google's Gemini models: Hydrogen reads, Neon writes code, at extra high for Build and Repair.
export const GROK_RECOMMENDED={triage:'gemini-4-hydrogen-high',research:'gemini-4-neon-high',build:'gemini-4-neon-xhigh',repair:'gemini-4-neon-xhigh',shepherd:'gemini-4-hydrogen-medium',learn:'gemini-4-hydrogen-high',testing:'gemini-4-neon-high'};
export const GROK_DEFAULT='gemini-4-neon-high';
/* Grok Build stages without a route in the shared factory file (Triage, Build and Repair have one) keep their model here;
   a stage without one uses the default model. */
export const CURSOR_STAGES=['research','shepherd','learn','testing'];
export const cursorChoice=(settings={},stage='default')=>settings.cursorModels?.[stage]||settings.model||'';
export function updateCursorModels(settings,models){
 if(!models||typeof models!=='object'||Array.isArray(models))throw Error('Choose Grok Build models by stage.');
 const next={...(settings.cursorModels||{})};
 for(const [stage,model] of Object.entries(models)){
  if(!CURSOR_STAGES.includes(stage)||model!==''&&!(typeof model==='string'&&/^[\w.:/-]{1,100}$/.test(model)))throw Error('Choose a Grok Build model for Research, Shepherd, Learn or Testing.');
  if(model)next[stage]=model;else delete next[stage];
 }
 return next;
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
