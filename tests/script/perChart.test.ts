import type { Chart, KLineData } from 'klinecharts';
import { describe, expect, it, vi } from 'vitest';
import { defaultConfig, sanitizeConfig, saveConfig, loadConfig } from '../../src/layout/config';
import { ScriptManager, type ScriptFeeds, type ScriptHost, type ScriptRecord } from '../../src/script/manager';
import { MAX_SCRIPTS } from '../../src/script/persist';
import { symbolContext } from '../../src/script/render';
import { MemoryStorage } from '../../src/store/layout';

// The chart engine touches `window` on import; the script manager only registers its indicator.
vi.mock('klinecharts', () => ({ registerIndicator: vi.fn() }));

const SMA = '//@version=5\nindicator("Fast average", overlay = true)\nplot(ta.sma(close, 3))\n';

const CANDLES: KLineData[] = Array.from({ length: 30 }, (_, i) => {
  const close = 100 + i;
  return { timestamp: 1_700_000_000_000 + i * 3_600_000, open: close - 0.5, high: close + 1, low: close - 1, close, volume: 10 };
});

/** A stand-in for one chart that keeps the indicators created on it. */
function fakeChart() {
  const indicators = new Map<string, { paneId: string }>();
  let panes = 0;
  const chart = {
    getDataList: () => CANDLES,
    createIndicator: (create: { id: string; calc: (data: KLineData[]) => unknown; paneId?: string }) => {
      indicators.set(create.id, { paneId: create.paneId ?? `pane${++panes}` });
      create.calc(CANDLES);
      return create.id;
    },
    getIndicators: ({ id }: { id: string }) => (indicators.has(id) ? [{ id, paneId: indicators.get(id)!.paneId }] : []),
    setPaneOptions: () => undefined,
    overrideIndicator: () => undefined,
    removeIndicator: ({ id }: { id: string }) => indicators.delete(id),
  };
  return { chart: chart as unknown as Chart, indicators };
}

function manager(feeds?: ScriptFeeds) {
  const { chart, indicators } = fakeChart();
  const persist = vi.fn<(r: ScriptRecord[]) => void>();
  const host: ScriptHost = {
    chart: () => chart,
    candlePaneId: 'candle_pane',
    symbol: () => symbolContext('ETHUSDT', 3_600_000, 2, 'binance'),
    feeds,
    persist,
    toast: () => undefined,
  };
  return { manager: new ScriptManager(host), indicators, persist };
}

describe('scripts on one chart of a multi-chart layout', () => {
  it('go onto the chart whose manager adds them and nowhere else', () => {
    const first = manager();
    const second = manager();
    const res = second.manager.add(SMA);
    expect(res.ok).toBe(true);
    expect(second.indicators.size).toBe(1);
    expect(first.indicators.size).toBe(0);
    expect(first.manager.list()).toEqual([]);
    expect(second.manager.list().map((s) => s.title)).toEqual(['Fast average']);
    expect(second.persist).toHaveBeenCalledTimes(1);
    expect(first.persist).not.toHaveBeenCalled();
  });

  it('come back from the saved records on a fresh chart', () => {
    const before = manager();
    before.manager.add(SMA);
    const saved = before.manager.records();
    const after = manager();
    after.manager.restore(saved);
    expect(after.indicators.size).toBe(1);
    expect(after.manager.records()).toEqual(saved);
  });

  it('stop listening to the series feed once the chart is gone', () => {
    let listener: (key: string) => void = () => undefined;
    const off = vi.fn();
    const feeds: ScriptFeeds = {
      get: () => null,
      load: () => Promise.resolve(),
      onChange: (fn: (key: string) => void) => {
        listener = fn;
        return off;
      },
    } as unknown as ScriptFeeds;
    const m = manager(feeds);
    m.manager.add(SMA);
    m.manager.dispose();
    expect(off).toHaveBeenCalledTimes(1);
    expect(m.manager.list()).toEqual([]);
    expect(() => listener('x')).not.toThrow();
  });
});

describe('pane config keeps its scripts', () => {
  const record: ScriptRecord = { id: 's1', source: SMA, inputs: {} };

  it('through sanitizing and storage, so the next save does not drop them', () => {
    const config = defaultConfig();
    config.count = 2;
    config.panes[0] = { ...config.panes[0], scripts: [record] };
    expect(sanitizeConfig(config).panes[0].scripts).toEqual([record]);
    const storage = new MemoryStorage();
    expect(saveConfig(storage, config)).toBe(true);
    expect(loadConfig(storage).panes[0].scripts).toEqual([record]);
  });

  it('only for panes that have some, and only valid, capped records', () => {
    const many = Array.from({ length: MAX_SCRIPTS + 5 }, (_, i) => ({ id: `s${i}`, source: SMA, inputs: {} }));
    const config = sanitizeConfig({ count: 2, panes: [{ scripts: [...many, { id: 7 }, 'junk'] }, { scripts: [] }, {}] });
    expect(config.panes[0].scripts).toHaveLength(MAX_SCRIPTS);
    expect('scripts' in config.panes[1]).toBe(false);
    expect('scripts' in config.panes[2]).toBe(false);
  });
});
