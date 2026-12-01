import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('provider selection stays available before or after a failed connection check',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const rows=app.slice(app.indexOf('function agentRows(){'));
 const source=/const choice=id=>\{[\s\S]*?;\};/.exec(rows)[0];
 for(const current of ['codex','cursor'])for(const connections of [{},{codex:{connected:false},cursor:{connected:false}}]){
  const choice=new Function('selectedAgent','AGENT_NAMES','connections',source+'return choice;')(()=>current,{codex:'Codex',cursor:'Cursor'},connections);
  for(const id of ['codex','cursor']){
   const html=choice(id);
   assert.doesNotMatch(html,/disabled/);
   assert.match(html,new RegExp(`aria-pressed="${current===id}"`));
  }
 }
});
