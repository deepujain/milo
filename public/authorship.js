// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Standing review authority does not lift a project's ban on automated replies.
export const AUTHORSHIP_LABELS=new Set(['ai-own-description','ai-own-commit','ai-human-review']);
export const authorshipAuthority=()=>true;
export const authorshipHolds=labels=>(labels||[]).filter(l=>!AUTHORSHIP_LABELS.has(l.id));
export const authorshipHeld=(labels,settings,id)=>authorshipHolds(labels,settings).some(l=>l.id===id);
