/**
 * Zone fills drawn on the price pane behind the candles. The overlay canvas sits on top of
 * the candles, so a fill painted there would tint them. This indicator uses a negative
 * z-level, which the engine composites behind the bars, and the overlays paint the borders
 * and labels afterwards.
 */
import { registerIndicator, type Chart } from 'klinecharts';
import { chartCanvasTone, chartTheme, isPositionOverlay, readExtend, type ChartTheme, type DrawingStyle } from './drawingStyle';

export const ZONE_FILLS = 'KANDLE_ZONE_FILLS';
const DRAWINGS = 'drawings';
const PANE = 'candle_pane';

/** Label chips stay dark with light text so they read on both chart themes. */
export const ZONE = {
  pill: '#1f2937',
  pillText: '#f8fafc',
  profit: '#14a37a',
  profitFill: 'rgba(10, 72, 56, 0.55)',
  risk: '#f23645',
  riskFill: 'rgba(92, 26, 36, 0.5)',
  entry: 'rgba(255, 255, 255, 0.95)',
  labelProfit: '#3dcc9a',
  labelRisk: '#ff8b98',
} as const;

/** Position colours for the chart canvas. Profit stays green and risk stays red on both sides. */
export function positionColors(theme: ChartTheme = chartCanvasTone()) {
  if (theme === 'light') {
    return {
      profit: '#0b7a5a',
      profitFill: 'rgba(11, 122, 90, 0.18)',
      risk: '#c62828',
      riskFill: 'rgba(198, 40, 40, 0.16)',
      entry: 'rgba(28, 33, 40, 0.9)',
      labelProfit: '#3dcc9a',
      labelRisk: '#ff8b98',
    };
  }
  return {
    profit: ZONE.profit,
    profitFill: ZONE.profitFill,
    risk: ZONE.risk,
    riskFill: ZONE.riskFill,
    entry: ZONE.entry,
    labelProfit: ZONE.labelProfit,
    labelRisk: ZONE.labelRisk,
  };
}

export const DEFAULT_RECT = {
  fill: 'rgba(47, 128, 237, 0.18)',
  border: '#2f80ed',
} as const;

/** Stronger default fill on a light canvas, where the dark-canvas wash is too pale to see. */
export const LIGHT_RECT_FILL = 'rgba(29, 78, 216, 0.34)';

export function rectFill(style?: DrawingStyle, tone: ChartTheme = chartCanvasTone()): string {
  if (style?.fc) return style.fc;
  return tone === 'light' ? LIGHT_RECT_FILL : DEFAULT_RECT.fill;
}

export function rectBorder(style?: DrawingStyle, tone: ChartTheme = chartCanvasTone()): string {
  if (style?.c) return style.c;
  return tone === 'light' ? '#1d4ed8' : DEFAULT_RECT.border;
}

/** Default rectangle colours used on each canvas tone, for contrast checks. */
export function defaultRectOn(theme: ChartTheme = chartTheme()): { fill: string; border: string; background: string } {
  return {
    fill: theme === 'light' ? LIGHT_RECT_FILL : DEFAULT_RECT.fill,
    border: theme === 'light' ? '#1d4ed8' : DEFAULT_RECT.border,
    background: theme === 'light' ? '#ffffff' : '#0f1115',
  };
}

interface Pixel {
  x: number;
  y: number;
}

function toPixel(chart: Chart, timestamp: number | undefined, value: number | undefined): Pixel | null {
  if (timestamp === undefined || value === undefined) return null;
  const converted = chart.convertToPixel({ timestamp, value }, { paneId: PANE });
  const point = Array.isArray(converted) ? converted[0] : converted;
  if (typeof point?.x !== 'number' || typeof point.y !== 'number') return null;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return { x: point.x, y: point.y };
}

function fillBox(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string): void {
  const width = x2 - x1;
  const height = y2 - y1;
  if (width === 0 || height === 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(width), Math.abs(height));
}

function drawZoneFills({ ctx, chart }: { ctx: CanvasRenderingContext2D; chart: Chart }): boolean {
  for (const overlay of chart.getOverlays({ groupId: DRAWINGS })) {
    if (overlay.visible === false || overlay.currentStep !== -1) continue;
    const style = readExtend(overlay.extendData).style;
    const points = overlay.points;
    if (overlay.name === 'rectangle' && points.length >= 2) {
      const a = toPixel(chart, points[0]?.timestamp, points[0]?.value);
      const b = toPixel(chart, points[1]?.timestamp, points[1]?.value);
      if (a && b) fillBox(ctx, a.x, a.y, b.x, b.y, rectFill(style, chartCanvasTone(chart)));
    } else if (isPositionOverlay(overlay.name) && points.length >= 3) {
      const colors = positionColors(chartCanvasTone(chart));
      const entry = toPixel(chart, points[0]?.timestamp, points[0]?.value);
      const target = toPixel(chart, points[1]?.timestamp, points[1]?.value);
      const stop = toPixel(chart, points[2]?.timestamp ?? points[1]?.timestamp, points[2]?.value);
      if (!entry || !target || !stop) continue;
      const left = Math.min(entry.x, target.x);
      const right = Math.max(entry.x, target.x);
      fillBox(ctx, left, entry.y, right, target.y, style?.fc ?? colors.profitFill);
      fillBox(ctx, left, entry.y, right, stop.y, colors.riskFill);
    }
  }
  return true;
}

let registered = false;

/** Registers the hidden fill indicator. Safe to call more than once. */
export function registerZoneFills(): void {
  if (registered) return;
  registered = true;
  registerIndicator({
    name: ZONE_FILLS,
    shortName: '',
    series: 'price',
    // Behind candles, and behind a Heikin Ashi series that also uses a negative level.
    zLevel: -10,
    figures: [],
    calc: (data) => data.map(() => ({})),
    draw: drawZoneFills,
    createTooltipDataSource: () => ({ name: '', calcParamsText: '', legends: [], features: [] }),
  });
}

type ZoneChart = {
  getIndicators: (filter: { name: string }) => unknown[];
  createIndicator: (value: { name: string; paneId: string }, isStack?: boolean) => unknown;
};

/** Adds the fill indicator to a chart once. Borders and labels stay on the overlays. */
export function ensureZoneFills(chart: ZoneChart): void {
  registerZoneFills();
  if (chart.getIndicators({ name: ZONE_FILLS }).length > 0) return;
  chart.createIndicator({ name: ZONE_FILLS, paneId: PANE }, true);
}

export function zoneFillsActive(chart: { getIndicators?: (filter: { name: string }) => unknown[] }): boolean {
  try {
    return (chart.getIndicators?.({ name: ZONE_FILLS }).length ?? 0) > 0;
  } catch {
    return false;
  }
}
