// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type { WhiskersOptions } from "./whiskers/index.js";
import type { CrayonOptions } from "./crayon.js";
import type { Motion, MotionOptions } from "./motion.js";

export type Theme = "aura" | "crayon" | "whiskers" | "sketchbook";

export declare const THEMES: Theme[];
export declare const THEME_NAMES: Record<Theme, string>;
export declare const CHANGE_EVENT: "orbit-change";
export { mountCrayonDoodles } from "./crayon-doodles.js";
export { startCrayon } from "./crayon.js";
export { startMotion } from "./motion.js";

export interface OrbitOptions {
  themes?: string[];
  storageKey?: string | null;
  attribute?: string;
  root?: Element;
  effects?: boolean;
  crayon?: CrayonOptions;
  whiskers?: WhiskersOptions;
  motion?: MotionOptions | false;
}

export interface Orbit {
  get(): string | null;
  set(theme: string | null): string | null;
  subscribe(fn: (theme: string | null) => void): () => void;
  readonly motion: Motion | null;
  destroy(): void;
}

export declare function createOrbit(options?: OrbitOptions): Orbit;
export declare function setTheme(theme: string | null): string | null;
export declare function getTheme(): string | null;
/** Moves choices saved under the old name, playskin and playskin.*, to orbit and orbit.*. */
export declare function moveSaved(store?: Storage): void;
export declare function bootScript(options?: { storageKey?: string; attribute?: string; themes?: string[] }): string;
