import { describe, it, expect } from "vitest";
import { deterministicAnalysis } from "../src/lib/fallback.js";
import type { Quote, Fundamentals, MacroPoint } from "../src/lib/types.js";

const q = (over: Partial<Quote> = {}): Quote => ({
  ticker: "TST", price: 100, previousClose: 100, dailyChange: 0, dailyChangePct: 0,
  high52w: 120, low52w: 80, position52w: 0.5, sma20: 100, sma50: 100, volume: 1000,
  source: "test", stale: false, asOf: 0, ...over,
});
const fund = (pe: number | null): Fundamentals => ({
  ticker: "TST", peRatio: pe, eps: 1, marketCap: 1e9, sector: "Tech", source: "t", asOf: 0,
});
const fed = (v: number): MacroPoint[] => [
  { seriesId: "FEDFUNDS", label: "Fed Funds", value: v, date: "2024-01-01", source: "fred", asOf: 0 },
];

describe("deterministicAnalysis — sentiment", () => {
  it("bearish: near-high + downtrend + rich P/E + restrictive rates", () => {
    const r = deterministicAnalysis(
      q({ position52w: 0.9, sma20: 90, sma50: 100 }), fund(55), fed(5.0), { riskTolerance: "moderate" }
    );
    expect(r.sentiment).toBe("bearish");
  });
  it("bullish: near-low + uptrend + modest P/E", () => {
    const r = deterministicAnalysis(
      q({ position52w: 0.1, sma20: 110, sma50: 100 }), fund(12), fed(3), {}
    );
    expect(r.sentiment).toBe("bullish");
  });
  it("neutral: equal SMAs are flat, no other strong signals", () => {
    const r = deterministicAnalysis(q({ position52w: 0.5, sma20: 100, sma50: 100 }), null, [], {});
    expect(r.sentiment).toBe("neutral");
  });
});

describe("deterministicAnalysis — recommendation tailoring", () => {
  it("adds a phased-entry note for low risk tolerance + bullish", () => {
    const r = deterministicAnalysis(
      q({ position52w: 0.1, sma20: 110, sma50: 100 }), fund(12), [], { riskTolerance: "low" }
    );
    expect(r.sentiment).toBe("bullish");
    expect(r.recommendation.toLowerCase()).toContain("phased entry");
  });
});

describe("deterministicAnalysis — risks & citations", () => {
  it("flags a stale quote as a risk", () => {
    const r = deterministicAnalysis(q({ stale: true }), null, [], {});
    expect(r.keyRisks.some((k) => k.toLowerCase().includes("stale"))).toBe(true);
  });
  it("always returns at least one cited data point and one risk", () => {
    const r = deterministicAnalysis(q(), null, [], {});
    expect(r.citedDataPoints.length).toBeGreaterThan(0);
    expect(r.keyRisks.length).toBeGreaterThan(0);
    expect(r.engine).toBe("deterministic");
  });
});
