import { describe, it, expect } from "vitest";
import { normaliseYahooChart, normaliseAlphaVantageDaily } from "../src/lib/normalise.js";
import { buildQuote, simpleMovingAverage, position52Week } from "../src/lib/metrics.js";
import { deterministicAnalysis } from "../src/lib/fallback.js";
import { quoteTtlSeconds, getMarketState } from "../src/lib/marketHours.js";
import type { Candle } from "../src/lib/types.js";

function mkCandles(closes: number[]): Candle[] {
  return closes.map((c, i) => ({
    date: `2024-01-${String(i + 1).padStart(2, "0")}`,
    open: c, high: c + 1, low: c - 1, close: c, volume: 1000 + i,
  }));
}

describe("normalise: Yahoo", () => {
  it("parses chart payload and skips gap rows", () => {
    const payload = {
      chart: { result: [{
        timestamp: [1704153600, 1704240000, 1704326400],
        indicators: { quote: [{
          open: [10, null, 12], high: [11, null, 13],
          low: [9, null, 11], close: [10.5, null, 12.5], volume: [100, null, 120],
        }] },
      }] },
    };
    const candles = normaliseYahooChart(payload);
    expect(candles).toHaveLength(2); // null row skipped
    expect(candles[0].close).toBe(10.5);
  });
  it("throws on malformed payload", () => {
    expect(() => normaliseYahooChart({})).toThrow();
  });
});

describe("normalise: Alpha Vantage", () => {
  it("parses daily series sorted ascending", () => {
    const payload = {
      "Time Series (Daily)": {
        "2024-01-02": { "1. open": "10", "2. high": "11", "3. low": "9", "4. close": "10.5", "5. volume": "100" },
        "2024-01-01": { "1. open": "9", "2. high": "10", "3. low": "8", "4. close": "9.5", "5. volume": "90" },
      },
    };
    const candles = normaliseAlphaVantageDaily(payload);
    expect(candles[0].date).toBe("2024-01-01");
    expect(candles[1].close).toBe(10.5);
  });
});

describe("metrics", () => {
  it("SMA returns null below period, value at/above", () => {
    expect(simpleMovingAverage(mkCandles([1, 2, 3]), 5)).toBeNull();
    expect(simpleMovingAverage(mkCandles([2, 4, 6]), 3)).toBe(4);
  });
  it("52w position clamps 0..1", () => {
    expect(position52Week(50, 0, 100)).toBe(0.5);
    expect(position52Week(150, 0, 100)).toBe(1);
    expect(position52Week(-10, 0, 100)).toBe(0);
  });
  it("buildQuote computes daily change", () => {
    const q = buildQuote("aapl", mkCandles([100, 110]), "test", 123, false);
    expect(q.ticker).toBe("AAPL");
    expect(q.price).toBe(110);
    expect(q.previousClose).toBe(100);
    expect(q.dailyChangePct).toBe(10);
  });
});

describe("deterministic fallback", () => {
  const baseQuote = buildQuote("NVDA", mkCandles(Array.from({ length: 60 }, (_, i) => 100 + i)), "test", Date.now(), false);
  it("produces a valid sentiment and cites data", () => {
    const r = deterministicAnalysis(baseQuote, { ticker: "NVDA", peRatio: 55, eps: 2, marketCap: 1e12, sector: "Tech", source: "t", asOf: 0 }, [{ seriesId: "FEDFUNDS", label: "Fed Funds", value: 5.0, date: "2024-01-01", source: "fred", asOf: 0 }], { horizon: "3-year", riskTolerance: "moderate" });
    expect(["bullish", "neutral", "bearish"]).toContain(r.sentiment);
    expect(r.engine).toBe("deterministic");
    expect(r.citedDataPoints.length).toBeGreaterThan(0);
    expect(r.keyRisks.length).toBeGreaterThan(0);
  });
  it("flags rich valuation as a risk", () => {
    const r = deterministicAnalysis(baseQuote, { ticker: "NVDA", peRatio: 55, eps: 2, marketCap: 1e12, sector: "Tech", source: "t", asOf: 0 }, [], {});
    expect(r.keyRisks.some((k) => k.toLowerCase().includes("p/e"))).toBe(true);
  });
});

describe("market hours TTL", () => {
  it("returns a positive ttl and valid state", () => {
    expect(quoteTtlSeconds()).toBeGreaterThan(0);
    expect(["open", "closed", "weekend"]).toContain(getMarketState());
  });
});
