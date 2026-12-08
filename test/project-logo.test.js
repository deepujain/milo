import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const artwork=new Function(`${/const projectArtwork=\{[\s\S]*?\n\};/.exec(app)[0]};return projectArtwork;`)();
const logo=new Function('projectArtwork','esc','hue',`${/const ownerAvatar=[^\n]+/.exec(app)[0]}\n${/function projectLogo\(p,size='md'\)\{[\s\S]*?\n\}/.exec(app)[0]};return projectLogo;`)(artwork,s=>String(s),()=>0);

test('every GitHub project shows a logo: its artwork with the owner avatar behind it, or the owner avatar alone',()=>{
 const rea=logo({repo:'morluto/rea',name:'REA'});
 assert.match(rea,/src="https:\/\/github\.com\/morluto\.png\?size=96"/);assert.match(rea,/logo-fallback"[^>]*hidden/);
 assert.match(logo({repo:'storytold/photocraft',name:'PhotoCraft'}),/github\.com\/storytold\.png/);
 assert.match(logo({repo:'openclaw/clawhub',name:'ClawHub'}),/github\.com\/openclaw\.png/);
 const k8s=logo({repo:'kubernetes/kubernetes',name:'Kubernetes'});
 assert.match(k8s,/kubernetes\/master\/logo\/logo\.svg/);assert.match(k8s,/data-fallback="https:\/\/github\.com\/kubernetes\.png/);
 assert.match(logo({repo:'NVIDIA/NemoClaw',name:'NemoClaw v1'}),/avatars\.githubusercontent\.com\/u\/1728152/);
 assert.doesNotMatch(logo({repo:'group/app',name:'App',provider:'gitlab'}),/<img/);
 assert.match(app,/const next=e\.target\.dataset\.fallback;\n if\(next\)\{delete e\.target\.dataset\.fallback;e\.target\.src=next;return;\}/);
});
