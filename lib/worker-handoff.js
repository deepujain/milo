// SPDX-License-Identifier: Apache-2.0

// Providers share a verified checkout, never thread IDs, transcripts, command
// strings or raw patch contents. These categories describe past attempts.
// Exit status alone does not establish coverage or permission to publish.
const checks=[
 ['Go tests',/\bgo test\b/],['Python tests',/\b(?:pytest|unittest)\b/],
 ['Rust tests',/\bcargo (?:nextest run|test)\b/],
 ['tests',/\b(?:node --test|(?:npm|yarn|pnpm|bun) (?:run )?(?:test|check)|vitest|jest|ctest|gradlew test|make test|mvn test)\b/],
 ['lint',/\b(?:lint|eslint|ruff|golangci-lint|clippy)\b/],
 ['build',/\b(?:build|compile|make)\b/]
];
const stages=['prepare','review','repair','checks','delivery','validating','checking','executing'];
const providers=['codex','claude','cursor','devin','perplexity'];
const sha=value=>typeof value==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const validChecks=rows=>rows.slice(-8).filter(c=>checks.some(([kind])=>kind===c.kind)&&
 ['passed','timed out','failed'].includes(c.outcome)).map(({kind,outcome})=>({kind,outcome}));
const recentChecks=run=>{
 const results=[];
 for(const entry of run.progress||[]){
  if(entry.kind!=='command')continue;
  const text=String(entry.text||''),line=text.split('\n',1)[0],exit=/\nExit: (\d+)\s*$/.exec(text);
  // A shell pipeline or compound command reports the exit of its last
  // process. Never infer a passing check from a later successful command.
  if(!exit||/[;|&]/.test(line)||/\b(?:echo|printf|git)\s/.test(line))continue;
  const check=checks.find(([,re])=>re.test(line));
  if(check)results.push({kind:check[0],outcome:exit[1]==='0'?'passed':exit[1]==='124'?'timed out':'failed'});
 }
 return results.slice(-8);
};

function nextStep(h){
 if(h.changed)return 'The PR head changed. Refresh GitHub and compare the saved changes before continuing. Retest affected paths.';
 if(h.trees.some(t=>t.dirty!==false))return 'Inspect git status and the staged and unstaged diffs first. Preserve all existing changes.';
 if(h.checks.at(-1)?.outcome==='timed out')return 'Choose a narrower regression or a different validation path before repeating a timeout.';
 if(h.checks.at(-1)?.outcome==='failed')return 'Investigate the failed step first. Change the approach before retrying it.';
 if(h.stage==='checks'||h.stage==='delivery')return 'Verify the candidate and upstream head, then finish outstanding checks and publication steps.';
 return 'Check the saved work against upstream. Continue at the first unfinished step.';
}

export function captureHandoff({run,trees,prs=[],prior}){
 const heads=(run.prIds||[]).slice(0,10).map(id=>{
  const pr=prs.find(p=>p.id===id);
  const head=run.prHeads?.[id];
  const current=pr?.headRefOid;
  return {number:count(pr?.number),head:sha(head)?head:null,current:sha(current)?current:null};
 });
 const changed=heads.some(h=>h.current&&h.head&&h.head!==h.current)||
  Boolean(prior?.heads?.some(old=>old.current&&!heads.some(h=>h.number===old.number&&h.current===old.current)));
 const stage=[prior?.stage,run.progress?.at(-1)?.stage,run.checkpoint?.stage,run.guidanceStage].find(s=>stages.includes(s))||'prepare';
 const provider=prior?.provider||run.agent;
 const h={stage,provider:providers.includes(provider)?provider:'worker',
  attempt:count(run.checkpoint?.attempt),round:count(prior?.round??run.goal?.rounds?.length),
  heads,changed,trees,checks:changed||trees.length>1||heads.length>1?[]:prior?.checks?validChecks(prior.checks):recentChecks(run)};
 h.next=nextStep(h);
 return h;
}

// Reconstruct notes from a closed vocabulary even after reading saved state.
export function handoffPrompt(run){
 const h=run.checkpoint?.handoff;
 if(!h)return '';
 const trees=h.trees.filter(t=>/^((pr|issue)-[1-9]\d*)(-\d+)?$/.test(t.name)&&sha(t.head));
 const heads=h.heads.filter(p=>p.number&&sha(p.current)).map(p=>'PR #'+count(p.number)+' at '+p.current);
 const notes=trees.map(t=>t.name+' at '+t.head+' ('+(t.dirty==null?'status unknown':t.dirty?count(t.changes)+(t.changes===1?' local change':' local changes'):'clean')+')');
 const stage=stages.includes(h.stage)?h.stage:'prepare';
 const results=validChecks(h.checks);
 return '\nMilo checkpoint. Last stage '+stage+', round '+count(h.round)+'. '+
  (notes.length?'Recovered workspace verified on disk. '+notes.join(', ')+'. ':'No verified workspace. Inspect the checkout first. ')+
  (heads.length?'Observed '+heads.join(', ')+'. ':'')+
  (results.length?'Recent command outcomes in order (historical only): '+results.map(c=>c.kind+' '+c.outcome).join(', ')+'. ':'')+
  nextStep(h)+' Check existing PRs before creating one. Reuse only independently verified results for identical inputs. All publication checks still apply.\n';
}
