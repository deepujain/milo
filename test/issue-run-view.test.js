import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');

test('issue runs use one result status, an agent report and a collapsed agent log',()=>{
 assert.match(source,/<th>Started<\/th><th>Run<\/th><th>Result<\/th><th>Harness<\/th><th>Action<\/th>/);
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
 assert.match(source,/class="data-table issue-result-table\$\{discover\?' has-gates':''\}"/);
 assert.match(source,/<th>Issue<\/th><th>Title<\/th>\$\{discover\?'<th>Checks<\/th>':''\}<th>Status<\/th><th><span class="sr-only">Details<\/span><\/th>/);
 assert.match(source,/data-do="toggleDetails"/);
 assert.doesNotMatch(source,/Not available to pick/);
 assert.doesNotMatch(source,/Available to pick/);
 assert.doesNotMatch(source,/rows\.length\+' available to pick'/);
 assert.doesNotMatch(source,/<th>Issue discussed<\/th><th>Why it cannot be picked<\/th>/);
});

test('finished triage runs can be deleted one at a time or all at once after a confirmation',()=>{
 assert.match(source,/const canDelete=r=>r\.issueTask==='discover'&&r\.status!=='running'/);
 assert.match(source,/data-do="deleteTriage" data-ids="\$\{esc\(deletable\.join\(' '\)\)\}">\$\{icon\('trash'\)\}Delete all<\/button>/);
 assert.match(source,/\$\{canDelete\(r\)\?`<button class="button ghost small delete-runs" data-do="deleteTriage" data-ids="\$\{esc\(r\.id\)\}">Delete<\/button>`:''\}/);
 assert.match(source,/<form id="triage-delete-form"[\s\S]*?Nothing on GitHub changes\./);
 assert.match(source,/'triage-delete-form':form=>submitForm\(form,async\(\)=>\{.*?api\('\/api\/runs\/delete',\{ids\}\)/);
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
