import test from 'node:test';
import {e2eChecks,imageBuilds,issueLabel} from '../lib/projects.js';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {rebrand,renamer} from '../scripts/rebrand.js';
import {forms,brandScript,carryEnv,readBrand} from '../lib/brand.js';

// Fixture names that are not the product's, so a real rename never rewrites this test.
const OLD={name:'Moon Shot',slug:'moonshot'},NEW={name:'Star Fighter',slug:'starfighter'};

test('every spelling of the name changes in one pass, and kept strings stay', ()=>{
  const r=renamer(forms(OLD.name,OLD.slug),forms(NEW.name,NEW.slug),['acme/moonshot']);
  assert.equal(r('Moon Shot runs MOONSHOT_DATA_DIR in ~/.moonshot for MoonShotApp; MOON SHOT GOAL; moon-shot moon_shot Moonshot'),
    'Star Fighter runs STARFIGHTER_DATA_DIR in ~/.starfighter for StarFighterApp; STAR FIGHTER GOAL; star-fighter star_fighter Starfighter');
  assert.equal(r('see github.com/acme/moonshot and ~/.moonshot'),'see github.com/acme/moonshot and ~/.starfighter');
  assert.equal(r('handlers.moonShot; Moon shot ready'),'handlers.starFighter; Star fighter ready','camelCase and sentence case too');
  const grow=renamer(forms('Shot','shot'),forms('Shot Two','shottwo'));
  assert.equal(grow('Shot'),'Shot Two','a new name containing the old one is replaced once');
});

test('npm run rebrand rewrites files and paths, records the old name, and regenerates the page brand', ()=>{
  const root=mkdtempSync(join(tmpdir(),'rebrand-'));
  try{
    const git=(...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8'});
    git('init','-q');
    writeFileSync(join(root,'brand.json'),JSON.stringify({...NEW,tagline:'Factory',applied:OLD,former:[{name:'Old',slug:'old'}],keep:['acme/moonshot']}));
    mkdirSync(join(root,'library/moonshot'),{recursive:true});
    writeFileSync(join(root,'library/moonshot/SKILL.md'),'# Moon Shot\nUse MOONSHOT_RUN_ID. Repo acme/moonshot.\n');
    writeFileSync(join(root,'app.js'),"localStorage.getItem('moonshot-theme');\n");
    git('add','-A');
    const check=rebrand(root,{check:true});
    assert.ok(check.pending>0);assert.ok(existsSync(join(root,'library/moonshot/SKILL.md')),'check changes nothing');
    const done=rebrand(root);
    assert.deepEqual(done.paths,[['library/moonshot/SKILL.md','library/starfighter/SKILL.md']]);
    assert.equal(readFileSync(join(root,'library/starfighter/SKILL.md'),'utf8'),'# Star Fighter\nUse STARFIGHTER_RUN_ID. Repo acme/moonshot.\n');
    assert.ok(!existsSync(join(root,'library/moonshot')),'the emptied folder goes');
    assert.equal(readFileSync(join(root,'app.js'),'utf8'),"localStorage.getItem('starfighter-theme');\n");
    const b=JSON.parse(readFileSync(join(root,'brand.json'),'utf8'));
    assert.deepEqual(b.applied,NEW);assert.deepEqual(b.former.map(f=>f.slug),['old','moonshot']);
    assert.match(readFileSync(join(root,'public/brand.js'),'utf8'),/"name":"Star Fighter".*"former":\["old","moonshot"\]/);
    assert.equal(rebrand(root,{check:true}).pending,0,'a second run has nothing left');
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('this checkout has no rename left half applied', ()=>{
  const r=rebrand(new URL('..',import.meta.url).pathname,{check:true});
  assert.equal(r.pending,0,`brand.json names ${r.to} but ${r.files.length} files, ${r.paths.length} paths${r.script?' and public/brand.js':''} still need npm run rebrand`);
});

test('settings and environment saved under an earlier name carry over', ()=>{
  const brand={...readBrand(),...forms(NEW.name,NEW.slug),former:[forms(OLD.name,OLD.slug)]};
  const env=carryEnv({MOONSHOT_DATA_DIR:'/data',STARFIGHTER_DEV:'1',MOONSHOT_DEV:'0'},brand);
  assert.equal(env.STARFIGHTER_DATA_DIR,'/data');assert.equal(env.STARFIGHTER_DEV,'1','the current name wins');
  const store=new Map([['moonshot-theme','dark'],['starfighter-sound','off'],['moonshot-sound','on']]);
  const localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,v)};
  Object.defineProperty(localStorage,'keys',{value:()=>[...store.keys()]});
  const window={};new Function('window','localStorage','Object',brandScript(brand).replace(/BRAND\./g,'window.BRAND.'))(window,localStorage,{keys:o=>o.keys()});
  assert.equal(store.get('starfighter-theme'),'dark');assert.equal(store.get('starfighter-sound'),'off');
});

test('adapter lines parse under the current name and every former one',()=>{
 for(const name of ['Starfighter','Warp Speed','WarpSpeed','Kokoro']){
  assert.deepEqual(e2eChecks(`${name} E2E checks: a, b\n${name} E2E selection: pick`),{suites:['a','b'],select:['pick']},name);
  assert.equal(imageBuilds(`${name} image builds: none`),false,name);
  assert.equal(issueLabel(`${name} issue label: \`v1\``),'v1',name);
 }
 assert.equal(issueLabel('Other issue label: v1'),undefined);
});
