// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readFile,appendFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';

/* Agents keep temporary files in this folder at the top of a checkout. The shared exclude file ignores it in every
   worktree of the repository, so it never shows as untracked and clean-tree push hooks never see it. */
export const SCRATCH_DIR='.ws-tmp';
const RULE=`/${SCRATCH_DIR}/`;

export async function ignoreScratch(commonDir){
 const file=join(commonDir,'info','exclude'),now=await readFile(file,'utf8').catch(()=>'');
 if(now.split('\n').some(l=>l.trim()===RULE))return false;
 await mkdir(join(commonDir,'info'),{recursive:true});
 await appendFile(file,`${now&&!now.endsWith('\n')?'\n':''}${RULE}\n`);
 return true;
}

export const SCRATCH_PROMPT=`\nSCRATCH FILES: Keep the host-provided package and build caches (including GOCACHE and GOMODCACHE) and TMPDIR. Do not replace them with per-issue caches or remove them during cleanup. Keep temporary files, logs and any additional caches you create under ${SCRATCH_DIR}/ at the top of the checkout you work in. Git ignores that folder there. Create no other untracked files: the repository's push hooks refuse a checkout that has them.`;
