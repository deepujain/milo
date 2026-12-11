// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/** Every builder takes plain data and returns the chart's markup as a string; see src/charts.js for each one's fields. */
type Row = { label: string; value: number };
type Format = (value: number) => string;
type Builder<T> = (options: T) => string;
type Sized = { width?: number; height?: number; format?: Format };

export declare function compact(value: number): string;
export declare function pct(value: number): string;
export declare function esc(text: unknown): string;

export declare const headline: Builder<{ value: string; delta?: number; caption?: string; invert?: boolean }>;
export declare const statLine: Builder<{ items: Array<[string, string]> }>;
export declare const kpi: Builder<{ label: string; value: string; delta: number; values: number[]; invert?: boolean }>;
export declare const columns: Builder<Sized & { rows: Row[]; average?: boolean }>;
export declare const stackedColumns: Builder<Sized & { rows: Array<{ label: string; values: number[] }>; keys: string[] }>;
export declare const rankedBars: Builder<{ rows: Row[]; format?: Format; color?: number }>;
export declare const lineChart: Builder<Sized & { labels: string[]; series: Array<{ name: string; values: number[]; dashed?: boolean }>; target?: number; area?: boolean }>;
export declare const areaChart: Builder<Sized & { labels: string[]; now: number[]; before: number[] }>;
export declare const pie: Builder<{ rows: Row[]; format?: Format }>;
export declare const donut: Builder<{ rows: Row[]; format?: Format; center?: string }>;
export declare const hatchedDonut: Builder<{ rows: Row[]; format?: Format; solid?: number; center?: string }>;
export declare const radialRanks: Builder<{ rows: Row[]; format?: Format }>;
export declare const splitGauge: Builder<{ rows: Row[]; format?: Format; center?: string }>;
export declare const blockGauge: Builder<{ value: number; label: string; caption?: string; blocks?: number; color?: number }>;
export declare const gauge: Builder<{ value: number; label: string; caption?: string }>;
export declare const radialSegments: Builder<{ rows: Row[]; format?: Format; center?: string }>;
export declare const comboBarLine: Builder<Sized & { rows: Array<Row & { rate: number }>; rate?: Format }>;
export declare const treemap: Builder<{ rows: Row[]; format?: Format; height?: number }>;
export declare const breakdownStrip: Builder<{ rows: Row[]; format?: Format }>;
export declare const tickBreakdown: Builder<{ rows: Row[]; format?: Format; ticks?: number }>;
export declare const segmentedProgress: Builder<{ value: number; segments?: number; label?: string }>;
export declare const waterfall: Builder<Sized & { steps: Array<Row & { total?: boolean }> }>;
export declare const stockBridge: Builder<{ open: number; moves: Row[]; format?: Format; unit?: string }>;
export declare const marginStrips: Builder<Sized & { series: Array<{ name: string; values: number[] }> }>;
export declare const coverageRings: Builder<{ rows: Row[]; unit?: string }>;
export declare const podium: Builder<{ rows: Row[]; format?: Format }>;
export declare const lollipops: Builder<{ rows: Row[]; format?: Format; height?: number; offset?: number }>;
export declare const dotRows: Builder<{ rows: Array<{ label: string; total: number; flagged: number }>; flaggedLabel?: string }>;
export declare const butterfly: Builder<{ rows: Array<{ label: string; left: number; right: number }>; left: string; right: string; format?: Format }>;
export declare const heatGrid: Builder<{ rows: Array<{ label: string; values: number[] }>; columns: string[]; format?: Format; color?: number }>;
export declare const avatarColumns: Builder<{ rows: Array<{ label: string; values: number[] }>; keys: string[]; format?: Format; height?: number }>;
export declare const highlightBars: Builder<{ rows: Row[]; format?: Format; tabs?: string[]; height?: number }>;
export declare const dotMatrix: Builder<{ rows: Array<{ label: string; values: number[] }>; keys: string[]; levels?: number; format?: Format }>;
export declare const hexShare: Builder<{ rows: Row[]; cells?: number; format?: Format }>;
export declare const flowRibbon: Builder<Sized & { labels: string[]; series: Array<{ name: string; values: number[] }>; markers?: number[] }>;
export declare const bandColumns: Builder<Sized & { periods: Array<{ label: string; values: number[] }>; keys: string[] }>;
export declare const targetBars: Builder<{ rows: Array<Row & { target: number }>; format?: Format; height?: number }>;
export declare const stageArea: Builder<Sized & { stages: Row[] }>;
export declare const funnel: Builder<{ stages: Row[]; format?: Format }>;
export declare const progressTargets: Builder<{ rows: Row[]; target?: number; format?: Format }>;
export declare const shiftTimeline: Builder<{ rows: Array<{ label: string; spans: Array<[number, number]> }>; from?: number; to?: number }>;
export declare const rankTiles: Builder<{ rows: Row[]; unit?: string; view?: "most" | "fewest"; empty?: string }>;
export declare const calendarHeat: Builder<{ values: number[]; weeks?: number }>;
/** month is 0 for January. A missing day (null) is one still to come. With split, each day is [good, bad]. */
export declare const monthCalendar: Builder<{ year: number; month: number; values: Array<number | [number, number] | null>; format?: Format; split?: boolean; labels?: [string, string] }>;
export declare const shareTable: Builder<{ title?: string; rows: Array<{ label: string; type?: string; qty: number; amount: number }>; qtyLabel?: string; amountLabel?: string; format?: Format; money?: Format; color?: number }>;
/** count sets the dots, value the amount shown under each column. */
export declare const dropColumns: Builder<{ rows: Array<{ label: string; count: number; value: number }>; format?: Format; dots?: number; width?: number; height?: number }>;
export declare const flow: Builder<Sized & { source: string; sinks: Row[] }>;
export declare const CHARTS: Record<string, Builder<any>>;
