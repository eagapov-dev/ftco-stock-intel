// API layer. Hits a real backend when VITE_API_URL is set; otherwise serves
// built-in fixtures so the dashboard is fully usable as a standalone demo.
import type { AnalysisResult, ApiEnvelope, Candle, MacroPoint, Quote } from "./types.js";
import { fixtureAnalysis, fixtureCandles, fixtureMacro, fixtureQuote } from "./fixtures.js";

const BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
export const USING_FIXTURES = BASE === "";

const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function getJson<T>(path: string): Promise<ApiEnvelope<T>> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) {
    // Surface the backend's human-readable error message when present.
    const msg = await res.json().then((b) => (b as { error?: string }).error).catch(() => undefined);
    throw new Error(msg ?? `Request failed (${res.status})`);
  }
  return (await res.json()) as ApiEnvelope<T>;
}

export interface StockResult { quote: Quote; candles: Candle[]; degraded: boolean; }

export async function getStock(ticker: string): Promise<StockResult> {
  if (USING_FIXTURES) {
    await delay(300);
    return { quote: fixtureQuote(ticker), candles: fixtureCandles(ticker), degraded: false };
  }
  // Backend returns { quote, candles } under data.
  const env = await getJson<{ quote: Quote; candles?: Candle[] }>(`/stocks/${encodeURIComponent(ticker)}`);
  return {
    quote: env.data.quote,
    candles: env.data.candles ?? [],
    degraded: env.meta?.degraded ?? false,
  };
}

export interface AnalyseInput { tickers: string[]; criteria: { horizon?: string; riskTolerance?: string; goal?: string }; }

export async function analyse(input: AnalyseInput): Promise<{ results: AnalysisResult[]; macro: MacroPoint[]; degraded: boolean }> {
  if (USING_FIXTURES) {
    await delay(600);
    return { results: input.tickers.map((t) => fixtureAnalysis(t, input.criteria)), macro: fixtureMacro(), degraded: true };
  }
  const env = await getJson<AnalysisResult[]>(`/analyse`);
  return { results: env.data, macro: [], degraded: env.meta?.degraded ?? false };
}

// POST helper for real backend /analyse (fixtures bypass this path).
export async function postAnalyse(input: AnalyseInput): Promise<{ results: AnalysisResult[]; degraded: boolean }> {
  if (USING_FIXTURES) {
    await delay(600);
    return { results: input.tickers.map((t) => fixtureAnalysis(t, input.criteria)), degraded: true };
  }
  const res = await fetch(`${BASE}/analyse`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`API ${res.status} for /analyse`);
  const env = (await res.json()) as ApiEnvelope<AnalysisResult[]>;
  return { results: env.data, degraded: env.meta?.degraded ?? false };
}

// ---- Watchlist (Cognito-protected, per-user) -----------------------------
// These require a Cognito idToken; the backend authorises via the JWT and keys
// the list by the token's `sub`. Fixtures mode has no server, so callers should
// only use these when signed in against a real API.

export async function getWatchlist(idToken: string): Promise<string[]> {
  const res = await fetch(`${BASE}/watchlist`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) throw new Error(`Watchlist load failed (${res.status})`);
  const env = (await res.json()) as ApiEnvelope<{ tickers?: string[] }>;
  return env.data?.tickers ?? [];
}

export async function saveWatchlist(idToken: string, tickers: string[]): Promise<void> {
  const res = await fetch(`${BASE}/watchlist`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ tickers }),
  });
  if (!res.ok) throw new Error(`Watchlist save failed (${res.status})`);
}
