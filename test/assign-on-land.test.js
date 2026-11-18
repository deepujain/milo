import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');

test('an issue is assigned once its PR lands, never before work starts',()=>{
 const claim=server.slice(server.indexOf("url.pathname==='/api/issues/claim'"),server.indexOf('const match=/^\\/api\\/prs\\/([\\w-]+)\\/run$/'));
 const assign=server.slice(server.indexOf("url.pathname==='/api/issues/assign'"),server.indexOf("url.pathname==='/api/text/tidy'"));
 for(const part of [claim,assign]){assert.doesNotMatch(part,/issues\/\$\{n\}\/assignees/);assert.match(part,/deferAssign\(p\.repo,n,issue\.me\)/);}
 assert.equal((server.match(/void assignLanded\(/g)||[]).length,3,'every place that sees a merge assigns what waited on it');
 assert.match(server,/const refs=new Set\(\(pr\.closingIssuesReferences\|\|\[\]\)\.map/);
 assert.match(app,/to you on GitHub once its PR lands, never before/);
});
