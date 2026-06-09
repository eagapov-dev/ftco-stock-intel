// POST /analyse - AI analysis of one or more tickers given user criteria.
// Gemini first; deterministic fallback on any failure. AI responses cached.

import { createHash } from "node:crypto";
import { fetchYahooQuote } from "../services/yahoo.js";
import { fetchFundamentals } from "../services/alphavantage.js";
import { fetchMacro } from "../services/fred.js";
import { geminiAnalysis } from "../services/gemini.js";
import { deterministicAnalysis } from "../lib/fallback.js";
import { getCache, setCache, keys, isStale } from "../services/cache.js";
import { AI_TTL_SECONDS } from "../lib/marketHours.js";
import { ok, bad } from "../lib/http-response.js";
import type { AnalysisCriteria, AnalysisResult } from "../lib/types.js";

interface AnalyseBody {
  tickers?: string[];
  criteria?: AnalysisCriteria;
}

export async function postAnalyse(rawBody: string | null) {
  let body: AnalyseBody;
  try {
    body = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return bad("Invalid JSON body");
  }
  const tickers = (body.tickers ?? []).filter((t) => /^[A-Za-z.\-]{1,10}$/.test(t)).slice(0, 5);
  if (tickers.length === 0) return bad("Provide 1-5 valid tickers");
  const criteria = body.criteria ?? {};

  const macroSeries = await Promise.all([fetchMacro("FEDFUNDS"), fetchMacro("VIXCLS")]);
  const macro = macroSeries.filter((m): m is NonNullable<typeof m> => m !== null);

  const results: AnalysisResult[] = [];
  let degraded = false;

  for (const ticker of tickers) {
    const hash = createHash("sha1")
      .update(JSON.stringify({ ticker, criteria, m: macro.map((x) => x.value) }))
      .digest("hex").slice(0, 16);
    const aiPk = keys.ai(hash);

    const cached = await getCache<AnalysisResult>(aiPk);
    if (cached && !isStale(cached)) { results.push(cached.value); continue; }

    const [quote, fundamentals] = await Promise.all([
      fetchYahooQuote(ticker).catch(() => null),
      fetchFundamentals(ticker).catch(() => null),
    ]);
    if (!quote) { degraded = true; continue; }

    let result: AnalysisResult;
    try {
      result = await geminiAnalysis(quote, fundamentals, macro, criteria);
    } catch (err) {
      console.warn(`[analyse] Gemini fallback for ${ticker}:`, err);
      degraded = true;
      result = deterministicAnalysis(quote, fundamentals, macro, criteria);
    }
    await setCache(aiPk, result, AI_TTL_SECONDS);
    results.push(result);
  }

  if (results.length === 0) return bad("Unable to analyse requested tickers", 502);
  return ok(results, { stale: false, degraded, asOf: Date.now() });
}
