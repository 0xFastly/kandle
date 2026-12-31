import { describe, expect, it, vi } from 'vitest';
import {
  CHART_FONT,
  EMBED_RIGHT_MARGIN,
  RANGE_PAD,
  cappedMargin,
  chartFontPatch,
  contrastRatio,
  cssLuminance,
  fitPriceRange,
  fitZoneLabel,
  formatPrice,
  legendClearance,
  legendRowCount,
  toneFromBackground,
  looksLikeStyle,
  parseDrawingStyle,
  placeLineLabels,
  rightMargin,
  type FitRange,
} from '../src/chart/drawingStyle';
import { DEFAULT_RECT, LIGHT_RECT_FILL, ZONE, defaultRectOn, rectFill } from '../src/chart/zoneFill';

vi.mock('klinecharts', () => ({ registerIndicator: vi.fn(), registerOverlay: vi.fn() }));

const range = (from: number, to: number): FitRange => ({
  from,
  to,
  range: to - from,
  realFrom: from,
  realTo: to,
  realRange: to - from,
  displayFrom: from,
  displayTo: to,
  displayRange: to - from,
});

describe('chart font', () => {
  it('uses a sans stack so a missing Helvetica does not fall back to a serif', () => {
    expect(CHART_FONT).toBe("Inter, 'Noto Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif");
    const patch = chartFontPatch();
    expect(patch.yAxis.tickText.family).toBe(CHART_FONT);
    expect(patch.xAxis.tickText.family).toBe(CHART_FONT);
    expect(patch.candle.priceMark.last.text.family).toBe(CHART_FONT);
    expect(patch.candle.priceMark.high.textFamily).toBe(CHART_FONT);
    expect(patch.crosshair.horizontal.text.family).toBe(CHART_FONT);
    expect(patch.overlay.text.family).toBe(CHART_FONT);
    expect(patch.indicator.texts[0].family).toBe(CHART_FONT);
  });
});

describe('drawing style', () => {
  it('reads colour, fill, dash and label placement, and ignores unknown keys', () => {
    expect(parseDrawingStyle({ c: '#14b8a6', fc: 'rgba(20, 184, 166, 0.18)', ls: 'dashed', align: 'left', ox: 4, oy: -2, extra: true })).toEqual({
      c: '#14b8a6',
      fc: 'rgba(20, 184, 166, 0.18)',
      ls: 'dashed',
      align: 'left',
      ox: 4,
      oy: -2,
    });
    expect(looksLikeStyle({ c: '#fff' })).toBe(true);
    expect(looksLikeStyle({ html: '<img>' })).toBe(false);
    expect(() => parseDrawingStyle({ ls: 'wavy' })).toThrow(/line style/);
  });

  it('maps older above and below label sides to auto, and does the same for an unknown side', () => {
    expect(parseDrawingStyle({ c: '#14b8a6', side: 'above' })).toEqual({ c: '#14b8a6', side: 'auto' });
    expect(parseDrawingStyle({ c: '#14b8a6', side: 'below' })).toEqual({ c: '#14b8a6', side: 'auto' });
    expect(parseDrawingStyle({ c: '#14b8a6', align: 'above' })).toEqual({ c: '#14b8a6', align: 'auto' });
    expect(parseDrawingStyle({ side: 'beside' })).toEqual({ side: 'auto' });
    expect(parseDrawingStyle({ align: 3 })).toEqual({ align: 'auto' });
  });
});

describe('label placement', () => {
  it('keeps horizontal labels off their lines and off each other', () => {
    const placed = placeLineLabels([{ id: 'a', y: 100 }, { id: 'b', y: 104 }], 16, 3);
    const a = placed.get('a')!;
    const b = placed.get('b')!;
    expect(a + 16).toBeLessThanOrEqual(100);
    expect(b).toBeGreaterThanOrEqual(104 + 3);
    expect(Math.abs(b - (a + 16))).toBeGreaterThanOrEqual(3);
  });
});

describe('embed price range and margin', () => {
  it('leaves a range alone when every level is already inside it', () => {
    const current = range(100, 200);
    expect(fitPriceRange(current, [120, 180])).toBe(current);
    expect(fitPriceRange(current, [])).toBe(current);
  });

  it('expands to a level outside the candles and keeps about 4% padding', () => {
    const fitted = fitPriceRange(range(100, 200), [210]);
    expect(fitted.from).toBeLessThan(100);
    expect(fitted.to).toBeGreaterThan(210);
    const span = fitted.to - fitted.from;
    expect((fitted.to - 210) / span).toBeCloseTo(RANGE_PAD, 5);
    expect((100 - fitted.from) / span).toBeCloseTo(RANGE_PAD, 5);
    expect(fitted.realFrom).toBe(fitted.from);
    expect(fitted.displayTo).toBe(fitted.to);
  });

  it('uses a wide right margin for labelled lines, and still fits a 390px embed', () => {
    expect(rightMargin([], 'embed')).toBe(EMBED_RIGHT_MARGIN);
    expect(rightMargin([{ name: 'segment' }], 'app')).toBe(60);
    expect(rightMargin([{ name: 'horizontalStraightLine', text: 'R1' }], 'app')).toBe(EMBED_RIGHT_MARGIN);
    expect(cappedMargin(210, 0)).toBe(210);
    const narrow = cappedMargin(EMBED_RIGHT_MARGIN, 390);
    expect(narrow).toBeLessThan(EMBED_RIGHT_MARGIN);
    expect(390 - narrow).toBeGreaterThan(390 * 0.7);
    expect(cappedMargin(EMBED_RIGHT_MARGIN, 1280)).toBe(EMBED_RIGHT_MARGIN);
  });
});

describe('default contrast', () => {
  it('keeps label chips and default rectangle borders readable on dark and light charts', () => {
    expect(contrastRatio(ZONE.pillText, ZONE.pill)!).toBeGreaterThanOrEqual(4.5);
    for (const theme of ['dark', 'light'] as const) {
      const rect = defaultRectOn(theme);
      expect(contrastRatio(rect.border, rect.background)!).toBeGreaterThanOrEqual(3);
    }
  });

  it('chooses the canvas tone from the background colour, not the page theme', () => {
    expect(toneFromBackground('#0f1115')).toBe('dark');
    expect(toneFromBackground('rgb(15, 17, 21)')).toBe('dark');
    expect(toneFromBackground('#ffffff')).toBe('light');
    expect(cssLuminance('rgba(0, 0, 0, 0)')).toBeNull();
    expect(defaultRectOn(toneFromBackground('#0f1115')).border).toBe('#2f80ed');
    expect(defaultRectOn(toneFromBackground('#ffffff')).border).toBe('#1d4ed8');
  });

  it('uses a stronger default zone fill on a light canvas and leaves the dark fill unchanged', () => {
    expect(rectFill(undefined, 'dark')).toBe(DEFAULT_RECT.fill);
    expect(rectFill(undefined, 'light')).toBe(LIGHT_RECT_FILL);
    expect(rectFill({ fc: 'rgba(20, 184, 166, 0.18)' }, 'light')).toBe('rgba(20, 184, 166, 0.18)');
    expect(defaultRectOn('dark').fill).toBe(DEFAULT_RECT.fill);
    expect(defaultRectOn('light').fill).toBe(LIGHT_RECT_FILL);
    const alpha = (color: string) => Number(/,\s*([0-9.]+)\)$/.exec(color)?.[1] ?? '1');
    expect(alpha(LIGHT_RECT_FILL)).toBeGreaterThan(alpha(DEFAULT_RECT.fill));
  });
});

describe('zone labels', () => {
  const measure = (text: string, size: number) => text.length * size * 0.6;

  it('keeps a label on screen when the zone starts left of the pane', () => {
    const fitted = fitZoneLabel('FVG top', { x: -86, y: 27, width: 140, height: 115 }, { width: 269, height: 675 }, 156, measure);
    expect(fitted.x).toBeGreaterThanOrEqual(2);
    expect(fitted.y).toBeGreaterThanOrEqual(156);
    expect(fitted.text).toBe('FVG top');
  });

  it('keeps a long label on the pane when the zone is too narrow to hold it', () => {
    const text = '5m Bull FVG 45,790-45,951';
    const fitted = fitZoneLabel(text, { x: 154, y: 184, width: 40, height: 42 }, { width: 269, height: 675 }, 156, measure);
    expect(fitted.text.length).toBeGreaterThan(0);
    expect(fitted.x).toBeGreaterThanOrEqual(2);
    expect(fitted.x + measure(fitted.text, fitted.size) + 12).toBeLessThanOrEqual(269);
    expect(fitted.size).toBeLessThanOrEqual(12);
  });

  it('truncates a label that cannot fit on the pane', () => {
    const fitted = fitZoneLabel('5m Bull FVG 45,790-45,951 and a much longer note', { x: 8, y: 200, width: 240, height: 40 }, { width: 180, height: 675 }, 0, measure);
    expect(fitted.text.endsWith('…')).toBe(true);
    expect(fitted.x + measure(fitted.text, fitted.size)).toBeLessThanOrEqual(180);
  });

  it('counts indicator value rows when clearing the legend', () => {
    expect(legendRowCount([{ name: 'KANDLE_ZONE_FILLS' }, { name: 'EMA', calcParams: [20, 50, 200] }])).toBe(7);
    expect(legendClearance(7, true)).toBeGreaterThan(118);
  });
});

describe('prices', () => {
  it('groups thousands and keeps decimals that are not zero', () => {
    expect(formatPrice(46820, 2)).toBe('46,820');
    expect(formatPrice(45730.6, 2)).toBe('45,730.60');
    expect(formatPrice(58.6, 2)).toBe('58.60');
    expect(formatPrice(-1200.5, 2)).toBe('-1,200.50');
  });
});
