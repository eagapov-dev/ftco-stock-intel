// Alpha Vantage - fundamentals (P/E, EPS, market cap, sector) and a fallback
// daily series. Free tier is 25 req/day, so this is used sparingly (Yahoo is
// primary for prices). Falls back to realistic fixture if no key / limit hit.

import { fetchJson } from "./http.js";
import { getSecret } from "./secrets.js";
import type { Fundamentals } from "../lib/types.js";

const BASE = "https://www.alphavantage.co/query";

export async function fetchFundamentals(ticker: string): Promise<Fundamentals> {
  const key = (await getSecret("ALPHAVANTAGE_KEY", "ALPHAVANTAGE_KEY_PARAM")) || "demo";
  const url = `${BASE}?function=OVERVIEW&symbol=${encodeURIComponent(ticker)}&apikey=${key}`;
  try {
    const data = await fetchJson<Record<string, string>>(url, { retries: 1, timeoutMs: 6000 });
    // AV returns {} or a "Note"/"Information" field when rate-limited.
    if (!data || !data.Symbol) throw new Error("Alpha Vantage: empty/limited response");
    return {
      ticker: ticker.toUpperCase(),
      peRatio: parseNum(data.PERatio),
      eps: parseNum(data.EPS),
      marketCap: parseNum(data.MarketCapitalization),
      sector: data.Sector || null,
      source: "alphavantage",
      asOf: Date.now(),
    };
  } catch (err) {
    console.warn(`[alphavantage] fundamentals fallback for ${ticker}:`, err);
    return { ticker: ticker.toUpperCase(), peRatio: null, eps: null, marketCap: null, sector: null, source: "fallback", asOf: Date.now() };
  }
}

function parseNum(v: string | undefined): number | null {
  if (!v || v === "None" || v === "-") return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
}
