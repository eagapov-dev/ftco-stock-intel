// FRED (St. Louis Fed) - macro context. fredgraph.csv works without a key for
// many series; with FRED_KEY we use the JSON API. Second live data source.

import { fetchText } from "./http.js";
import type { MacroPoint } from "../lib/types.js";

const LABELS: Record<string, string> = {
  FEDFUNDS: "Federal Funds Rate",
  CPIAUCSL: "CPI (All Urban Consumers)",
  VIXCLS: "VIX Volatility Index",
};

export async function fetchMacro(seriesId: string): Promise<MacroPoint | null> {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}`;
  try {
    // FRED occasionally 504s on the public CSV endpoint; keep it strictly
    // off the critical path. Short timeout, no retry (a 504 won't fix on retry),
    // and macro is best-effort context anyway.
    const csv = await fetchText(url, { retries: 0, timeoutMs: 3000 });
    const lines = csv.trim().split("\n");
    // Walk from the end for the last non-empty numeric row.
    for (let i = lines.length - 1; i >= 1; i--) {
      const [date, raw] = lines[i].split(",");
      const value = parseFloat(raw);
      if (Number.isFinite(value)) {
        return { seriesId, label: LABELS[seriesId] ?? seriesId, value, date, source: "fred", asOf: Date.now() };
      }
    }
    return null;
  } catch (err) {
    console.warn(`[fred] fetch failed for ${seriesId}:`, err);
    return null;
  }
}
