import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {STYLES,STYLE_NAMES,menuMarkup,nextFocus,openFocus,toggleLabel,normalizeStyle} from '../public/style-menu.js';

test('the cat style is called Whiskers, after orbit\'s module', () => {assert.equal(STYLE_NAMES.game,'Whiskers');});
test('the pages sit in one menu, as in Spark: a bottom bar, a left rail on wide screens, and the header and pages run full width', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.ok(!app.includes('class="main-nav"'),'the header carries no page links');
  assert.match(app,/<nav class="bottom-nav" data-nav aria-label="Main" style="--nav-n:\$\{NAV\.length\}">/);
  assert.match(css,/^\.bottom-nav\{position:fixed;[^}]*grid-template-columns:repeat\(var\(--nav-n,5\),minmax\(0,1fr\)\)/m,'one column per page, outside any media query');
  assert.doesNotMatch(css,/\.bottom-nav\{display:none\}|max-width:1680px/);
  assert.match(css,/^\.action-dock\{[^}]*bottom:84px/m,'the dock floats above the bar');
  const wide=css.match(/@media \(min-width:1024px\)\{\n([\s\S]*?)\n\}/)?.[1]||'';
  assert.match(wide,/\.bottom-nav\{top:63px;right:auto;display:flex;flex-direction:column;[^}]*width:var\(--rail\)/,'a rail on the left, just under the header');
  assert.match(wide,/\.bottom-nav:is\(:hover,:focus-within,\.held\)\{width:var\(--rail-open\)/,'it opens for the pointer and for keyboard focus');
  assert.match(wide,/\.page:has\(~ \.bottom-nav:is\(:hover,:focus-within,\.held\)\)\{padding-left:calc\(var\(--rail-open\) \+ 32px\)/,'the page slides over to make room');
});
import {batFrames} from '../public/halloween.js';
import {planeFrames} from 'orbit/crayon';

const THEME_JS=readFileSync(new URL('../public/theme.js',import.meta.url),'utf8');

// Runs theme.js as the browser does before first paint, against a stored map, and returns what it painted.
function boot(stored={},{dark=false}={}){
  const store=new Map(Object.entries(stored)),writes=[];
  const meta={content:''},root={dataset:{}};
  const localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>{writes.push([k,v]);store.set(k,String(v));}};
  const context={localStorage,matchMedia:()=>({matches:dark}),document:{documentElement:root,querySelector:()=>meta}};
  context.window=context;
  vm.runInNewContext(THEME_JS,context);
  return {root,meta,store,writes,context,api:context.starfighterStyle,stored:()=>Object.fromEntries(store)};
}

test('retired style values migrate to Normal under the same key',()=>{
  const off=boot({'starfighter-style':'classic'});
  assert.equal(off.root.dataset.style,undefined,'classic paints as Normal');
  assert.equal(off.store.get('starfighter-style'),'normal','and is saved again as normal');

  const on=boot({'starfighter-style':'crayon'});
  assert.equal(on.root.dataset.style,'crayon');
  assert.deepEqual(on.writes,[],'a current value is not rewritten');

  for(const [value,style] of [['halloween','normal'],['varsity','normal'],['on','normal'],['true','normal'],['off','normal'],['false','normal'],['fancy','normal']]){
    const b=boot({'starfighter-style':value});
    assert.equal(b.api.get(),style,`${value} reads as ${style}`);
    assert.equal(b.store.get('starfighter-style'),style);
  }
});

test('Normal stays the default and nothing is written until a style is chosen',()=>{
  const b=boot();
  assert.equal(b.api.get(),'normal');
  assert.equal(b.root.dataset.style,undefined);
  assert.deepEqual(b.writes,[]);
  assert.equal(b.root.dataset.themeMode,'auto','with nothing saved the theme follows the time of day');
  assert.equal(b.root.dataset.theme,b.context.starfighterTheme.byClock());
  assert.equal(b.meta.content,b.root.dataset.theme==='dark'?'#0b0d14':'#f6f5fb');
});

test('a chosen style persists and is applied before first paint on the next load, in light and dark',()=>{
  const first=boot({'starfighter-theme':'dark'});
  assert.equal(first.api.set('crayon'),'crayon');
  assert.equal(first.root.dataset.style,'crayon');
  assert.equal(first.meta.content,'#1c3a2f');
  const next=boot(first.stored());
  assert.equal(next.root.dataset.style,'crayon');
  assert.equal(next.root.dataset.theme,'dark','appearance is kept separately');
  assert.equal(next.meta.content,'#1c3a2f');
  assert.equal(boot({...first.stored(),'starfighter-theme':'light'}).meta.content,'#fbf6ea');

  assert.equal(next.api.set('normal'),'normal');
  assert.equal(next.root.dataset.style,undefined);
  assert.deepEqual(Object.keys(next.root.dataset).sort(),['theme','themeMode'],'Normal leaves only the theme on the root');
  assert.equal(boot(next.stored()).api.get(),'normal');
  assert.equal(next.api.set('bogus'),'normal','unknown values fall back to Normal');
});

test('Crayon is paper in light and a chalkboard in dark, and persists like the others',()=>{
  const b=boot({'starfighter-theme':'light'});
  assert.equal(b.api.set('crayon'),'crayon');
  assert.equal(b.root.dataset.style,'crayon');
  assert.equal(b.meta.content,'#fbf6ea');
  const next=boot({...b.stored(),'starfighter-theme':'dark'});
  assert.equal(next.api.get(),'crayon');
  assert.equal(next.meta.content,'#1c3a2f');
  assert.deepEqual(next.writes,[]);
});

test('Record is a button, not a style: a saved Record style reads, and is saved again, as Normal',()=>{
  const b=boot({'starfighter-style':'record','starfighter-theme':'dark'});
  assert.equal(b.api.get(),'normal');
  assert.equal(b.root.dataset.style,undefined);
  assert.equal(b.store.get('starfighter-style'),'normal');
  assert.equal(b.api.set('record'),'normal','it cannot be chosen as a style');
  const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.doesNotMatch(css,/data-style="record"/,'no rule changes the look');
});

test('the menu offers Normal, Aura, Nebula, Crayon and Game as radio items with only the current one checked',()=>{
  assert.deepEqual(STYLES,['normal','aura','nebula','crayon','game'],'Halloween is out of season, and Record is a button');
  for(const current of STYLES){
    const html=menuMarkup(current);
    const items=[...html.matchAll(/<button[^>]*role="menuitemradio"[^>]*aria-checked="(true|false)"[^>]*data-choice="(\w+)"/g)].map(m=>[m[2],m[1]]);
    assert.deepEqual(items,STYLES.map(s=>[s,String(s===current)]));
    assert.equal((html.match(/tabindex="-1"/g)||[]).length,STYLES.length,'items are reached with the arrow keys, not Tab');
    assert.match(toggleLabel(current),new RegExp(`Page style: ${STYLE_NAMES[current]}\\.`));
  }
  assert.match(menuMarkup('normal'),/sm-icon is-normal[^>]*>Aa</);
  assert.doesNotMatch(menuMarkup('normal'),/sm-icon is-varsity/);
  assert.match(menuMarkup('normal'),/sm-icon is-crayon/);
  assert.doesNotMatch(menuMarkup('normal'),/sm-icon is-halloween/,'Halloween is not offered');
  assert.match(menuMarkup('normal'),/sm-icon is-game/);
  assert.doesNotMatch(menuMarkup('normal'),/sm-icon is-record/,'Record is not a style');
  assert.doesNotMatch(menuMarkup('crayon'),/data-style=/,'items must not match the root [data-style] palette selectors');
  assert.equal(normalizeStyle('classic'),'normal');
});

test('arrow keys, Home and End move focus through the menu and wrap; opening focuses the checked item',()=>{
  assert.equal(nextFocus('ArrowDown',0,4),1);
  assert.equal(nextFocus('ArrowDown',3,4),0);
  assert.equal(nextFocus('ArrowUp',0,4),3);
  assert.equal(nextFocus('Home',3,4),0);
  assert.equal(nextFocus('End',0,4),3);
  assert.equal(nextFocus('Enter',1,4),null,'Enter activates the item as a click');
  assert.equal(openFocus('aura'),1);
  assert.equal(openFocus('nebula'),2);
  assert.equal(openFocus('crayon'),3);
  assert.equal(openFocus('game'),4);
  assert.equal(openFocus('halloween'),0,'out of season it opens on Normal');
  assert.equal(openFocus('varsity'),0,'a retired style opens on Normal');
  assert.equal(openFocus('nonsense'),0);
  assert.equal(openFocus('normal','last'),STYLES.length-1);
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

test('the paper plane leaves the brand hidden, loops once upside down and glides off the right edge',()=>{
  const f=planeFrames({cx:120,cy:30},1280);
  assert.equal(f[0].opacity,0);assert.equal(f.at(-1).opacity,0);
  assert.ok(f.every((x,i)=>i===0||x.offset>=f[i-1].offset),'offsets increase');
  const rot=f.map(x=>Number(/rotate\(([-\d.]+)deg/.exec(x.transform)[1]));
  assert.ok(rot.some(r=>Math.abs(r+180)<20),'it is upside down at the top of the loop');
  assert.ok(Number(/translate\(([-\d.]+)px/.exec(f.at(-1).transform)[1])>1280,'it leaves past the right edge');
});

test('the brand mark keeps the class its beams and rings spin around',()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(app,/<svg class="brand-mark starfighter /);
  assert.match(css,/\.starfighter \*\{transform-box:view-box;transform-origin:16px 16px\}/);
});

test('Crayon comes from orbit: Starfighter marks its header parts and orbit draws the rest',()=>{
  const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
  const html=read('public/index.html'),app=read('public/app.js'),css=read('public/crayon.css');
  assert.equal(JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports['orbit/crayon'],'/orbit/src/crayon.js');
  assert.ok(html.indexOf('/orbit/themes/crayon.css')<html.indexOf('href="/crayon.css"'),'orbit draws first, so the pages Starfighter styles itself win');
  assert.match(app,/^import \{startCrayon,PLANE_SVG,LADYBUG_SVG\} from 'orbit\/crayon';$/m);
  assert.doesNotMatch(app,/from '\.\/crayon\.js'|CRAYON_TOGGLE|CRAYON_SKY/,'no Crayon parts of its own in the header');
  assert.match(read('public/style-menu.js'),/^import \{CRAYON_ICON\} from 'orbit\/crayon';$/m);
  for(const mark of ['<header class="topbar" data-topbar>','<a class="brand" data-brand ','<span class="brand-word" data-wordmark>','<nav class="bottom-nav" data-nav ','theme-toggle" data-theme-toggle '])assert.ok(app.includes(mark),mark);
  assert.match(app,/if\(on&&!crayon\)crayon=startCrayon\(/);
  assert.match(app,/else if\(!on&&crayon\)\{crayon\.stop\(\);crayon=null;\}/,'leaving Crayon takes its parts away');
  assert.match(read('public/theme.js'),/ORBIT = \['aura', 'nebula', 'crayon'\][\s\S]*if \(ORBIT\.includes\(style\)\) root\.dataset\.orbit = style;\n\s*else delete root\.dataset\.orbit;/,'set before first paint');
  for(const drawn of ['.pl-wing','.lb-shell','.sn-body','.cr-sun-face','.cr-moon-face','.cr-flag','.cr-cloud','.cr-doodle','.bl-0','.nav-item.active'])assert.ok(!css.includes(drawn),`${drawn} is orbit's`);
  assert.match(css,/\[data-style="crayon"\]\[data-theme="dark"\]\{[^}]*--accent:var\(--sapphire\)/,'the board keeps the Starfighter accent');
});

test('Aura is orbit\'s glass skin, loaded from the package and set before first paint', ()=>{
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(html,/<link rel="stylesheet" href="\/orbit\/themes\/aura\.css">/);
  assert.equal(STYLE_NAMES.aura,'Aura');assert.match(menuMarkup('normal'),/sm-icon is-aura/);
  assert.match(css,/\[data-orbit="aura"\] :is\(\.panel,\.project-card,\.timeline-item/,'its glass reaches Starfighter\'s own cards');
});

test('Nebula is orbit\'s ice-blue and deep-space skin, with its rail on the top bar icons', ()=>{
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(html,/<link rel="stylesheet" href="\/orbit\/themes\/nebula\.css">/);
  assert.equal(STYLE_NAMES.nebula,'Nebula');assert.match(menuMarkup('nebula'),/aria-checked="true" data-choice="nebula"/);
  assert.match(css,/\[data-orbit="nebula"\] :is\(\.panel,\.project-card,\.timeline-item/);
  assert.match(css,/\[data-orbit="nebula"\] \.top-actions\{/);
  const {root}=boot({'starfighter-style':'nebula'});
  assert.equal(root.dataset.orbit,'nebula');
});

test('a saved Sketchbook selection migrates to Normal',()=>{
  const {root,store}=boot({'starfighter-style':'sketchbook'});
  assert.equal(root.dataset.style,undefined);
  assert.equal(root.dataset.orbit,undefined);
  assert.equal(store.get('starfighter-style'),'normal');
  assert.doesNotMatch(menuMarkup('normal'),/Sketchbook/);
});
