// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Comments posted on GitHub describe only what is on GitHub: no local paths and no work that exists only on this machine.
const LOCAL_PATH=/(?:^|[\s`'"(])(?:~\/|\/Users\/|\/home\/|\/private\/var\/|\/var\/folders\/|[A-Z]:\\Users\\)\S*/;
const LOCAL_WORK=/\b(?:uncommitted|unpushed|not (?:yet )?pushed|saved locally|local (?:logs?|worktree|checkout|repair|changes?|commits?)|worktrees?)\b/i;

// One format for the saved testing draft, its preview, clipboard and PR comment.
export function testingComment(value){
 return String(value||'').split(/\r?\n/).map(line=>line.replace(/^\s*(?:>\s*)+/,'')).join('\n').trim()
  .replace(/^AI[- ]assisted[ \t]+([a-z])/i,(_,letter)=>letter.toUpperCase())
  .replace(/\s*[\u2014\u2013]\s*/g,', ').replace(/\n{3,}/g,'\n\n').trim().slice(0,6000);
}

// A review of someone else's code may discuss worktrees or uncommitted files, so it checks paths only.
export function localReference(text,{work=true}={}){
 const m=String(text||'').match(LOCAL_PATH);
 if(m)return m[0].trim().replace(/^[`'"(]/,'').replace(/[`'".,;:)]+$/,'');
 const w=work&&String(text||'').match(LOCAL_WORK);
 return w?w[0]:'';
}

// Drops each sentence or list item that names a local path or local-only work, keeping the rest of the comment intact.
export function publicOnly(text){
 return String(text||'').split('\n').map(line=>{
  if(!localReference(line))return line;
  const [,bullet='',rest=line]=line.match(/^(\s*(?:[-*]|\d+\.)\s+)?(.*)$/)||[];
  const kept=rest.split(/(?<=[.!?])\s+(?=[A-Z`*\[(])/).filter(s=>!localReference(s)).join(' ');
  return kept.trim()?bullet+kept:null;
 }).filter(l=>l!==null).join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
