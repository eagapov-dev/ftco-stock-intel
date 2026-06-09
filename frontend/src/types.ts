// Mirrors the backend response shapes (src/lib/types.ts).
export interface TradingSession {
  state: "pre" | "regular" | "post" | "closed" | "unknown";
  exchange: string | null;
  timezone: string | null;
  gmtOffsetSeconds: number | null;
  regularStart: number | null;
  regularEnd: number | null;
}
export interface Quote {
  ticker: string;
  price: number;
  previousClose: number;
  dailyChange: number;
  dailyChangePct: number;
  high52w: number;
  low52w: number;
  position52w: number;
  sma20: number | null;
  sma50: number | null;
  volume: number;
  source: string;
  stale: boolean;
  asOf: number;
  session?: TradingSession;
}
export interface Candle { date: string; open: number; high: number; low: number; close: number; volume: number; }
export type Sentiment = "bullish" | "neutral" | "bearish";
export interface AnalysisResult {
  ticker: string;
  sentiment: Sentiment;
  recommendation: string;
  rationale: string;
  keyRisks: string[];
  citedDataPoints: string[];
  engine: "gemini" | "deterministic";
  promptVersion?: string;
}
export interface MacroPoint { seriesId: string; label: string; value: number; date: string; source: string; asOf: number; }
export interface AnalysisCriteria { horizon?: string; riskTolerance?: string; goal?: string; }
export interface ResponseMeta { stale: boolean; degraded: boolean; asOf: number; }
export interface ApiEnvelope<T> { data: T; meta: ResponseMeta | null; }
