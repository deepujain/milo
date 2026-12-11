// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {BRAND} from './brand.js';

// Where Warp Speed keeps its runtime state under root.
export const stateDir=root=>join(root,'.warpspeed');

// A drive set up under an earlier name keeps its data folder under that name, as it keeps its marker, so saved paths into it still read.
export const driveDataDir=(root,has=existsSync)=>[BRAND,...[...BRAND.former].reverse()].map(b=>join(root,`.${b.slug}`)).find(has)||stateDir(root);

// Records written while the app was named Pulsar read with the current name.
export const currentName=text=>String(text??'').replace(/\bPulsar\b/g,'Warp Speed');
