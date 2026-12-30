/**
 * Optional style carried on a drawing and in a share link.
 *
 * A drawing tuple is `[name, points, text?, style?]`. Two- and three-element tuples stay valid.
 * When there is a style and no text, the style object is the third element. `align` and `side`
 * are the same choice; `align` wins when both are set.
 */
export const CHART_FONT = "Inter, 'Noto Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

export const LINE_DASHES = ['solid', 'dashed', 'dotted'] as const;
export type LineDash = (typeof LINE_DASHES)[number];

export const LABEL_ALIGNS = ['left', 'right', 'auto'] as const;
export type LabelAlign = (typeof LABEL_ALIGNS)[number];

export const POSITION_OVERLAYS = ['longPosition', 'shortPosition'] as const;
export type PositionOverlay = (typeof POSITION_OVERLAYS)[number];

export const MAX_TP_STEPS = 8;
const MAX_LABEL = 40;

const MAX_COLOR = 80;
const MAX_OFFSET = 500;

export interface DrawingStyle {
  /** Stroke, line and label colour. */
  c?: string;
  /** Fill colour. */
  fc?: string;
  ls?: LineDash;
  side?: LabelAlign;
  align?: LabelAlign;
  ox?: number;
  oy?: number;
  tps?: TakeProfitStep[];
  targetLabel?: string;
}

export interface TakeProfitStep {
  price: number;
  label?: string;
}

export interface DrawingExtend {
  text?: string;
  style?: DrawingStyle;
}

const STYLE_KEYS = ['c', 'fc', 'ls', 'side', 'align', 'ox', 'oy', 'tps', 'targetLabel'] as const;

const COLOR = /^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*(?:\d{1,3}\s*,\s*){2}\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|hsla?\(\s*\d{1,3}(?:\.\d+)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|[a-zA-Z]{1,24})$/;

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const has = (raw: Record<string, unknown>, key: string) => Object.prototype.hasOwnProperty.call(raw, key);

/** True when `raw` is an object that uses at least one style key, so it is not note text. */
export function looksLikeStyle(raw: unknown): boolean {
  return isPlain(raw) && STYLE_KEYS.some((key) => has(raw, key));
}

function colorOf(value: unknown, what: string): string {
  if (typeof value !== 'string' || value.length > MAX_COLOR || !COLOR.test(value)) {
    throw new Error(`${what} must be a hex, rgb, hsl or named colour`);
  }
  return value;
}

function choice<T extends string>(value: unknown, options: readonly T[], what: string): T {
  if (typeof value === 'string' && (options as readonly string[]).includes(value)) return value as T;
  throw new Error(`${what} must be one of ${options.join(', ')}`);
}

/**
 * Older links used `above` and `below` for a rectangle label. Those are not horizontal
 * sides, so they become `auto`. Any other unrecognised value also becomes `auto`, so one
 * stale field does not reject the whole link or layout.
 */
function labelSideOf(value: unknown): LabelAlign {
  if (value === 'left' || value === 'right' || value === 'auto') return value;
  return 'auto';
}

function labelOf(value: unknown, what: string): string {
  if (typeof value !== 'string' || value.length > MAX_LABEL) throw new Error(`${what} must be text of at most ${MAX_LABEL} characters`);
  return value;
}

function offsetOf(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < -MAX_OFFSET || value > MAX_OFFSET) {
    throw new Error(`${what} must be a number from -${MAX_OFFSET} to ${MAX_OFFSET}`);
  }
  return value;
}

/**
 * Reads a style object. Throws when a present field is the wrong type. Returns undefined when
 * the object sets nothing. Unknown keys are ignored.
 */
export function parseDrawingStyle(raw: unknown): DrawingStyle | undefined {
  if (!isPlain(raw)) throw new Error('a drawing style must be an object');
  const style: DrawingStyle = {};
  if (has(raw, 'c')) style.c = colorOf(raw.c, 'a drawing colour');
  if (has(raw, 'fc')) style.fc = colorOf(raw.fc, 'a drawing fill');
  if (has(raw, 'ls')) style.ls = choice(raw.ls, LINE_DASHES, 'a line style');
  if (has(raw, 'side')) style.side = labelSideOf(raw.side);
  if (has(raw, 'align')) style.align = labelSideOf(raw.align);
  if (has(raw, 'ox')) style.ox = offsetOf(raw.ox, 'a label offset');
  if (has(raw, 'oy')) style.oy = offsetOf(raw.oy, 'a label offset');
  if (has(raw, 'targetLabel')) style.targetLabel = labelOf(raw.targetLabel, 'a target label');
  if (has(raw, 'tps')) {
    if (!Array.isArray(raw.tps)) throw new Error('take-profit steps must be a list');
    if (raw.tps.length > MAX_TP_STEPS) throw new Error(`a drawing has more than ${MAX_TP_STEPS} take-profit steps`);
    style.tps = raw.tps.map((step, i) => {
      if (!isPlain(step)) throw new Error(`take-profit step ${i + 1} must be an object`);
      if (typeof step.price !== 'number' || !Number.isFinite(step.price) || Math.abs(step.price) > 1e15) throw new Error(`take-profit step ${i + 1} needs a price`);
      const next: TakeProfitStep = { price: step.price };
      if (has(step, 'label') && step.label !== undefined) {
        const label = labelOf(step.label, `take-profit step ${i + 1} label`);
        if (label.trim()) next.label = label;
      }
      return next;
    });
  }
  return Object.keys(style).length > 0 ? style : undefined;
}

/** Drops a style that cannot be read, for drawings saved in the browser. */
export function sanitizeStyle(raw: unknown): DrawingStyle | undefined {
  if (raw === undefined || raw === null) return undefined;
  try {
    const style = parseDrawingStyle(raw);
    return style ? cloneStyle(style) : undefined;
  } catch {
    return undefined;
  }
}

export function cloneStyle(style: DrawingStyle): DrawingStyle {
  return { ...style, ...(style.tps ? { tps: style.tps.map((step) => ({ ...step })) } : {}) };
}

/** The compact object stored in a share link, or undefined when there is nothing to store. */
export function styleWire(style: DrawingStyle | undefined): Record<string, unknown> | undefined {
  const clean = style ? sanitizeStyle(style) : undefined;
  if (!clean) return undefined;
  const wire: Record<string, unknown> = {};
  if (clean.c) wire.c = clean.c;
  if (clean.fc) wire.fc = clean.fc;
  if (clean.ls) wire.ls = clean.ls;
  if (clean.side) wire.side = clean.side;
  if (clean.align) wire.align = clean.align;
  if (clean.ox !== undefined) wire.ox = clean.ox;
  if (clean.oy !== undefined) wire.oy = clean.oy;
  if (clean.targetLabel) wire.targetLabel = clean.targetLabel;
  if (clean.tps?.length) wire.tps = clean.tps.map((step) => (step.label ? { price: step.price, label: step.label } : { price: step.price }));
  return Object.keys(wire).length > 0 ? wire : undefined;
}

export function readExtend(raw: unknown): DrawingExtend {
  if (!isPlain(raw)) return {};
  const text = typeof raw.text === 'string' && raw.text ? raw.text : undefined;
  const style = sanitizeStyle(raw.style);
  return { ...(text ? { text } : {}), ...(style ? { style } : {}) };
}

export function drawingExtend(text?: string, style?: DrawingStyle): DrawingExtend | undefined {
  const note = text?.length ? text : undefined;
  const clean = style ? sanitizeStyle(style) : undefined;
  if (!note && !clean) return undefined;
  return { ...(note ? { text: note } : {}), ...(clean ? { style: clean } : {}) };
}

export function labelAlignOf(style?: DrawingStyle): LabelAlign {
  return style?.align ?? style?.side ?? 'auto';
}

export function isPositionOverlay(name: string): name is PositionOverlay {
  return (POSITION_OVERLAYS as readonly string[]).includes(name);
}

/** Prices a drawing can reach, including intermediate targets, for fitting the price scale. */
export function drawingPriceLevels(drawings: readonly { points: readonly { value: number }[]; style?: DrawingStyle }[]): number[] {
  const levels: number[] = [];
  for (const drawing of drawings) {
    for (const point of drawing.points) if (Number.isFinite(point.value)) levels.push(point.value);
    for (const step of drawing.style?.tps ?? []) if (Number.isFinite(step.price)) levels.push(step.price);
  }
  return levels;
}

export interface FitRange {
  from: number;
  to: number;
  range: number;
  realFrom: number;
  realTo: number;
  realRange: number;
  displayFrom: number;
  displayTo: number;
  displayRange: number;
}

/** Fraction of the fitted span kept clear above the highest level and below the lowest. */
export const RANGE_PAD = 0.04;

/**
 * Expands a price range so every level sits inside it with about 4% of the span as padding.
 * A range that already covers the levels is returned unchanged.
 */
export function fitPriceRange<T extends FitRange>(range: T, levels: readonly number[], pad = RANGE_PAD): T {
  const vals = levels.filter((n) => Number.isFinite(n));
  if (vals.length === 0 || pad < 0 || pad >= 0.5) return range;
  const visFrom = Math.min(range.from, range.to, range.displayFrom, range.displayTo);
  const visTo = Math.max(range.from, range.to, range.displayFrom, range.displayTo);
  const low = Math.min(visFrom, ...vals);
  const high = Math.max(visTo, ...vals);
  if (low === visFrom && high === visTo) return range;
  const span = high - low || Math.abs(high) || 1;
  const extra = (span * pad) / (1 - 2 * pad);
  const from = low - extra;
  const to = high + extra;
  const full = to - from;
  return {
    ...range,
    from,
    to,
    range: full,
    realFrom: from,
    realTo: to,
    realRange: full,
    displayFrom: from,
    displayTo: to,
    displayRange: full,
  };
}

export const EMBED_RIGHT_MARGIN = 210;
export const POSITION_RIGHT_MARGIN = 255;
const LABELLED_LINE = new Set(['horizontalStraightLine', 'horizontalRayLine']);

/** Empty space on the right of the plot so labels and the position summary are not cut off. */
export function rightMargin(drawings: readonly { name: string; text?: string; style?: DrawingStyle }[], mode: 'embed' | 'app'): number {
  const position = drawings.some((d) => isPositionOverlay(d.name));
  if (mode === 'embed') return position ? POSITION_RIGHT_MARGIN : EMBED_RIGHT_MARGIN;
  if (position) return POSITION_RIGHT_MARGIN;
  if (drawings.some((d) => LABELLED_LINE.has(d.name) && (d.text || d.style))) return EMBED_RIGHT_MARGIN;
  return 60;
}

/** Shrinks a margin on a narrow pane so the candles keep more than half the width. */
export function cappedMargin(want: number, paneWidth: number): number {
  if (!Number.isFinite(paneWidth) || paneWidth <= 0) return want;
  const cap = paneWidth < 480 ? 0.28 : 0.46;
  return Math.min(want, Math.max(48, Math.floor(paneWidth * cap)));
}

export interface LineLabel {
  id: string;
  /** Pixel y of the line the label belongs to. */
  y: number;
}

/**
 * Tops of right-edge labels. Each label sits just above its line, then moves down until it
 * no longer covers another label or its own line.
 */
export function placeLineLabels(items: readonly LineLabel[], labelHeight = 16, gap = 3): Map<string, number> {
  const ranked = items
    .filter((item) => Number.isFinite(item.y))
    .map((item) => ({ id: item.id, line: item.y, top: item.y - gap - labelHeight }))
    .sort((a, b) => a.top - b.top || a.line - b.line);
  const placed = new Map<string, number>();
  let lastBottom = -Infinity;
  for (const item of ranked) {
    let top = item.top;
    if (top < lastBottom + gap) top = lastBottom + gap;
    const coversLine = top < item.line && top + labelHeight > item.line;
    if (coversLine && top !== item.top) top = Math.max(item.line + gap, lastBottom + gap);
    placed.set(item.id, top);
    lastBottom = top + labelHeight;
  }
  return placed;
}

/** Groups thousands and drops a fractional part that is all zeros, keeping 58.60 when it is not whole. */
export function formatPrice(value: number, precision: number, separator = ','): string {
  if (!Number.isFinite(value)) return '';
  const digits = Math.min(10, Math.max(0, Math.round(precision)));
  const rounded = Number(value.toFixed(digits));
  const whole = Math.abs(rounded - Math.trunc(rounded)) < 1e-9;
  const text = whole ? Math.trunc(rounded).toString() : rounded.toFixed(digits);
  const negative = text.startsWith('-');
  const [int, dec] = (negative ? text.slice(1) : text).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, separator || ',');
  return `${negative ? '-' : ''}${dec ? `${grouped}.${dec}` : grouped}`;
}

export interface LineFigureStyle {
  style: 'solid' | 'dashed';
  dashedValue?: number[];
}

export function lineFigureStyle(ls: LineDash | undefined): LineFigureStyle {
  if (ls === 'dotted') return { style: 'dashed', dashedValue: [1, 3] };
  if (ls === 'dashed') return { style: 'dashed', dashedValue: [6, 4] };
  return { style: 'solid' };
}

/** Font family for every canvas text style the chart engine would otherwise draw as Helvetica Neue. */
export function chartFontPatch(): {
  candle: { priceMark: { high: { textFamily: string }; low: { textFamily: string }; last: { text: { family: string } } }; tooltip: { title: { family: string }; legend: { family: string } } };
  indicator: { tooltip: { title: { family: string }; legend: { family: string } }; lastValueMark: { text: { family: string } }; texts: Array<{ family: string }> };
  xAxis: { tickText: { family: string } };
  yAxis: { tickText: { family: string } };
  crosshair: { horizontal: { text: { family: string } }; vertical: { text: { family: string } } };
  overlay: { text: { family: string } };
} {
  const family = CHART_FONT;
  const text = { family };
  return {
    candle: {
      priceMark: { high: { textFamily: family }, low: { textFamily: family }, last: { text } },
      tooltip: { title: text, legend: text },
    },
    indicator: {
      tooltip: { title: text, legend: text },
      lastValueMark: { text },
      texts: [text],
    },
    xAxis: { tickText: text },
    yAxis: { tickText: text },
    crosshair: { horizontal: { text }, vertical: { text } },
    overlay: { text },
  };
}

export type ChartTheme = 'dark' | 'light';

/** Current page theme. Tests and headless callers get dark, matching the app default. */
export function chartTheme(): ChartTheme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

/** Relative luminance of a #rgb or #rrggbb colour, or null when the value is not hex. */
export function hexLuminance(color: string): number | null {
  const hex = color.trim();
  const short = /^#([0-9a-fA-F]{3})$/.exec(hex);
  const long = /^#([0-9a-fA-F]{6})$/.exec(hex);
  const raw = short ? short[1].split('').map((c) => c + c).join('') : long?.[1];
  if (!raw) return null;
  const channel = (i: number) => {
    const n = parseInt(raw.slice(i, i + 2), 16) / 255;
    return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

export interface CandleSpan {
  timestamp: number;
  high: number;
  low: number;
}

/**
 * Which side of a position box a label should use. `auto` picks the side whose outer third
 * has fewer candles covering that price, so the label stays off the candles. A tie stays left.
 */
export function labelSide(candles: readonly CandleSpan[], start: number, end: number, price: number, align: LabelAlign = 'auto', band = 0): 'left' | 'right' {
  if (align === 'left' || align === 'right') return align;
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);
  const width = hi - lo;
  if (!Number.isFinite(price) || width <= 0) return 'left';
  const leftEnd = lo + width * 0.35;
  const rightStart = hi - width * 0.35;
  const reach = band > 0 ? band : Math.abs(price) * 0.0015;
  let left = 0;
  let right = 0;
  for (const candle of candles) {
    if (candle.timestamp < lo || candle.timestamp > hi) continue;
    if (candle.high < price - reach || candle.low > price + reach) continue;
    if (candle.timestamp <= leftEnd) left += 1;
    if (candle.timestamp >= rightStart) right += 1;
  }
  if (left === right) return 'left';
  return left < right ? 'left' : 'right';
}

/** Steps strictly between entry and the final target, nearest first, at most eight. */
export function takeProfitSteps(entry: number, target: number, steps: readonly TakeProfitStep[] | undefined): Array<{ price: number; label: string }> {
  if (!steps?.length || !Number.isFinite(entry) || !Number.isFinite(target) || entry === target) return [];
  const lo = Math.min(entry, target);
  const hi = Math.max(entry, target);
  return steps
    .filter((step) => Number.isFinite(step.price) && step.price > lo && step.price < hi)
    .sort((a, b) => Math.abs(a.price - entry) - Math.abs(b.price - entry) || a.price - b.price)
    .slice(0, MAX_TP_STEPS)
    .map((step, i) => ({ price: step.price, label: step.label?.trim() || `TP${i + 1}` }));
}

export function targetName(stepCount: number, custom?: string): string {
  const trimmed = custom?.trim();
  if (trimmed) return trimmed;
  return stepCount > 0 ? `TP${stepCount + 1}` : 'Target';
}

export interface PositionInput {
  side: 'long' | 'short';
  entry: number;
  target: number;
  stop: number;
  steps?: readonly TakeProfitStep[];
  targetLabel?: string;
}

export interface PositionStepView {
  price: number;
  label: string;
  pct: number;
  r: number;
}

export interface PositionView {
  risk: number;
  rr: number;
  targetPct: number;
  stopPct: number;
  targetName: string;
  steps: PositionStepView[];
}

/** Reward and risk for a long or short box. Stop risk is one R; the final target sets the R:R. */
export function positionView(input: PositionInput): PositionView {
  const steps = takeProfitSteps(input.entry, input.target, input.steps);
  const risk = Math.abs(input.entry - input.stop);
  const favorable = (price: number) => (input.side === 'long' ? price - input.entry : input.entry - price);
  const pct = (price: number) => (input.entry !== 0 && Number.isFinite(price) ? (favorable(price) / input.entry) * 100 : 0);
  const rOf = (price: number) => (risk === 0 || !Number.isFinite(price) ? 0 : favorable(price) / risk);
  return {
    risk,
    rr: rOf(input.target),
    targetPct: pct(input.target),
    stopPct: pct(input.stop),
    targetName: targetName(steps.length, input.targetLabel),
    steps: steps.map((step) => ({ price: step.price, label: step.label, pct: pct(step.price), r: rOf(step.price) })),
  };
}

function signed(value: number, digits: number, suffix: string): string {
  const body = value.toFixed(digits);
  return `${value > 0 ? '+' : ''}${body}${suffix}`;
}

/** `TP1: 46,400 (+0.85% · +2.29R)`. The stop is always written as -1.00R. */
export function levelLabel(name: string, price: string, pct: number, r: number, stop = false): string {
  const move = `${signed(pct, 2, '%')} · ${stop ? '-1.00R' : signed(r, 2, 'R')}`;
  return `${name}: ${price} (${move})`;
}

export const POSITION_SPAN_BARS = 24;
export const POSITION_RISK_FRACTION = 0.01;
export const POSITION_REWARD_R = 2;

export interface AnchorPoint {
  timestamp?: number;
  dataIndex?: number;
  value?: number;
}

export function barMsOf(extendData: unknown): number {
  if (extendData && typeof extendData === 'object' && 'barMs' in extendData) {
    const ms = (extendData as { barMs?: unknown }).barMs;
    if (typeof ms === 'number' && Number.isFinite(ms) && ms > 0) return ms;
  }
  return 60_000;
}

export function fittedRisk(entry: number, low: number, high: number, side: 'long' | 'short'): number {
  const fallback = Math.abs(entry) * POSITION_RISK_FRACTION;
  if (!Number.isFinite(entry) || entry === 0 || !(high > low)) return fallback;
  const pad = (high - low) * 0.08;
  const above = high - pad - entry;
  const below = entry - (low + pad);
  const stopRoom = side === 'long' ? below : above;
  const targetRoom = side === 'long' ? above : below;
  const risk = Math.min(stopRoom, targetRoom / POSITION_REWARD_R);
  if (!(risk > 0)) return Math.min(fallback, (high - low) * 0.04);
  return risk;
}

export function positionSpan(anchor: AnchorPoint, side: 'long' | 'short', barMs: number, range?: { low?: number; high?: number }): [AnchorPoint, AnchorPoint, AnchorPoint] | null {
  const entry = anchor.value;
  const start = anchor.timestamp;
  if (entry === undefined || start === undefined || !Number.isFinite(entry) || !Number.isFinite(start) || entry === 0) return null;
  const step = Number.isFinite(barMs) && barMs > 0 ? barMs : 60_000;
  const risk = range && Number.isFinite(range.low) && Number.isFinite(range.high) ? fittedRisk(entry, range.low as number, range.high as number, side) : Math.abs(entry) * POSITION_RISK_FRACTION;
  const reward = risk * POSITION_REWARD_R;
  const target = side === 'long' ? entry + reward : entry - reward;
  const stop = side === 'long' ? entry - risk : entry + risk;
  const end = start + step * POSITION_SPAN_BARS;
  const endIndex = anchor.dataIndex !== undefined && Number.isFinite(anchor.dataIndex) ? anchor.dataIndex + POSITION_SPAN_BARS : undefined;
  const right: AnchorPoint = { timestamp: end, ...(endIndex !== undefined ? { dataIndex: endIndex } : {}) };
  return [
    { timestamp: start, ...(anchor.dataIndex !== undefined && Number.isFinite(anchor.dataIndex) ? { dataIndex: anchor.dataIndex } : {}), value: entry },
    { ...right, value: target },
    { ...right, value: stop },
  ];
}

/**
 * After a handle move: keep the stop on the right edge, keep the target on the profit side
 * of entry and the stop on the risk side. Moving the entry does not rewrite the other prices.
 */
export function constrainPosition(points: AnchorPoint[], movedIndex: number, side: 'long' | 'short'): void {
  const entry = points[0];
  const target = points[1];
  const stop = points[2];
  if (!entry || !target || !stop) return;
  if (movedIndex === 1 || movedIndex === 2) {
    stop.timestamp = target.timestamp;
    if (target.dataIndex !== undefined) stop.dataIndex = target.dataIndex;
  }
  const e = entry.value;
  if (e === undefined || !Number.isFinite(e) || e === 0) return;
  const tick = Math.max(Math.abs(e) * 0.001, 1e-8);
  if (movedIndex === 0) {
    // Keep the entry between the stop and the target without moving those handles.
    if (side === 'long') {
      if (target.value !== undefined && e >= target.value) entry.value = target.value - tick;
      if (stop.value !== undefined && (entry.value ?? e) <= stop.value) entry.value = stop.value + tick;
    } else {
      if (target.value !== undefined && e <= target.value) entry.value = target.value + tick;
      if (stop.value !== undefined && (entry.value ?? e) >= stop.value) entry.value = stop.value - tick;
    }
    return;
  }
  if (side === 'long') {
    if (movedIndex === 1 && target.value !== undefined && target.value <= e) target.value = e + tick;
    if (movedIndex === 2 && stop.value !== undefined && stop.value >= e) stop.value = e - tick;
  } else {
    if (movedIndex === 1 && target.value !== undefined && target.value >= e) target.value = e - tick;
    if (movedIndex === 2 && stop.value !== undefined && stop.value <= e) stop.value = e + tick;
  }
}

/** `BTC LONG · 46,010 · R:R 4.76`. */
export function summaryText(caption: string, side: 'long' | 'short', entry: string, rr: number): string {
  const name = caption.trim() || (side === 'long' ? 'LONG' : 'SHORT');
  const ratio = Number.isFinite(rr) ? rr.toFixed(2) : '0.00';
  return `${name} · ${entry} · R:R ${ratio}`;
}

/** WCAG contrast ratio between two hex colours. */
export function contrastRatio(a: string, b: string): number | null {
  const la = hexLuminance(a);
  const lb = hexLuminance(b);
  if (la === null || lb === null) return null;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Luminance of a hex, rgb() or rgba() colour. Transparent colours return null. */
export function cssLuminance(color: string): number | null {
  const hex = hexLuminance(color);
  if (hex !== null) return hex;
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9.]+))?\s*\)$/.exec(color.trim());
  if (!rgb) return null;
  if (rgb[4] !== undefined && Number(rgb[4]) === 0) return null;
  const channel = (n: number) => {
    const v = n / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(Number(rgb[1])) + 0.7152 * channel(Number(rgb[2])) + 0.0722 * channel(Number(rgb[3]));
}

/** Dark or light from a background colour. Unknown colours fall back to the page theme. */
export function toneFromBackground(color: string | null | undefined): ChartTheme {
  const lum = color ? cssLuminance(color) : null;
  if (lum === null) return chartTheme();
  return lum < 0.45 ? 'dark' : 'light';
}

type CanvasHost = {
  getDom?: (paneId?: string, position?: 'root' | 'main' | 'yAxis') => HTMLElement | null;
};

/**
 * Tone of the chart canvas itself. The app theme is only a fallback: a light page can
 * still show a dark chart, and fills have to follow the canvas they sit on.
 */
export function chartCanvasTone(chart?: CanvasHost | null): ChartTheme {
  if (typeof getComputedStyle !== 'function') return chartTheme();
  try {
    const start = chart?.getDom?.('candle_pane', 'main')
      ?? chart?.getDom?.()
      ?? (typeof document !== 'undefined' ? document.querySelector('.chart-wrap, .chart') : null);
    let node: HTMLElement | null = start;
    while (node) {
      const bg = getComputedStyle(node).backgroundColor;
      const lum = cssLuminance(bg);
      if (lum !== null) return lum < 0.45 ? 'dark' : 'light';
      node = node.parentElement;
    }
    if (typeof document !== 'undefined') {
      const token = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
      if (token) return toneFromBackground(token);
    }
  } catch {
    // Headless tests have no canvas; the page theme is the fallback.
  }
  return chartTheme();
}

/**
 * Legend rows under the candle pane title: time, OHLC, volume, then one row per plotted
 * series. An EMA with three lengths draws three value rows, and a narrow chart wraps them.
 */
export function legendRowCount(indicators: Array<{ name?: string; calcParams?: unknown[] }>): number {
  let rows = 4;
  for (const indicator of indicators) {
    if (!indicator.name || indicator.name === 'KANDLE_ZONE_FILLS') continue;
    const params = indicator.calcParams?.length ?? 0;
    rows += Math.max(1, params);
  }
  return rows;
}

/**
 * Height of the candle-pane legend, including the OHLC rows and every indicator value row.
 * Narrow charts use smaller type, but the block is still taller than a fixed offset.
 */
export function legendClearance(indicatorRows: number, narrow: boolean): number {
  const row = narrow ? 18 : 20;
  const rows = Math.max(4, Math.round(indicatorRows));
  return 12 + rows * row;
}

export interface ZoneLabelFit {
  text: string;
  x: number;
  y: number;
  size: number;
}

/**
 * Place a zone label in the visible part of the rectangle. A zone that starts off the
 * left edge used to draw its label off-screen. Shrink or truncate the text so it stays
 * inside the pane, and move it below the legend when the zone sits under those rows.
 */
export function fitZoneLabel(
  text: string,
  zone: { x: number; y: number; width: number; height: number },
  pane: { width: number; height: number },
  legendBottom: number,
  measure: (text: string, size: number) => number,
  offset: { ox?: number; oy?: number } = {},
): ZoneLabelFit {
  const padX = 6;
  const padY = 3;
  const visibleLeft = Math.max(2, zone.x);
  const visibleRight = Math.min(Math.max(visibleLeft + 16, pane.width - 2), zone.x + zone.width);
  const visibleTop = Math.max(2, zone.y);
  const visibleBottom = Math.min(pane.height - 2, zone.y + zone.height);
  const zoneText = Math.max(12, visibleRight - visibleLeft - padX * 2 - 4);
  const paneText = Math.max(12, pane.width - 8 - padX * 2);

  let size = 12;
  let shown = text;
  const fits = (value: string, font: number, limit: number) => measure(value, font) <= limit;
  // Prefer the zone, but a short visible slice should not erase a label that still fits on the pane.
  if (!fits(shown, size, zoneText)) size = 10;
  const limit = fits(shown, size, zoneText) ? zoneText : paneText;
  if (!fits(shown, size, limit)) {
    while (shown.length > 1 && !fits(`${shown}…`, size, limit)) shown = shown.slice(0, -1);
    shown = `${shown.replace(/\s+$/, '')}…`;
  }

  const labelW = measure(shown, size) + padX * 2;
  const labelH = size + padY * 2;
  let x = visibleLeft + 4 + (offset.ox ?? 0);
  if (x + labelW > pane.width - 2) x = Math.max(2, pane.width - 2 - labelW);
  if (x < 2) x = 2;

  let y = (visibleTop + Math.max(visibleTop, visibleBottom)) / 2 + (offset.oy ?? 0);
  const clearY = Math.max(visibleTop, legendBottom) + labelH / 2 + 2;
  if (y < clearY) y = clearY;
  if (visibleBottom - visibleTop >= labelH && y + labelH / 2 > visibleBottom && visibleBottom > legendBottom) {
    y = visibleBottom - labelH / 2;
  }
  const minY = labelH / 2 + 2;
  const maxY = Math.max(minY, pane.height - labelH / 2 - 2);
  y = Math.min(maxY, Math.max(minY, y));
  return { text: shown, x, y, size };
}
