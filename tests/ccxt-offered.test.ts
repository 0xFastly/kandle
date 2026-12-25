import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCcxtSources } from '../src/data/ccxt';
import { offeredSources } from '../src/data/sources';

const CCXT = ['blofin', 'mexc', 'hyperliquid', 'ccxt'];
const offered = (active?: string) => offeredSources(active).map((s) => s.id).filter((id) => CCXT.includes(id));

describe('CCXT sources on a build without a same-origin backend', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('are offered by default, for self-hosters with /api/ccxt', () => {
    expect(offered()).toEqual(CCXT);
  });

  it('are not offered on the hosted build', () => {
    vi.stubEnv('VITE_CCXT_SAME_ORIGIN', 'false');
    expect(offered()).toEqual([]);
    expect(offeredSources().map((s) => s.id)).toContain('binance');
  });

  it('are offered there once a backend is configured', () => {
    vi.stubEnv('VITE_CCXT_SAME_ORIGIN', 'false');
    vi.stubEnv('VITE_CCXT_API_BASE', 'https://api.example.test/ccxt');
    expect(offered()).toEqual(CCXT);
    vi.stubEnv('VITE_CCXT_API_BASE', '');
    vi.stubGlobal('window', { location: { search: '?ccxtApi=http://127.0.0.1:8788/api/ccxt' } });
    expect(offered()).toEqual(CCXT);
    vi.stubGlobal('window', { location: { search: '?ccxtApi=https://evil.example' } });
    expect(offered()).toEqual([]);
  });

  it('keeps the source of the open chart, so it can be seen and changed', () => {
    vi.stubEnv('VITE_CCXT_SAME_ORIGIN', 'false');
    expect(offered('mexc')).toEqual(['mexc']);
    expect(offered('ccxt:kucoin')).toEqual(['ccxt']);
  });

  it('says a backend is needed when the market list is not there', async () => {
    const [blofin] = createCcxtSources({ fetch: async () => new Response('<html>404</html>', { status: 404 }) });
    await expect(blofin.listSymbols()).rejects.toThrow(/needs a CCXT backend/);
    await expect(blofin.fetchCandles('BTC-USDT', '1h')).rejects.toThrow(/needs a CCXT backend/);
  });
});
