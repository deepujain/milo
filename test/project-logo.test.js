import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const artwork=new Function(`${/const projectArtwork=\{[\s\S]*?\n\};/.exec(app)[0]};return projectArtwork;`)();
const logo=new Function('projectArtwork','esc','hue',`${/const ownerAvatar=[^\n]+/.exec(app)[0]}\n${/function projectLogo\(p,size='md'\)\{[\s\S]*?\n\}/.exec(app)[0]};return projectLogo;`)(artwork,s=>String(s),()=>0);

test('every GitHub project shows a logo: its artwork with the owner avatar behind it, or the owner avatar alone',()=>{
 const rea=logo({repo:'morluto/rea',name:'REA'});
 assert.match(rea,/src="https:\/\/avatars\.githubusercontent\.com\/morluto\?size=96"/);assert.match(rea,/logo-fallback"[^>]*hidden/);
 assert.match(logo({repo:'BerriAI/litellm',name:'LiteLLM'}),/BerriAI\/litellm\/main\/litellm\/proxy\/swagger\/favicon\.png/);
 assert.match(logo({repo:'NVIDIA-NeMo/Speech',name:'NeMo Speech'}),/avatars\.githubusercontent\.com\/u\/1728152/);
 for(const [repo,owner] of [['storytold/photocraft','storytold'],['openclaw/clawhub','openclaw']])
  assert.match(logo({repo,name:repo}),new RegExp(`src="https://avatars\\.githubusercontent\\.com/${owner}\\?size=96"`));
 const k8s=logo({repo:'kubernetes/kubernetes',name:'Kubernetes'});
 assert.match(k8s,/kubernetes\/master\/logo\/logo\.svg/);assert.match(k8s,/data-fallback="https:\/\/avatars\.githubusercontent\.com\/kubernetes\?size=96"/);
 // Every logo host is one the page's img-src allows.
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8'),allowed=/img-src 'self' data: ([^;]+);/.exec(server)[1].split(' ');
 for(const p of [...Object.keys(artwork).map(repo=>({repo,name:repo})),{repo:'BerriAI/litellm',name:'LiteLLM'}])
  for(const u of logo(p).match(/https:\/\/[^"]+/g))assert.ok(allowed.some(h=>u.startsWith(h+'/')),u);
 assert.match(logo({repo:'NVIDIA/NemoClaw',name:'NemoClaw v1'}),/avatars\.githubusercontent\.com\/u\/1728152/);
 assert.doesNotMatch(logo({repo:'group/app',name:'App',provider:'gitlab'}),/<img/);
 assert.match(app,/const next=e\.target\.dataset\.fallback;\n if\(next\)\{delete e\.target\.dataset\.fallback;e\.target\.src=next;return;\}/);
});
