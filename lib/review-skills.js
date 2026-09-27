import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
export async function reviewSkills(library,workspace,repo){
 const paths=[join(library,'skills/pr-review/SKILL.md')];
 // Review skills in the actual checked-out PR are project guidance, not executable policy.
 for(const dir of ['.agents/skills','.claude/skills','skills']){try{for(const e of await readdir(join(workspace,dir),{withFileTypes:true})){if(e.isDirectory()&&/review/i.test(e.name)&&!/(find|assign)/i.test(e.name)){const path=join(workspace,dir,e.name,'SKILL.md');try{await readFile(path,'utf8');paths.push(path);}catch{}}}}catch{}}
 if(repo.toLowerCase()==='nvidia/nemoclaw')paths.push(join(library,'projects/nemoclaw/review/nemoclaw-maintainer-security-code-review/SKILL.md'),join(library,'projects/nemoclaw/review/_shared/security-rubric.md'));
 return Promise.all([...new Set(paths)].map(async path=>({path,content:await readFile(path,'utf8')})));
}
