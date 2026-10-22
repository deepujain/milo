import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');

test('issue runs use one result status, an agent report and a collapsed agent log',()=>{
 assert.match(source,/<th>Started<\/th><th>Run<\/th><th>Result<\/th><th>Harness<\/th><th><span class="sr-only">Actions<\/span><\/th>/);
 assert.doesNotMatch(source,/<th>Outcome<\/th>/);
 assert.match(source,/run-status-running[^>]*[\s\S]*In progress/);
 assert.match(source,/<h4>Agent report<\/h4>/);
 assert.match(source,/<details class="report issue-agent-log"[^>]*><summary>Agent log<\/summary><pre class="issue-live-log">/);
 assert.doesNotMatch(source,/<summary>Technical log<\/summary>/);
});

test('issue discovery has no duplicate progress banner or footer',()=>{
 assert.doesNotMatch(source,/Searching for eligible issues/);
 assert.doesNotMatch(source,/Results will appear when this run finishes/);
 assert.doesNotMatch(source,/Pulsar · Every step in sight/);
 assert.match(source,/class="button amber compact" data-command-stop/);
});

test('issue results render only inside each run as a table',()=>{
 assert.match(source,/class="data-table issue-result-table\$\{gated\?' has-gates':''\}"/);
 assert.match(source,/<th>Issue<\/th><th>Title<\/th>\$\{gated\?'<th>Checks<\/th>':''\}<th>Status<\/th><th><span class="sr-only">Details<\/span><\/th>/);
 assert.match(source,/data-do="toggleDetails"/);
 assert.doesNotMatch(source,/Not available to pick/);
 assert.doesNotMatch(source,/Available to pick/);
 assert.doesNotMatch(source,/rows\.length\+' available to pick'/);
 assert.doesNotMatch(source,/<th>Issue discussed<\/th><th>Why it cannot be picked<\/th>/);
});

test('finished triage, research and launch runs can be deleted from the row menu after a confirmation',async()=>{
 assert.match(source,/const canDelete=r=>r\.status!=='running'&&\(r\.issueTask==='discover'\|\|r\.issueTask==='assess'\|\|r\.issueTask==='implement'&&!\(r\.savedWork&&!r\.abandonedAt\)&&!launchPRs\(r,p\)\.length\)/);
 assert.match(source,/data-do="deleteTriage" data-ids="\$\{esc\(deletable\.join\(' '\)\)\}">\$\{icon\('trash'\)\}Delete all<\/button>/);
 assert.match(source,/if\(canDelete\(r\)\)items\.push\(`<button type="button" role="menuitem" class="danger" data-do="deleteTriage" data-ids="\$\{esc\(r\.id\)\}">/);
 assert.match(source,/<details class="row-menu" data-key="rmenu-/);
 assert.match(source,/<form id="triage-delete-form"[\s\S]*?Nothing on GitHub changes\./);
 assert.match(source,/'triage-delete-form':form=>submitForm\(form,async\(\)=>\{.*?api\('\/api\/runs\/delete',\{ids\}\)/);
 const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/r\.issueTask==='implement'&&!\(r\.savedWork&&!r\.abandonedAt\)\)&&!processes\.has\(r\.id\)/);
});

test('a running launch says its stage in one plain line, not the agent narration',()=>{
 assert.match(source,/repair:n=>`Implementing #\$\{n\}`/);
 assert.match(source,/:\(ISSUE_SAY\[stage\]\|\|ISSUE_SAY\.review\)\(number\);/);
 assert.doesNotMatch(source,/last activity \$\{relative/);
});

test('uncommitted leftovers with nothing running do not pull the orb back to Repair',()=>{
 assert.match(source,/if\(local&&\(local\.ahead>0\|\|local\.dirty>0&&fresh\)\)\{/);
});

test('on a draft, CodeRabbit says it waits for ready for review instead of not started',()=>{
 assert.match(source,/const parLine=\(cats,draftRabbit\)=>\{if\(!cats\?\.length\)return \[draftRabbit\?'waits for ready for review':'not started','none'\];/);
 assert.match(source,/parLine\(f\.islands\?\.\[i\],i===JS\.rabbit&&Boolean\(f\.draft\)\)/);
});

test('the triage dock launches only the ticked candidates, and every ready one only when none is ticked', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const pick=app.match(/triagePick:t=>\{[^\n]*\},\n/)[0].replace(/,\n$/,'').replace(/^triagePick:/,'');
  const run=(ticked)=>{const sel=new Map([['p',ticked]]),ready=[{url:'a'},{url:'b'},{url:'c'}];let launched;
    new Function('project','eligibleIssues','researchableIssues','issueSelections','actions',`return (${pick})`)(()=>({id:'p'}),()=>ready,()=>[],sel,{launchIssues:()=>{launched=sel.get('p');}})({dataset:{kind:'ready'}});return launched;};
  assert.deepEqual(run(['b']),['b'],'one ticked launches one');
  assert.deepEqual(run([]),['a','b','c']);
  assert.match(app,/<span>Launch \$\{ticked\.length\?nums\(ticked\):plural\(ready\.length,'candidate'\)\}<\/span>/,'the button names what it launches');
});

test('a pickable row ticks as a whole and shows selected; the dock leaves Triage more to the button above', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(app,/issue-row\$\{pickable\?' pickable':''\}\$\{pickable&&selected\.has\(i\.url\)\?' selected':''\}"\$\{pickable\?` data-do="tickIssue"/);
  assert.match(app,/tickIssue:\(t,e\)=>\{if\(e\?\.target\?\.closest\('a,button,input,summary,label,\.issue-more'\)\)return;/,'links, buttons and the box keep their own clicks');
  assert.match(css,/tr\.issue-row\.selected>td\{background:var\(--amethyst-soft\)\}/);
  assert.doesNotMatch(app,/<td class="issue-pick">/,'the cell no longer borrows the Pick an issue panel styles');
  const dock=app.slice(app.indexOf('function triageDock('),app.indexOf('return `<div class="action-dock issue-dock triage-dock"'));
  assert.doesNotMatch(dock,/triageMore|findIssues/);
});
