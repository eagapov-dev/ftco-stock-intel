// GET /market-overview?sector=... - sector snapshot with top movers + macro +
// an AI (or deterministic) narrative. Uses a small static sector->ticker map
// for the free-tier demo; documented as a trade-off in the README.

import { fetchYahooQuote } from "../services/yahoo.js";
import { fetchMacro } from "../services/fred.js";
import { geminiAnalysis } from "../services/gemini.js";
import { deterministicAnalysis } from "../lib/fallback.js";
import { ok, bad } from "../lib/http-response.js";
import type { Quote } from "../lib/types.js";

const SECTORS: Record<string, string[]> = {
  tech: ["AAPL", "MSFT", "NVDA", "GOOGL"],
  finance: ["JPM", "BAC", "GS", "WFC"],
  energy: ["XOM", "CVX", "COP"],
  health: ["JNJ", "PFE", "UNH"],
};

export async function getMarketOverview(sector: string | undefined) {
  const key = (sector ?? "tech").toLowerCase();
  const tickers = SECTORS[key];
  if (!tickers) return bad(`Unknown sector. Try: ${Object.keys(SECTORS).join(", ")}`);

  const quotes = (await Promise.all(tickers.map((t) => fetchYahooQuote(t).catch(() => null))))
    .filter((q): q is Quote => q !== null);
  if (quotes.length === 0) return bad("Unable to fetch sector data", 502);

  const sorted = [...quotes].sort((a, b) => b.dailyChangePct - a.dailyChangePct);
  const leaders = sorted.slice(0, 3);
  const laggards = sorted.slice(-3).reverse();

  const macro = (await Promise.all([fetchMacro("FEDFUNDS"), fetchMacro("VIXCLS")]))
    .filter((m): m is NonNullable<typeof m> => m !== null);

  // Narrative anchored on the sector leader.
  const lead = sorted[0];
  let narrative;
  let degraded = false;
  try {
    narrative = await geminiAnalysis(lead, null, macro, { goal: `${key} sector overview` });
  } catch {
    degraded = true;
    narrative = deterministicAnalysis(lead, null, macro, { goal: `${key} sector overview` });
  }

  const avgChange =
    Math.round((quotes.reduce((a, q) => a + q.dailyChangePct, 0) / quotes.length) * 100) / 100;

  return ok(
    { sector: key, averageChangePct: avgChange, leaders, laggards, macro, narrative },
    { stale: false, degraded, asOf: Date.now() }
  );
}
