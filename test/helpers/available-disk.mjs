// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Server fixtures exercise worker behavior independently of the host's remaining disk space.
// Disk-admission tests inject their own capacity and do not import this helper.
import fs from 'node:fs/promises';
const statfs=fs.statfs.bind(fs);
fs.statfs=async(...args)=>{const info=await statfs(...args);return {...info,bavail:Math.ceil(500*2**30/Number(info.bsize))};};
