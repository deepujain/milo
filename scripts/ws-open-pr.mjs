// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {execFile} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {promisify} from 'node:util';
import {loadChecks} from '../lib/preflight.js';
import {prepareOpeningReport,openWithReport} from '../lib/opening-report.js';

const [adapter,repo,base,head,commit,title,bodyFile,reportFile,draft,...extra]=process.argv.slice(2);
const exec=promisify(execFile);
const gh=args=>exec('gh',args,{timeout:45000,maxBuffer:8*1024*1024}).then(r=>r.stdout);
try{
 if(!reportFile||extra.length||draft&&draft!=='--draft')throw Error('Usage: ws-open-pr.mjs <adapter> <repo> <base> <head> <commit> <title> <body-file> <report-file> [--draft]');
 const policy=loadChecks(adapter)?.openingReport;
 if(!policy)throw Error('The project adapter does not declare an opening report policy.');
 const prepared=await prepareOpeningReport({gh,exec,repo,base,policy,body:await readFile(bodyFile,'utf8'),reportFile});
 try{console.log((await openWithReport({gh,repo,base,head,commit,title,prepared,policy,draft:Boolean(draft)})).url);}
 finally{await prepared.close();}
}catch(error){console.error(String(error.stderr||error.message||error).trim());process.exitCode=1;}
