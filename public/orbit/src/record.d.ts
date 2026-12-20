// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: MIT AND Apache-2.0
// Adapted from Orbit (MIT). Milo changes are licensed under Apache-2.0.

export interface RecordStep {
  /** Text of a heading on the page; the part around it is ringed. */
  heading?: string;
  /** A CSS selector to ring instead of a heading. */
  target?: string;
  /** The line to say and caption. */
  say: string;
  /** A control to click before the line, only while it matches. */
  press?: string;
  /** The control that undoes press at the end; defaults to press with aria-pressed="true"; false undoes nothing. */
  restore?: string | false;
  optional?: boolean;
  waitWhile?: string;
}

export interface RecordScript {
  /** Starts the video's file name. */
  title: string;
  steps: RecordStep[];
}

export interface RecordOptions {
  script?: () => RecordScript | null;
  intro?: RecordStep[];
  prepare?: (script: RecordScript, signal: AbortSignal) => Promise<void> | void;
  voice?: ((text: string, mode: "neural" | "system", signal: AbortSignal) => Promise<ArrayBuffer | null>) | null;
  /** Cache only validated, fixed narration. Change this name when the voice changes. */
  voiceCache?: string;
  /** Marked data-orbit-recording while filming. */
  root?: Element;
  /** false draws no button; the app's own button calls start(). */
  button?: boolean;
  /** Whether the button is out; defaults to always while the page has a script. */
  show?: () => boolean;
  headings?: string;
  sectionOf?: (heading: Element) => Element;
  offset?: number;
  label?: string;
  onChange?: (state: RecordState) => void;
  onMessage?: (text: string, tone: "error" | "done") => void;
}

export interface RecordState {
  /** The page has a script, or a recording is under way. */
  available: boolean;
  /** Getting the voice ready or waiting for the tab to be shared. */
  busy: boolean;
  recording: boolean;
}

export interface Record {
  refresh(): void;
  start(): Promise<void>;
  stop(): void;
  readonly running: boolean;
  available(): boolean;
  destroy(): void;
}

export declare const RECORD_TYPES: string[];
export declare function prepareNarration(
  steps: RecordStep[], voice: RecordOptions["voice"],
  decode: (bytes: ArrayBuffer) => Promise<AudioBuffer>, signal: AbortSignal,
  progress?: (line: number, total: number, mode: "neural" | "system") => void
): Promise<AudioBuffer[]>;
export declare function queueNarration(
  steps: RecordStep[], voice: RecordOptions["voice"],
  decode: (bytes: ArrayBuffer) => Promise<AudioBuffer>, signal: AbortSignal,
  progress?: (mode: "neural" | "system") => void, cacheName?: string
): {ready: boolean, done: Promise<void>, clip?: AudioBuffer, error?: Error}[];
export declare function startRecord(options?: RecordOptions): Record;
export declare function readMs(text: string): number;
export declare function pickType(isTypeSupported: (type: string) => boolean, types?: string[]): string;
export declare function restoreOf(step: RecordStep): string | null;
export declare function withIntro(script: RecordScript | null, intro?: RecordStep[]): RecordScript | null;
export declare function scriptWords(script: RecordScript | null): number;
export declare function recordingName(title: string, type: string, at?: Date): string;
