// Demo fixtures used when VITE_API_URL is unset. Realistic shapes so the
// dashboard is fully explorable without a deployed backend.
import type { AnalysisResult, Candle, MacroPoint, Quote } from "./types.js";

function genCandles(start: number, days: number, drift: number, vol: number): Candle[] {
  const out: Candle[] = [];
  let price = start;
  const now = Date.now();
  for (let i = days; i > 0; i--) {
    const date = new Date(now - i * 86400000).toISOString().slice(0, 10);
    const change = drift + (Math.sin(i / 7) * vol) + (Math.cos(i / 3) * vol * 0.5);
    const open = price;
    price = Math.max(1, price + change);
    const high = Math.max(open, price) + vol * 0.4;
    const low = Math.min(open, price) - vol * 0.4;
    out.push({ date, open: r(open), high: r(high), low: r(low), close: r(price), volume: Math.round(2e7 + Math.random() * 3e7) });
  }
  return out;
}
const r = (n: number) => Math.round(n * 100) / 100;

const SEED: Record<string, { start: number; drift: number; vol: number; pe: number; sector: string }> = {
  AAPL: { start: 165, drift: 0.18, vol: 2.4, pe: 31, sector: "Technology" },
  MSFT: { start: 360, drift: 0.22, vol: 4.0, pe: 36, sector: "Technology" },
  NVDA: { start: 480, drift: 0.55, vol: 12, pe: 64, sector: "Technology" },
  TSLA: { start: 240, drift: -0.05, vol: 8, pe: 70, sector: "Consumer" },
  GOOGL: { start: 138, drift: 0.12, vol: 2.2, pe: 27, sector: "Technology" },
};

export function fixtureCandles(ticker: string): Candle[] {
  const s = SEED[ticker] ?? SEED.AAPL;
  return genCandles(s.start, 180, s.drift, s.vol);
}

export function fixtureQuote(ticker: string): Quote {
  const t = ticker.toUpperCase();
  const candles = fixtureCandles(t);
  const latest = candles[candles.length - 1];
  const prev = candles[candles.length - 2] ?? latest;
  const closes = candles.map((c) => c.close);
  const high52w = Math.max(...candles.map((c) => c.high));
  const low52w = Math.min(...candles.map((c) => c.low));
  const sma = (n: number) => closes.length >= n ? r(closes.slice(-n).reduce((a, b) => a + b, 0) / n) : null;
  const price = latest.close;
  const dailyChange = r(price - prev.close);
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    ticker: t, price, previousClose: prev.close, dailyChange,
    dailyChangePct: r((dailyChange / prev.close) * 100),
    high52w: r(high52w), low52w: r(low52w),
    position52w: r((price - low52w) / (high52w - low52w)),
    sma20: sma(20), sma50: sma(50),
    volume: latest.volume, source: "fixture", stale: false, asOf: Date.now(),
    session: {
      state: "regular", exchange: "NASDAQ", timezone: "America/New_York",
      gmtOffsetSeconds: -14400, regularStart: nowSec - 3600, regularEnd: nowSec + 7200,
    },
  };
}

export function fixtureMacro(): MacroPoint[] {
  const now = Date.now();
  return [
    { seriesId: "FEDFUNDS", label: "Federal Funds Rate", value: 4.83, date: "2026-05-01", source: "fixture", asOf: now },
    { seriesId: "VIXCLS", label: "VIX Volatility Index", value: 14.2, date: "2026-06-06", source: "fixture", asOf: now },
  ];
}

export function fixtureAnalysis(ticker: string, criteria: { horizon?: string; riskTolerance?: string; goal?: string }): AnalysisResult {
  const q = fixtureQuote(ticker);
  const pe = SEED[ticker.toUpperCase()]?.pe ?? 30;
  const nearHigh = q.position52w >= 0.85;
  const sentiment = nearHigh && pe > 45 ? "neutral" : q.dailyChangePct > 0 ? "bullish" : "bearish";
  const recMap = {
    bullish: `Constructive: data supports accumulating on a ${criteria.horizon ?? "medium"} basis.`,
    neutral: "Hold / watch: signals are mixed; wait for confirmation.",
    bearish: "Cautious: data favours waiting or trimming exposure.",
  } as const;
  return {
    ticker: ticker.toUpperCase(), sentiment, recommendation: recMap[sentiment],
    rationale: `${ticker.toUpperCase()} sits at ${(q.position52w * 100).toFixed(0)}% of its 52-week range with a P/E of ${pe}. ` +
      `SMA20 ${q.sma20} vs SMA50 ${q.sma50} sets the short-term trend. Assessed for a ${criteria.riskTolerance ?? "moderate"} risk profile` +
      (criteria.goal ? ` toward "${criteria.goal}".` : "."),
    keyRisks: [
      nearHigh ? "Trading near 52-week highs increases pullback risk." : "Momentum may fade without earnings confirmation.",
      pe > 45 ? "Elevated P/E leaves little room for earnings disappointment." : "Sector rotation could pressure the multiple.",
      "Restrictive monetary policy pressures growth multiples.",
    ],
    citedDataPoints: [
      `Price ${q.price} at ${(q.position52w * 100).toFixed(0)}% of 52-week range (${q.low52w}-${q.high52w}).`,
      `P/E of ${pe}.`, `Daily change ${q.dailyChangePct}%.`,
    ],
    engine: "deterministic",
  };
}
