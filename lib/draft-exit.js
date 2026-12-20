// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {cleanDiagnostic} from './agent-runtime.js';

// A refusal names this operation and PR, not a rule about repository membership.
export function draftExitFailure(pr,error,now=new Date().toISOString()){
 const detail=cleanDiagnostic(error?.stderr||error?.message||'GitHub did not complete draft promotion.').trim().slice(-1500);
 const denied=/does not have permission to mark the pull request|not permitted.*ready for review|resource not accessible|HTTP 403/i.test(detail);
 return {head:pr.headRefOid,at:now,permissionDenied:denied,detail,
  reason:`${denied?'GitHub refused':'Milo could not complete'} draft promotion for #${pr.number}: ${detail}`};
}

// A retry that only learns the head is still not ready keeps GitHub's earlier refusal on that head, so Shepherd still waits.
export const draftExitNote=(tried,head,detail,now=new Date().toISOString())=>({head,at:now,detail,...(tried?.head===head&&tried.permissionDenied?{permissionDenied:true,reason:tried.reason}:{})});
