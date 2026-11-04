import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {stateDir,legacyEnv,currentName} from '../lib/state-dir.js';

test('an install from before the rename keeps its .kokoro folder until a .warpspeed one exists',()=>{
 const root=mkdtempSync(join(tmpdir(),'ws-state-'));
 assert.equal(stateDir(root),join(root,'.warpspeed'));
 mkdirSync(join(root,'.kokoro'));assert.equal(stateDir(root),join(root,'.kokoro'));
 mkdirSync(join(root,'.warpspeed'));assert.equal(stateDir(root),join(root,'.warpspeed'));
});

test('KOKORO_ settings are read as WARPSPEED_ ones unless the new one is set',()=>{
 const env=legacyEnv({KOKORO_DATA_DIR:'/old',KOKORO_DEV:'1',WARPSPEED_DEV:'0'});
 assert.equal(env.WARPSPEED_DATA_DIR,'/old');assert.equal(env.WARPSPEED_DEV,'0');
});

test('records written under earlier names read as Warp Speed, and the Kokoro TTS model keeps its name',()=>{
 assert.equal(currentName('Pulsar declared RFR while Kokoro waited'),'Warp Speed declared RFR while Warp Speed waited');
 assert.equal(currentName('without the Kokoro TTS model'),'without the Kokoro TTS model');
 assert.equal(currentName(null),'');
});
