/* Pulsar Loop: one agent conversation per PR, resumed round by round until the PR is ready for review (RFR).
   The agent works while there is contributor-owned work; while only CI or reviewers remain, Pulsar polls GitHub
   (no model cost) and resumes the same conversation with only the new facts. */
export const LOOP_MAX_ROUNDS=5;
export const LOOP_STUCK=3;
export const LOOP_WAIT_MS=3*3600000;
export const LOOP_POLL_MS=120000;
// Right after a push GitHub has not registered the new head's checks yet; no checks then means "not started", not "none".
export const LOOP_SETTLE_MS=10*60000;

const LOOP_GATE_GUIDANCE=`Before reporting blocked or wait-maintainer, verify the current head/run, actual gate reason, authenticated account permissions, and this run's authority. Approve eligible routine CI yourself when already authorized and supported; workflow execution approval is not an approving code review or permission to merge, deploy, waive gates, or run unapproved live qualification. Read back the result; reconcile an already-started run instead of restarting it. Escalate only an evidenced remaining boundary. Keep the head stable while evaluation runs; being behind alone is not a reason to update. Preserve prior results as historical evidence and distinguish saved goal state, agent execution, and hosted CI.`;

export const LOOP_FIRST=`
PULSAR LOOP: this is round 1 of ${LOOP_MAX_ROUNDS}. Pulsar keeps this conversation and resumes it for each later round. When only CI, a review bot, the PR Advisor or a reviewer's re-review remains on the head you pushed, end your turn with the pulsar-prs block (next: wait-review): Pulsar waits for GitHub at no model cost and resumes you here with the results. Do not poll, sleep or watch checks yourself.
${LOOP_GATE_GUIDANCE}`;

const PENDING_STATES=['PENDING','EXPECTED','QUEUED','IN_PROGRESS','WAITING','REQUESTED'];
const FAILED=['FAILURE','TIMED_OUT','CANCELLED','ACTION_REQUIRED','STARTUP_FAILURE','ERROR'];
const checkName=c=>c.name||c.context||'check';
export function pendingChecks(pr){
 return (pr?.statusCheckRollup||[]).filter(c=>c.__typename==='StatusContext'||c.context&&!c.name?PENDING_STATES.includes(String(c.state||'').toUpperCase()):String(c.status||'').toUpperCase()!=='COMPLETED').map(checkName);
}
export function failedChecks(pr){
 return (pr?.statusCheckRollup||[]).filter(c=>FAILED.includes(String(c.conclusion||c.state||'').toUpperCase())).map(c=>({name:checkName(c),url:c.detailsUrl||c.targetUrl||''}));
}

// Consecutive rounds that ended on the same problem: the agent is stuck and a person should look.
export function repeats(rounds,signature){let n=0;for(const r of [...rounds].reverse()){if(r.signature!==signature)break;n++;}return n;}

/* The next Loop step after a round or a wait. entry is the agent's pulsar-prs entry for the PR; activity lists review
   comments and reviews by others since the round ended. Returns {stop,reason}, {wait,reason} or {resume,message}. */
export function loopDecision({entry,pr,round,rounds=[],activity=[],max=LOOP_MAX_ROUNDS,settling=false}){
 const head=String(pr?.headRefOid||'').slice(0,7);
 if(pr?.state&&pr.state!=='OPEN')return {stop:pr.state==='MERGED'?'merged':'closed',reason:`The PR is ${pr.state.toLowerCase()}.`};
 if(!entry)return {stop:'blocked',reason:'The agent ended its round without saying what is next.'};
 if(['tooling','blocked','upstream','local'].includes(entry.outcome)&&entry.next!=='retry-repair'||entry.outcome==='tooling')return {stop:'blocked',owner:entry.owner,reason:entry.reason||'This environment stopped the work.'};
 if(['comment','close','wait-upstream','wait-maintainer'].includes(entry.next))return {stop:'blocked',owner:entry.owner,reason:entry.reason||'Someone else must act next.'};
 const more=(signature,message)=>{
  if(round>=max)return {stop:'cap',reason:`Reached ${max} rounds. Last: ${signature}`};
  if(repeats(rounds,signature)>=LOOP_STUCK-1)return {stop:'stuck',reason:`${LOOP_STUCK} rounds in a row ended on the same problem: ${signature}`};
  return {resume:true,signature,message};
 };
 if(entry.next==='retry-repair')return more(entry.reason||'a contributor-owned fix remains',`A contributor-owned fix remains: ${entry.reason||'see your last round'}. Continue on the current head ${head}.`);
 // The base can move while CI runs, so conflicts are checked on every decision, not only by the agent's round.
 if(pr?.mergeable==='CONFLICTING')return more('merge conflict with the base',`The PR now conflicts with its base branch: GitHub reports CONFLICTING on ${head}. Update the branch from the base, resolve the conflicts keeping the intent of both sides, rerun the affected tests and push.`);
 const pending=pendingChecks(pr);
 if(pr?.mergeable==='UNKNOWN')return {wait:true,reason:`Waiting for GitHub to check ${head} for conflicts`};
 if(settling&&!(pr?.statusCheckRollup||[]).length)return {wait:true,reason:`Waiting for CI to start on ${head}`};
 if(pending.length)return {wait:true,reason:`Waiting for ${pending.length===1?pending[0]:`${pending.length} checks`} on ${head}`};
 const failed=failedChecks(pr);
 if(failed.length||activity.length){
  const lines=[...(failed.length?[`Checks that failed on ${head}: ${failed.map(f=>f.url?`${f.name} (${f.url})`:f.name).join('; ')}.`]:[]),
   ...activity.map(a=>`${a.kind==='review'?`Review ${String(a.state||'').toLowerCase().replace('_',' ')}`:'Comment'} from @${a.author}${a.path?` on ${a.path}${a.line?`:${a.line}`:''}`:''}: ${String(a.body||'').replace(/\s+/g,' ').slice(0,400)}${a.url?` (${a.url})`:''}`)];
  const signature=[...failed.map(f=>f.name),...activity.map(a=>`${a.author}:${a.kind}`)].sort().join(', ');
  return more(signature,`CI and review results since your last round:\n${lines.map(l=>`- ${l}`).join('\n')}\nDecide which are caused by this PR, fix those, and say which are not and why.`);
 }
 return {stop:entry.next==='mark-ready'&&pr?.isDraft?'draft':'rfr',reason:entry.next==='mark-ready'&&pr?.isDraft?'Ready for review except the draft state.':`Every check is green on ${head} and no new review activity.`};
}

export function resumePrompt({round,max=LOOP_MAX_ROUNDS,message}){
 return `PULSAR LOOP, round ${round} of ${max}. Same PR, same permissions, same standing instructions and direction as before.
${message}
${LOOP_GATE_GUIDANCE}
Review the current head again where it changed, repair contributor-owned problems, run the tests that matter, and push only as this run permits. Use the same [PULSAR_STAGE:...] markers. When only CI, a review bot or a reviewer's re-review remains, end your turn: Pulsar waits for GitHub and resumes you with the results, so do not poll or sleep. End with the same fenced pulsar-prs block for the current head.`;
}
