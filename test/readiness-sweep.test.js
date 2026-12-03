import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('a red signatures row is read again after five minutes, even while a run carries the PR',()=>{
 assert.match(server,/const unsignedStale=pr=>pr\.readiness\?\.head===pr\.headRefOid&&pr\.readiness\.rows\?\.some\(x=>x\.id==='signatures'&&x\.state==='failed'\)&&Date\.now\(\)-Date\.parse\(pr\.readiness\.at\|\|0\)>5\*60000;/);
 assert.match(server,/uncounted\(pr\)\|\|unsignedStale\(pr\)\)return true;/);
 assert.match(server,/if\(!unsignedStale\(pr\)&&store\.state\.runs\.some\(r=>r\.status==='running'&&runPRIds\(r\)\.includes\(pr\.id\)\)\)continue;/);
});
