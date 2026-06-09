// Shared domain types used across services, routes and the AI layer.

/** A single OHLCV candle, normalised from any upstream source. */
export interface Candle {
  date: string; // ISO date (YYYY-MM-DD)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** Normalised quote + derived server-side metrics for one ticker. */
export interface Quote {
  ticker: string;
  price: number;
  previousClose: number;
  dailyChange: number;
  dailyChangePct: number;
  high52w: number;
  low52w: number;
  position52w: number; // 0..1
  sma20: number | null;
  sma50: number | null;
  volume: number;
  source: string;
  stale: boolean;
  asOf: number;
  session?: TradingSession; // present when upstream supplied meta
}

/** Trading-session context for a ticker, read from the upstream meta block.
 *  Per-exchange and DST-correct because the exchange reports it directly. */
export interface TradingSession {
  state: "pre" | "regular" | "post" | "closed" | "unknown";
  exchange: string | null;          // e.g. "NYSE", "XETRA"
  timezone: string | null;          // IANA, e.g. "America/New_York"
  gmtOffsetSeconds: number | null;  // DST-aware offset reported by the exchange
  regularStart: number | null;      // epoch seconds
  regularEnd: number | null;        // epoch seconds
}

/** Raw subset of Yahoo's chart.result[0].meta that we consume. */
export interface UpstreamMeta {
  exchangeName?: string;
  fullExchangeName?: string;
  exchangeTimezoneName?: string;
  gmtoffset?: number;
  regularMarketPrice?: number;
  currentTradingPeriod?: {
    pre?: { start?: number; end?: number };
    regular?: { start?: number; end?: number };
    post?: { start?: number; end?: number };
  };
}

export interface Fundamentals {
  ticker: string;
  peRatio: number | null;
  eps: number | null;
  marketCap: number | null;
  sector: string | null;
  source: string;
  asOf: number;
}

export interface MacroPoint {
  seriesId: string;
  label: string;
  value: number;
  date: string;
  source: string;
  asOf: number;
}

export interface AnalysisCriteria {
  horizon?: string;
  riskTolerance?: string;
  goal?: string;
}

export type Sentiment = "bullish" | "neutral" | "bearish";

export interface AnalysisResult {
  ticker: string;
  sentiment: Sentiment;
  recommendation: string;
  rationale: string;
  keyRisks: string[];
  citedDataPoints: string[];
  engine: "gemini" | "deterministic";
  promptVersion?: string; // which prompt template produced this (AI engine only)
}

export interface ResponseMeta {
  stale: boolean;
  degraded: boolean;
  asOf: number;
}
