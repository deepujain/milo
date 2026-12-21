// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {homedir} from 'node:os';
import {join} from 'node:path';
import {existsSync} from 'node:fs';

/* The person running Milo. Library files never name them: they write {{you.name}}, {{you.email}}, {{you.github}},
   {{you.checkouts}} and {{you.home}}, and every agent run starts with what those stand for. */
export const PROFILE_KEYS=['name','email','github','checkouts','home'];
const TOKEN=/\{\{you\.(name|email|github|checkouts|home)\}\}/g;
export const defaultCheckoutRoots=(home=homedir())=>['code','src','projects','workspace','Developer','git'].map(d=>join(home,d));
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
  .map(([k,label])=>`{{you.${k}}} = ${profile?.[k]||(['name','email'].includes(k)?'(not set here: check Git in the working checkout first)':'(not set: ask before relying on it)')}  (${label})`);
 return `MILO USER: Milo library files refer to the person running Milo with placeholders. Read each one as its value below, and use these values for commit authors, sign-offs, fork remotes, author filters and paths. Never write a placeholder into a commit, PR or comment. If the author is missing here, read git config --get user.name and git config --get user.email in the target checkout before asking. Ask only if the identity is incomplete or conflicts with the confirmed author. Never infer it from commit history.\n${rows.join('\n')}\n\n`;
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
 if(out.checkouts&&!out.checkouts.startsWith('/'))throw new Error(`Enter the checkout folder as a full path, like ${join(homedir(),'code')}.`);
 if(data.searchRoots!==undefined){
  const list=(Array.isArray(data.searchRoots)?data.searchRoots:String(data.searchRoots).split('\n')).map(clean).filter(Boolean).map(r=>r.replace(/\/+$/,''));
  if(list.length>SEARCH_ROOTS_MAX)throw new Error(`List at most ${SEARCH_ROOTS_MAX} folders to look in.`);
  const bad=list.find(r=>!r.startsWith('/')||r.length>200);
  if(bad)throw new Error(`Enter each folder as a full path, like ${join(homedir(),'src')}: ${bad.slice(0,80)}`);
  out.searchRoots=[...new Set(list)];
 }
 return out;
}

/* A branch project reads its PRs through its repository's project, so picking only the branch keeps that project too,
   paused and out of view, so its PRs load while its own agents stay off. */
export function setupPicks(found,ids=[]){
 const all=found.map(p=>p.id),picked=new Set(ids.filter(id=>all.includes(id)));
 const paused=[...new Set(found.filter(p=>picked.has(p.id)&&p.branchOf&&!picked.has(p.branchOf)&&all.includes(p.branchOf)).map(p=>p.branchOf))];
 for(const id of paused)picked.add(id);
 return {skip:all.filter(id=>!picked.has(id)),paused,known:all};
}

/* A project that reaches the library after setup, such as one another machine added and a pull brought in, stays off here.
   Only a project added on this machine, or picked again in setup, joins. A profile from before this has no known list yet,
   so everything it shows today counts as known and nothing it already shows disappears. */
export function libraryArrivals(found,profile={},keep=()=>false){
 const all=found.map(p=>p.id);
 if(!Array.isArray(profile.known))return {skip:profile.skip||[],known:all};
 const known=new Set(profile.known),skip=new Set(profile.skip||[]);
 for(const p of found)if(!known.has(p.id)&&!skip.has(p.id)&&!keep(p))skip.add(p.id);
 return {skip:[...skip],known:[...new Set([...profile.known,...all])]};
}

// A project setup onboards that this machine has never read is read once now, so its card starts from GitHub's data.
export const unreadProjects=projects=>projects.filter(p=>p.provider==='github'&&!p.branchOf&&!p.observedAt);
