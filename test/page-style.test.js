import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {STYLES,STYLE_NAMES,menuMarkup,nextFocus,openFocus,toggleLabel,normalizeStyle} from '../public/style-menu.js';
import {batFrames} from '../public/halloween.js';

const THEME_JS=readFileSync(new URL('../public/theme.js',import.meta.url),'utf8');

// Runs theme.js as the browser does before first paint, against a stored map, and returns what it painted.
function boot(stored={},{dark=false}={}){
  const store=new Map(Object.entries(stored)),writes=[];
  const meta={content:''},root={dataset:{}};
  const localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>{writes.push([k,v]);store.set(k,String(v));}};
  const context={localStorage,matchMedia:()=>({matches:dark}),document:{documentElement:root,querySelector:()=>meta}};
  context.window=context;
  vm.runInNewContext(THEME_JS,context);
  return {root,meta,store,writes,api:context.pulsarStyle,stored:()=>Object.fromEntries(store)};
}

test('retired style values migrate to Normal under the same key',()=>{
  const off=boot({'pulsar-style':'classic'});
  assert.equal(off.root.dataset.style,undefined,'classic paints as Normal');
  assert.equal('patches' in off.root.dataset,false);
  assert.equal(off.store.get('pulsar-style'),'normal','and is saved again as normal');

  const on=boot({'pulsar-style':'halloween'});
  assert.equal(on.root.dataset.style,'halloween');
  assert.equal(on.root.dataset.patches,'');
  assert.deepEqual(on.writes,[],'a current value is not rewritten');

  for(const [value,style] of [['varsity','normal'],['on','normal'],['true','normal'],['off','normal'],['false','normal'],['fancy','normal']]){
    const b=boot({'pulsar-style':value});
    assert.equal(b.api.get(),style,`${value} reads as ${style}`);
    assert.equal(b.store.get('pulsar-style'),style);
  }
});

test('Normal stays the default and nothing is written until a style is chosen',()=>{
  const b=boot();
  assert.equal(b.api.get(),'normal');
  assert.equal(b.root.dataset.style,undefined);
  assert.deepEqual(b.writes,[]);
  assert.equal(b.meta.content,'#f6f5fb');
  assert.equal(boot({},{dark:true}).meta.content,'#0b0d14');
});

test('a chosen style persists and is applied before first paint on the next load, in light and dark',()=>{
  const first=boot({'pulsar-theme':'dark'});
  assert.equal(first.api.set('halloween'),'halloween');
  assert.equal(first.root.dataset.style,'halloween');
  assert.equal(first.root.dataset.patches,'');
  assert.equal(first.meta.content,'#150b21');
  const next=boot(first.stored());
  assert.equal(next.root.dataset.style,'halloween');
  assert.equal(next.root.dataset.theme,'dark','appearance is kept separately');
  assert.equal(next.meta.content,'#150b21');
  assert.equal(boot({...first.stored(),'pulsar-theme':'light'}).meta.content,'#f7ecd8');

  assert.equal(next.api.set('normal'),'normal');
  assert.equal(next.root.dataset.style,undefined);
  assert.equal('patches' in next.root.dataset,false);
  assert.equal(boot(next.stored()).api.get(),'normal');
  assert.equal(next.api.set('bogus'),'normal','unknown values fall back to Normal');
});

test('the menu offers Normal, Halloween and Iso glow as radio items with only the current one checked',()=>{
  assert.deepEqual(STYLES,['normal','halloween','iso-glow']);
  for(const current of STYLES){
    const html=menuMarkup(current);
    const items=[...html.matchAll(/<button[^>]*role="menuitemradio"[^>]*aria-checked="(true|false)"[^>]*data-choice="([\w-]+)"/g)].map(m=>[m[2],m[1]]);
    assert.deepEqual(items,STYLES.map(s=>[s,String(s===current)]));
    assert.equal((html.match(/tabindex="-1"/g)||[]).length,3,'items are reached with the arrow keys, not Tab');
    assert.match(toggleLabel(current),new RegExp(`Page style: ${STYLE_NAMES[current]}\\.`));
  }
  assert.match(menuMarkup('normal'),/sm-icon is-normal[^>]*>Aa</);
  assert.doesNotMatch(menuMarkup('normal'),/sm-icon is-varsity/);
  assert.match(menuMarkup('normal'),/sm-icon is-halloween/);
  assert.doesNotMatch(menuMarkup('halloween'),/data-style=/,'items must not match the root [data-style] palette selectors');
  assert.equal(normalizeStyle('classic'),'normal');
});

test('arrow keys, Home and End move focus through the menu and wrap; opening focuses the checked item',()=>{
  assert.equal(nextFocus('ArrowDown',0,2),1);
  assert.equal(nextFocus('ArrowDown',1,2),0);
  assert.equal(nextFocus('ArrowUp',0,2),1);
  assert.equal(nextFocus('Home',1,2),0);
  assert.equal(nextFocus('End',0,2),1);
  assert.equal(nextFocus('Enter',1,2),null,'Enter activates the item as a click');
  assert.equal(openFocus('halloween'),1);
  assert.equal(openFocus('varsity'),0,'a retired style opens on Normal');
  assert.equal(openFocus('nonsense'),0);
  assert.equal(openFocus('normal','last'),2);
  assert.equal(openFocus('iso-glow'),2);
});

test('the bat starts and ends hidden at the lantern and circles it',()=>{
  const g={cx:150,cy:31,w:30,h:28},f=batFrames(g,1);
  assert.equal(f[0].opacity,0);assert.equal(f.at(-1).opacity,0);
  assert.equal(f[0].offset,0);assert.equal(f.at(-1).offset,1);
  assert.ok(f.every((x,i)=>i===0||x.offset>=f[i-1].offset),'offsets increase');
  const xs=f.slice(3,-2).map(x=>Number(/translate\(([-\d.]+)px/.exec(x.transform)[1]));
  assert.ok(Math.min(...xs)<g.cx-g.w/2&&Math.max(...xs)>g.cx+g.w/2,'the loop passes both sides of the letter');
  assert.ok(Number(/,([-\d.]+)px\)/.exec(f.at(-1).transform)[1])<0,'it leaves off the top of the page');
});

test('Iso glow persists in light and dark without the Halloween patches',()=>{
  const b=boot({'pulsar-theme':'dark'});
  assert.equal(b.api.set('iso-glow'),'iso-glow');
  assert.equal(b.root.dataset.style,'iso-glow');
  assert.equal('patches' in b.root.dataset,false,'stitched patches belong to Halloween only');
  assert.equal(b.meta.content,'#0e0f11');
  assert.equal(boot({...b.stored(),'pulsar-theme':'light'}).meta.content,'#efede7');
  const from=boot({'pulsar-style':'halloween'});
  from.api.set('iso-glow');
  assert.equal('patches' in from.root.dataset,false,'switching from Halloween drops the patches');
  assert.match(menuMarkup('iso-glow'),/sm-icon is-iso/);
  assert.equal(STYLE_NAMES['iso-glow'],'Iso glow');
});
