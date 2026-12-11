// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readdir,readFile,realpath} from 'node:fs/promises';
import {join,relative,sep,dirname} from 'node:path';
export async function skillCatalog(root,projects=[]){
 const base=await realpath(root),docs=[];
 async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){
  if(entry.isSymbolicLink())continue;
  const path=join(dir,entry.name);
  if(entry.isDirectory())await walk(path);
  else if(entry.isFile()&&entry.name.endsWith('.md')){const text=await readFile(path,'utf8');const id=relative(base,path).split(sep).join('/');const title=/^#\s+(.+)$/m.exec(text)?.[1]||entry.name;docs.push({id,title,kind:entry.name==='SKILL.md'?'Skill':'Reference',scope:id.startsWith('projects/')?'project':'shared',text});}
 }}await walk(base);
 const folders=new Map();
 for(const d of docs.filter(d=>d.scope==='project'&&d.kind==='Skill')){
  const folder=dirname(d.id);const project=projects.find(p=>p.adapter&&relative(base,p.adapter).split(sep).join('/')===d.id)||projects.find(p=>d.text.toLowerCase().includes('https://github.com/'+p.repo.toLowerCase()))||projects.find(p=>folder.split('/').pop()===p.name.toLowerCase().replaceAll(' ','-'));
  if(project)folders.set(folder,project.id);
 }
 return docs.map(({text,...doc})=>({...doc,projectId:[...folders].sort((a,b)=>b[0].length-a[0].length).find(([folder])=>doc.id.startsWith(folder+'/'))?.[1]||null}));
}
export async function readSkill(root,id,projects=[]){const catalog=await skillCatalog(root,projects);const doc=catalog.find(d=>d.id===id);if(!doc)throw new Error('Skill document not found.');const base=await realpath(root),path=await realpath(join(base,id));if(!path.startsWith(base+sep))throw new Error('Invalid skill path.');return {...doc,content:await readFile(path,'utf8')};}
