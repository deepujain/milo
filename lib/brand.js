// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readFileSync} from 'node:fs';

/* The product's name lives in brand.json and nowhere else by hand: npm run rebrand writes it into every file.
   Each spelling a name takes in text, code, paths and environment variables comes from its display name and slug. */
export function forms(name,slug){
 const words=String(name).trim().split(/\s+/),cap=w=>w.charAt(0).toUpperCase()+w.slice(1);
 const pascal=words.map(cap).join('');
 return {name,slug,upper:name.toUpperCase(),lower:name.toLowerCase(),pascal,camel:pascal.charAt(0).toLowerCase()+pascal.slice(1),
  sentence:name.charAt(0).toUpperCase()+name.slice(1).toLowerCase(),title:cap(slug),
  env:slug.toUpperCase().replace(/[^A-Z0-9]/g,'_'),kebab:words.join('-').toLowerCase(),snake:words.join('_').toLowerCase()};
}
export function readBrand(file=new URL('../brand.json',import.meta.url)){
 const raw=JSON.parse(readFileSync(file,'utf8'));
 return {...raw,...forms(raw.name,raw.slug),former:(raw.former||[]).map(f=>forms(f.name,f.slug)),keep:raw.keep||[]};
}
export const BRAND=readBrand();

// Whether the name at all[at] touches a letter, digit or underscore, which makes it code; the letter of an escape before it ("\nKokoro") does not.
export const touches=(all,at,len)=>/\w/.test(all[at+len]||'')||/\w/.test(all[at-1]||'')&&!(all[at-2]==='\\'&&/[nrtbfv]/.test(all[at-1]));

/* A regular expression source that matches the current name or any former one, spaced or not,
   so adapter lines and saved text written under an earlier name still parse after a rename. */
export function namePattern(brand=BRAND){
 const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 return `(?:${[brand,...brand.former].map(b=>String(b.name).trim().split(/\s+/).map(esc).join(' ?')).join('|')})`;
}
export const NAME=namePattern();
// The upper-case name that opens a prompt ("MILO GOAL"), so a log kept under an earlier name still reads.
export const UPPER=`(?:${[BRAND,...BRAND.former].map(b=>b.upper.split(/\s+/).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join(' ?')).join('|')})`;

/* Environment variables set under an earlier name still reach the code, which reads only the current prefix. */
export function carryEnv(env=process.env,brand=BRAND){
 for(const f of brand.former){
  if(f.env===brand.env)continue;
  const from=`${f.env}_`,to=`${brand.env}_`;
  for(const [k,v] of Object.entries(env))if(k.startsWith(from)&&env[to+k.slice(from.length)]==null)env[to+k.slice(from.length)]=v;
 }
 return env;
}
carryEnv();

/* The page reads the same name, and moves settings it saved in the browser under an earlier name. */
export function brandScript(brand=BRAND){
 const b={name:brand.name,slug:brand.slug,tagline:brand.tagline,former:brand.former.map(f=>f.slug).filter(s=>s!==brand.slug)};
 return `// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Generated from brand.json by npm run rebrand. Edit brand.json, not this file.
window.BRAND=${JSON.stringify(b)};
try{for(const old of BRAND.former)for(const k of Object.keys(localStorage))if(k.startsWith(old+'-')){const now=BRAND.slug+k.slice(old.length);if(localStorage.getItem(now)==null)localStorage.setItem(now,localStorage.getItem(k));}}catch{}
`;
}
