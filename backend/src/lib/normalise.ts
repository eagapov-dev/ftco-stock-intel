// Normalises raw upstream payloads into canonical Candle[]. Pure + tested.

import type { Candle, UpstreamMeta } from "./types.js";

function num(v: unknown, field: string): number {
  const n = typeof v === "string" ? parseFloat(v) : (v as number);
  if (typeof n !== "number" || !Number.isFinite(n)) {
    throw new Error(`Invalid numeric value for "${field}": ${String(v)}`);
  }
  return n;
}

/** Alpha Vantage TIME_SERIES_DAILY -> Candle[] */
export function normaliseAlphaVantageDaily(payload: unknown): Candle[] {
  const obj = payload as Record<string, unknown>;
  const series = obj?.["Time Series (Daily)"] as
    | Record<string, Record<string, string>>
    | undefined;
  if (!series || typeof series !== "object") {
    throw new Error("Alpha Vantage: missing 'Time Series (Daily)'");
  }
  const candles: Candle[] = Object.entries(series).map(([date, row]) => ({
    date,
    open: num(row["1. open"], "open"),
    high: num(row["2. high"], "high"),
    low: num(row["3. low"], "low"),
    close: num(row["4. close"], "close"),
    volume: num(row["5. volume"], "volume"),
  }));
  return sortByDateAsc(candles);
}

/** Yahoo v8 chart -> Candle[] (back-compat wrapper). */
export function normaliseYahooChart(payload: unknown): Candle[] {
  return normaliseYahooChartWithMeta(payload).candles;
}

/** Yahoo v8 chart -> candles plus the raw meta block (trading-session context). */
export function normaliseYahooChartWithMeta(
  payload: unknown
): { candles: Candle[]; meta: UpstreamMeta | null } {
  const obj = payload as any;
  const result = obj?.chart?.result?.[0];
  if (!result) throw new Error("Yahoo: missing chart.result");
  const ts: number[] = result.timestamp ?? [];
  const q = result.indicators?.quote?.[0];
  if (!ts.length || !q) throw new Error("Yahoo: missing timestamps/quote");
  const candles: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const open = q.open?.[i];
    const high = q.high?.[i];
    const low = q.low?.[i];
    const close = q.close?.[i];
    const volume = q.volume?.[i];
    if ([open, high, low, close].some((v) => v == null)) continue; // skip gaps
    candles.push({
      date: new Date(ts[i] * 1000).toISOString().slice(0, 10),
      open: num(open, "open"),
      high: num(high, "high"),
      low: num(low, "low"),
      close: num(close, "close"),
      volume: volume == null ? 0 : num(volume, "volume"),
    });
  }
  if (!candles.length) throw new Error("Yahoo: no complete candles");
  return { candles: sortByDateAsc(candles), meta: (result.meta as UpstreamMeta) ?? null };
}

export function sortByDateAsc(candles: Candle[]): Candle[] {
  return [...candles].sort((a, b) => a.date.localeCompare(b.date));
}
