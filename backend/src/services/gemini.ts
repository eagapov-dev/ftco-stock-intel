// Google AI Studio (Gemini) analysis layer. Real market data is injected as
// context; we ask for STRICT JSON so the result maps to AnalysisResult. On any
// failure (no key, quota, timeout, bad JSON) callers fall back to the
// deterministic engine - so this never throws to the request path.

// (Gemini reads its key from SSM via getSecret; uses its own POST helper below)
import { getSecret } from "./secrets.js";
import { isRetryableStatus, UpstreamError } from "./http.js";
import type {
  AnalysisCriteria, AnalysisResult, Fundamentals, MacroPoint, Quote, Sentiment,
} from "../lib/types.js";

const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.1-flash-lite";

// --- Prompt versioning -----------------------------------------------------
// Prompt templates are versioned so a change is a deliberate, trackable event:
// every AI result carries its `promptVersion`, and the active version is
// selectable via GEMINI_PROMPT_VERSION. Keeping old versions side-by-side is
// what enables A/B comparison and regression checks when a prompt is edited -
// you can route a cohort to "v2" and compare outputs against "v1" on the same
// inputs, rather than overwriting the prompt in place and losing the baseline.
export const PROMPT_VERSIONS: Record<string, (ctx: PromptContext) => string> = {
  v1: (ctx) => [
    "You are a market analyst. Analyse the stock using ONLY the data provided.",
    "Cite specific numbers from the data in your rationale and citedDataPoints.",
    "Respond with STRICT JSON only, no markdown, matching this shape:",
    `{"sentiment":"bullish|neutral|bearish","recommendation":string,"rationale":string,"keyRisks":string[],"citedDataPoints":string[]}`,
    "",
    ...ctx.dataLines,
  ].join("\n"),

  // v2: more explicit about weighing the user's criteria and naming concrete
  // risks. Kept alongside v1 so the two can be compared on identical inputs.
  v2: (ctx) => [
    "You are a market analyst writing for a retail investor.",
    "Use ONLY the data provided - never invent figures. Weigh the data against",
    "the user's horizon, risk tolerance and goal, and name concrete, data-backed risks.",
    "Respond with STRICT JSON only, no markdown, matching this shape:",
    `{"sentiment":"bullish|neutral|bearish","recommendation":string,"rationale":string,"keyRisks":string[],"citedDataPoints":string[]}`,
    "",
    ...ctx.dataLines,
  ].join("\n"),
};

export const ACTIVE_PROMPT_VERSION = process.env.GEMINI_PROMPT_VERSION ?? "v1";

interface PromptContext { dataLines: string[]; }

// Time budget for the whole Gemini operation (incl. an optional retry), in ms.
// Lambda timeout is 29s; we leave headroom so the request can always return a
// deterministic fallback before the platform kills the invocation.
const GEMINI_BUDGET_MS = Number(process.env.GEMINI_BUDGET_MS ?? 22000);
// Per-attempt fetch timeout.
const ATTEMPT_TIMEOUT_MS = Number(process.env.GEMINI_ATTEMPT_MS ?? 12000);
// Minimum time that must remain in the budget to justify a retry.
const MIN_RETRY_HEADROOM_MS = 9000;

/** Pure decision: should a failed Gemini call be retried? Only for transient
 *  statuses (429/503) AND only when the remaining time budget can fit another
 *  attempt - so a retry never pushes the Lambda toward its own timeout.
 *  Extracted as a pure function so it is unit-testable without the network. */
export function shouldRetryWithinBudget(status: number, remainingMs: number): boolean {
  return isRetryableStatus(status) && remainingMs >= MIN_RETRY_HEADROOM_MS;
}

function buildDataLines(
  quote: Quote, f: Fundamentals | null, macro: MacroPoint[], c: AnalysisCriteria
): string[] {
  const macroStr = macro.map((m) => `${m.label}: ${m.value} (${m.date})`).join("; ") || "n/a";
  return [
    `TICKER: ${quote.ticker}`,
    `PRICE: ${quote.price} (prev close ${quote.previousClose}, daily ${quote.dailyChangePct}%)`,
    `52W RANGE: ${quote.low52w} - ${quote.high52w} (position ${(quote.position52w * 100).toFixed(0)}%)`,
    `SMA20: ${quote.sma20 ?? "n/a"}, SMA50: ${quote.sma50 ?? "n/a"}`,
    `FUNDAMENTALS: P/E ${f?.peRatio ?? "n/a"}, EPS ${f?.eps ?? "n/a"}, sector ${f?.sector ?? "n/a"}`,
    `MACRO: ${macroStr}`,
    `USER CRITERIA: horizon=${c.horizon ?? "n/a"}, risk=${c.riskTolerance ?? "n/a"}, goal=${c.goal ?? "n/a"}`,
  ];
}

/** Render the active prompt version. Falls back to v1 if an unknown version is
 *  configured, so a bad env value can never break the request path. */
function buildPrompt(
  quote: Quote, f: Fundamentals | null, macro: MacroPoint[], c: AnalysisCriteria
): string {
  const template = PROMPT_VERSIONS[ACTIVE_PROMPT_VERSION] ?? PROMPT_VERSIONS.v1;
  return template({ dataLines: buildDataLines(quote, f, macro, c) });
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

export async function geminiAnalysis(
  quote: Quote, f: Fundamentals | null, macro: MacroPoint[], c: AnalysisCriteria
): Promise<AnalysisResult> {
  const key = await getSecret("GEMINI_KEY", "GEMINI_KEY_PARAM");
  if (!key) throw new Error("Gemini: no API key configured");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${key}`;
  const prompt = buildPrompt(quote, f, macro, c);
  const body = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
  });

  const deadline = Date.now() + GEMINI_BUDGET_MS;
  const res = await fetchWithBudget<GeminiResponse>(url, body, deadline);
  const text = res.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini: empty response");
  const parsed = JSON.parse(stripFences(text)) as Partial<AnalysisResult>;
  const sentiment = (["bullish", "neutral", "bearish"] as Sentiment[]).includes(parsed.sentiment as Sentiment)
    ? (parsed.sentiment as Sentiment) : "neutral";

  return {
    ticker: quote.ticker,
    sentiment,
    recommendation: parsed.recommendation ?? "No recommendation produced.",
    rationale: parsed.rationale ?? "",
    keyRisks: Array.isArray(parsed.keyRisks) ? parsed.keyRisks : [],
    citedDataPoints: Array.isArray(parsed.citedDataPoints) ? parsed.citedDataPoints : [],
    engine: "gemini",
    promptVersion: ACTIVE_PROMPT_VERSION,
  };
}

// POST with a single budget-aware retry, delegating the retry decision to the
// pure shouldRetryWithinBudget(). Retries only transient statuses and only when
// the time budget has room - so we never push the Lambda toward its timeout.
async function fetchWithBudget<T>(url: string, body: string, deadline: number): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const attemptTimeout = Math.min(ATTEMPT_TIMEOUT_MS, remaining);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), attemptTimeout);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body, signal: ctrl.signal,
      });
      if (res.ok) return (await res.json()) as T;

      lastErr = new UpstreamError(res.status);
      if (!shouldRetryWithinBudget(res.status, deadline - Date.now())) throw lastErr;
      await new Promise((r) => setTimeout(r, 600)); // brief backoff before retry
    } catch (err) {
      lastErr = err;
      // Retry only transient, in-budget upstream errors; everything else stops
      // (non-transient status, aborted timeout, bad JSON, out-of-budget).
      if (!(err instanceof UpstreamError) || !shouldRetryWithinBudget(err.status, deadline - Date.now())) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Gemini request failed");
}

function stripFences(s: string): string {
  return s.replace(/```json/gi, "").replace(/```/g, "").trim();
}
