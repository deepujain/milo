// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Generated from brand.json by npm run rebrand. Edit brand.json, not this file.
window.BRAND={"name":"Milo","slug":"milo","tagline":"Software Factory","former":["kokoro","starfighter","warpspeed"]};
try{for(const old of BRAND.former)for(const k of Object.keys(localStorage))if(k.startsWith(old+'-')){const now=BRAND.slug+k.slice(old.length);if(localStorage.getItem(now)==null)localStorage.setItem(now,localStorage.getItem(k));}}catch{}
