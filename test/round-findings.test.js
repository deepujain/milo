import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classifyRounds} from '../lib/round-findings.js';

const f=(interest,title,line=10,path='docs/ca.mdx')=>({interest,title,path,line,severity:'P1'});

test('each push\'s findings are new, on text the push before added, or back from an earlier push', () => {
 const rounds=classifyRounds([
  {oid:'a',findings:[f('docs','The guide says rebuild applies a changed CA',10)]},
  {oid:'b',touched:{'docs/ca.mdx':[[20,40]]},findings:[f('ops','The replacement procedure has no scheduler handoff',30),f('security','Credentials replay through the host shell',90)]},
  {oid:'c',touched:{'docs/ca.mdx':[[50,55]]},findings:[f('docs','The guide still says rebuild applies a changed CA',12)]},
  {oid:'d',touched:{'docs/other.mdx':null},findings:[f('docs','A link targets a missing page',3,'docs/other.mdx')]}]);
 assert.deepEqual(rounds.map(r=>r.findings.map(x=>x.kind)),[['new'],['last','new'],['again'],['last']]);
 assert.equal('touched' in rounds[1],false,'the added lines stay on the server');
});

test('the timeline shows the findings strip with a play control, and the server serves it', () => {
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(app,/\$\{pr\.issue\?'':roundFindingsStrip\(pr\)\}\n <\/section>/);
 assert.match(app,/data-do="frPlay"/);
 assert.match(server,/\/\^\\\/api\\\/prs\\\/\(\[\\w-\]\+\)\\\/findings\$\//);
});
