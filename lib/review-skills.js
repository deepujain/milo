// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
// Read from the PR's base commit, not the PR under review, so a PR cannot weaken the security review it is held to.
const TRUSTED={'nvidia/nemoclaw':['.agents/skills/nemoclaw-maintainer-security-code-review/SKILL.md','.agents/skills/_shared/security-rubric.md']};
export async function reviewSkills(library,workspace,repo,{base=null}={}){
 const trusted=base?TRUSTED[repo.toLowerCase()]||[]:[];
 const skills=[{path:join(library,'skills/pr-review/SKILL.md')}];
 const own=new Set();
 for(const rel of trusted){try{skills.push({path:`${repo}@${base.sha.slice(0,7)}:${rel}`,content:await base.read(rel)});own.add(join(workspace,rel));}catch{}}
 // Review skills in the actual checked-out PR are project guidance, not executable policy.
 for(const dir of ['.agents/skills','.claude/skills','skills']){try{for(const e of await readdir(join(workspace,dir),{withFileTypes:true})){if(e.isDirectory()&&/review/i.test(e.name)&&!/(find|assign)/i.test(e.name)){const path=join(workspace,dir,e.name,'SKILL.md');if(own.has(path))continue;try{await readFile(path,'utf8');skills.push({path});}catch{}}}}catch{}}
 const seen=new Set();
 return Promise.all(skills.filter(s=>!seen.has(s.path)&&seen.add(s.path)).map(async s=>({path:s.path,content:s.content??await readFile(s.path,'utf8')})));
}
