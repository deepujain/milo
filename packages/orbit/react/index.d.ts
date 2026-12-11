// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type { OrbitOptions } from "../src/index.js";

export declare function useOrbit(options?: OrbitOptions): [string | null, (theme: string | null) => void];
export declare function OrbitRoot(props: OrbitOptions): null;
