// Yahoo Finance chart endpoint - PRIMARY price source.
// No key, no hard daily cap (unofficial), so it carries the hot path and
// keeps Alpha Vantage's 25 req/day budget for fundamentals only.
// Trade-off (README): unofficial, no SLA; use Polygon/Finnhub in production.

import { fetchJson } from "./http.js";
import { normaliseYahooChartWithMeta } from "../lib/normalise.js";
import { buildQuote } from "../lib/metrics.js";
import type { Candle, Quote } from "../lib/types.js";

const BASE = "https://query1.finance.yahoo.com/v8/finance/chart";

export async function fetchYahooCandles(ticker: string): Promise<Candle[]> {
  const url = `${BASE}/${encodeURIComponent(ticker)}?range=1y&interval=1d`;
  const payload = await fetchJson<unknown>(url, { retries: 2, timeoutMs: 8000 });
  return normaliseYahooChartWithMeta(payload).candles;
}

export async function fetchYahooQuote(ticker: string): Promise<Quote> {
  const url = `${BASE}/${encodeURIComponent(ticker)}?range=1y&interval=1d`;
  const payload = await fetchJson<unknown>(url, { retries: 2, timeoutMs: 8000 });
  const { candles, meta } = normaliseYahooChartWithMeta(payload);
  // meta carries exchange-reported session/timezone (DST-correct) for the response.
  return buildQuote(ticker, candles, "yahoo", Date.now(), false, meta);
}

/** Quote plus the underlying candles, in one upstream call - used by the
 *  /stocks route so the dashboard can render a price chart without a second
 *  request or a separate endpoint. */
export async function fetchYahooQuoteWithCandles(
  ticker: string
): Promise<{ quote: Quote; candles: Candle[] }> {
  const url = `${BASE}/${encodeURIComponent(ticker)}?range=1y&interval=1d`;
  const payload = await fetchJson<unknown>(url, { retries: 2, timeoutMs: 8000 });
  const { candles, meta } = normaliseYahooChartWithMeta(payload);
  return { quote: buildQuote(ticker, candles, "yahoo", Date.now(), false, meta), candles };
}
