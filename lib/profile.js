import {homedir} from 'node:os';
import {join} from 'node:path';
import {existsSync} from 'node:fs';

/* The person running Warp Speed. Library files never name them: they write {{you.name}}, {{you.email}}, {{you.github}},
   {{you.checkouts}} and {{you.home}}, and every agent run starts with what those stand for. */
export const PROFILE_KEYS=['name','email','github','checkouts','home'];
const TOKEN=/\{\{you\.(name|email|github|checkouts|home)\}\}/g;
export const defaultCheckoutRoots=(home=homedir())=>['code','src','projects','workspace','Developer','git'].map(d=>join(home,d));
// Installs from before these folders were a setup answer searched these; carryOverRoots keeps them for those installs.
const EARLIER_ROOTS=['nvidia/oss','workspace','Documents/ChatGPT','code'];
export const SEARCH_ROOTS_MAX=10;

/* Saved answers win; otherwise the GitHub login and the global git identity, so an install that never ran setup
   behaves exactly as it did before profiles existed. */
export function resolveProfile(saved={},{login='',git={},home=homedir(),exists=existsSync}={}){
 const roots=Array.isArray(saved.searchRoots)?saved.searchRoots:defaultCheckoutRoots(home).filter(r=>exists(r));
 const checkouts=clean(saved.checkouts)||roots.find(r=>exists(r))||join(home,'code');
 return {
  name:clean(saved.name)||clean(git.name),
  email:clean(saved.email)||clean(git.email),
  github:clean(saved.github)||clean(login),
  checkouts,
  searchRoots:[...new Set([checkouts,...roots])],
  home,
  signingKey:clean(git.signingKey),signingFormat:clean(git.signingFormat),
 };
}
const clean=v=>typeof v==='string'?v.trim():'';

export function fillProfile(text,profile){
 return String(text??'').replace(TOKEN,(all,key)=>profile?.[key]||all);
}

export function profileNote(profile){
 const rows=[['name','Git author name'],['email','Git author email'],['github','GitHub login and fork owner'],['checkouts','Folder that holds local checkouts'],['home','Home folder']]
  .map(([k,label])=>`{{you.${k}}} = ${profile?.[k]||'(not set: ask before relying on it)'}  (${label})`);
 return `WARPSPEED USER: Warp Speed library files refer to the person running Warp Speed with placeholders. Read each one as its value below, and use these values for commit authors, sign-offs, fork remotes, author filters and paths. Never write a placeholder into a commit, PR or comment.\n${rows.join('\n')}\n\n`;
}

export function validProfile(data){
 const out={};
 for(const key of ['name','email','checkouts']){
  if(data[key]===undefined)continue;
  const v=clean(data[key]);
  if(v.length>200)throw new Error('Keep each answer under 200 characters.');
  out[key]=v;
 }
 if(out.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email))throw new Error('Enter an email address like you@example.com.');
 if(out.checkouts&&!out.checkouts.startsWith('/'))throw new Error('Enter the checkout folder as a full path, like /Users/you/code.');
 if(data.searchRoots!==undefined){
  const list=(Array.isArray(data.searchRoots)?data.searchRoots:String(data.searchRoots).split('\n')).map(clean).filter(Boolean).map(r=>r.replace(/\/+$/,''));
  if(list.length>SEARCH_ROOTS_MAX)throw new Error(`List at most ${SEARCH_ROOTS_MAX} folders to look in.`);
  const bad=list.find(r=>!r.startsWith('/')||r.length>200);
  if(bad)throw new Error(`Enter each folder as a full path, like /Users/you/src: ${bad.slice(0,80)}`);
  out.searchRoots=[...new Set(list)];
 }
 return out;
}

/* An install that tracks projects but never saved these answers keeps finding its checkouts where it did before. */
export function carryOverRoots(saved,{hasProjects=false,home=homedir(),exists=existsSync}={}){
 if(!hasProjects||Array.isArray(saved?.searchRoots))return null;
 const earlier=EARLIER_ROOTS.map(d=>join(home,d)).filter(r=>exists(r));
 return {...saved,...(!clean(saved?.checkouts)&&earlier[0]?{checkouts:earlier[0]}:{}),searchRoots:earlier.slice(clean(saved?.checkouts)?0:1)};
}
