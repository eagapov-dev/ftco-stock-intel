// GET /stocks/{ticker} - quote, daily change, 52w range, trend, plus ~6 months
// of candles for the dashboard price chart. Cache-first.

import { fetchYahooQuoteWithCandles } from "../services/yahoo.js";
import { UpstreamError } from "../services/http.js";
import { getCache, setCache, keys, isStale } from "../services/cache.js";
import { quoteTtlSeconds } from "../lib/marketHours.js";
import { ok, bad } from "../lib/http-response.js";
import type { Candle, Quote } from "../lib/types.js";

// Quote and chart candles are cached together, so a cache hit still serves the
// chart without a second upstream call. ~130 trading days ≈ 6 months.
interface StockPayload { quote: Quote; candles: Candle[]; }
const CHART_DAYS = 130;

export async function getStock(ticker: string) {
  if (!ticker || !/^[A-Za-z.\-]{1,10}$/.test(ticker)) return bad("Invalid ticker");
  const pk = keys.quote(ticker);

  const cached = await getCache<StockPayload>(pk);
  if (cached && !isStale(cached)) {
    return ok(cached.value, { stale: false, degraded: false, asOf: cached.asOf });
  }

  try {
    const { quote, candles } = await fetchYahooQuoteWithCandles(ticker);
    const payload: StockPayload = { quote, candles: candles.slice(-CHART_DAYS) };
    await setCache(pk, payload, quoteTtlSeconds());
    return ok(payload, { stale: false, degraded: false, asOf: quote.asOf });
  } catch (err) {
    console.warn(`[stocks] live fetch failed for ${ticker}:`, err);
    if (cached) {
      // Serve stale rather than fail (graceful degradation).
      return ok(
        { ...cached.value, quote: { ...cached.value.quote, stale: true } },
        { stale: true, degraded: true, asOf: cached.asOf }
      );
    }
    // A 404 from the upstream means the symbol does not exist (e.g. "NVIDIA"
    // instead of "NVDA") - that's a client error, not an upstream outage.
    if (err instanceof UpstreamError && err.status === 404) {
      return bad(`Unknown ticker "${ticker}". Use the exchange symbol, e.g. NVDA or AAPL.`, 404);
    }
    return bad(`Unable to fetch data for ${ticker}`, 502);
  }
}
