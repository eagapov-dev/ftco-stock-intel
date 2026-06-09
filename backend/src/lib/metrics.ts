// Server-side derived metrics from candles. Pure + tested.

import type { Candle, Quote, TradingSession, UpstreamMeta } from "./types.js";

export function simpleMovingAverage(candles: Candle[], period: number): number | null {
  if (candles.length < period) return null;
  const slice = candles.slice(-period);
  const sum = slice.reduce((acc, c) => acc + c.close, 0);
  return round(sum / period, 4);
}

export function fiftyTwoWeekRange(candles: Candle[]): { high: number; low: number } {
  const window = candles.slice(-252);
  let high = -Infinity;
  let low = Infinity;
  for (const c of window) {
    if (c.high > high) high = c.high;
    if (c.low < low) low = c.low;
  }
  return { high: round(high, 4), low: round(low, 4) };
}

/** 0 = 52w low, 1 = 52w high. Clamped. */
export function position52Week(price: number, low: number, high: number): number {
  if (high <= low) return 0.5;
  const pos = (price - low) / (high - low);
  return round(Math.min(1, Math.max(0, pos)), 4);
}

export function buildQuote(
  ticker: string,
  candles: Candle[],
  source: string,
  asOf: number,
  stale: boolean,
  meta?: UpstreamMeta | null
): Quote {
  if (candles.length === 0) throw new Error(`No candles to build quote for ${ticker}`);
  const latest = candles[candles.length - 1];
  const prev = candles[candles.length - 2] ?? latest;
  const price = latest.close;
  const previousClose = prev.close;
  const dailyChange = round(price - previousClose, 4);
  const dailyChangePct =
    previousClose === 0 ? 0 : round((dailyChange / previousClose) * 100, 4);
  const { high, low } = fiftyTwoWeekRange(candles);
  const quote: Quote = {
    ticker: ticker.toUpperCase(),
    price: round(price, 4),
    previousClose: round(previousClose, 4),
    dailyChange,
    dailyChangePct,
    high52w: high,
    low52w: low,
    position52w: position52Week(price, low, high),
    sma20: simpleMovingAverage(candles, 20),
    sma50: simpleMovingAverage(candles, 50),
    volume: latest.volume,
    source,
    stale,
    asOf,
  };
  if (meta) quote.session = deriveSession(meta, asOf);
  return quote;
}

/** Derive a per-exchange trading session from upstream meta. Exchange-reported,
 *  so it is DST-correct and timezone-correct without any local calendar. Falls
 *  back to "unknown" when the upstream omits trading periods (some non-US venues
 *  send an empty currentTradingPeriod). */
export function deriveSession(
  meta: UpstreamMeta | null,
  now: number = Date.now()
): TradingSession {
  const exchange = meta?.fullExchangeName ?? meta?.exchangeName ?? null;
  const timezone = meta?.exchangeTimezoneName ?? null;
  const gmtOffsetSeconds = typeof meta?.gmtoffset === "number" ? meta.gmtoffset : null;
  const tp = meta?.currentTradingPeriod;
  const reg = tp?.regular;
  const nowSec = Math.floor(now / 1000);
  const inRange = (p?: { start?: number; end?: number }) =>
    p?.start != null && p?.end != null && nowSec >= p.start && nowSec < p.end;
  let state: TradingSession["state"] = "unknown";
  if (reg?.start != null && reg?.end != null) {
    if (inRange(reg)) state = "regular";
    else if (inRange(tp?.pre)) state = "pre";
    else if (inRange(tp?.post)) state = "post";
    else state = "closed";
  }
  return {
    state,
    exchange,
    timezone,
    gmtOffsetSeconds,
    regularStart: reg?.start ?? null,
    regularEnd: reg?.end ?? null,
  };
}

export function round(n: number, dp: number): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
