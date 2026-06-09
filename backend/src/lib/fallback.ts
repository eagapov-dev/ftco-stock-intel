// Deterministic, rule-based analysis used when the AI model is unavailable or
// its quota is exhausted. Reasons over the SAME real metrics fed to the model,
// so the product degrades gracefully. Required capability + primary test target.

import type {
  AnalysisCriteria,
  AnalysisResult,
  Fundamentals,
  MacroPoint,
  Quote,
  Sentiment,
} from "./types.js";

interface Signal {
  label: string;
  score: number; // -1 bearish .. +1 bullish
}

export function deterministicAnalysis(
  quote: Quote,
  fundamentals: Fundamentals | null,
  macro: MacroPoint[],
  criteria: AnalysisCriteria
): AnalysisResult {
  const signals: Signal[] = [];
  const cited: string[] = [];

  // 1. 52-week positioning.
  if (quote.position52w >= 0.85) {
    signals.push({ label: "near 52-week high", score: -0.3 });
    cited.push(
      `Price ${quote.price} sits at ${(quote.position52w * 100).toFixed(0)}% of its 52-week range (${quote.low52w}-${quote.high52w}), limiting upside.`
    );
  } else if (quote.position52w <= 0.2) {
    signals.push({ label: "near 52-week low", score: 0.25 });
    cited.push(
      `Price ${quote.price} is near the 52-week low (${quote.low52w}), a potential value entry.`
    );
  } else {
    cited.push(
      `Price ${quote.price} is mid-range within its 52-week band (${quote.low52w}-${quote.high52w}).`
    );
  }

  // 2. Trend via SMA crossover.
  if (quote.sma20 != null && quote.sma50 != null) {
    if (quote.sma20 > quote.sma50) {
      signals.push({ label: "uptrend (SMA20>SMA50)", score: 0.3 });
      cited.push(`Short-term trend up: SMA20 (${quote.sma20}) above SMA50 (${quote.sma50}).`);
    } else if (quote.sma20 < quote.sma50) {
      signals.push({ label: "downtrend (SMA20<SMA50)", score: -0.3 });
      cited.push(`Short-term trend down: SMA20 (${quote.sma20}) below SMA50 (${quote.sma50}).`);
    } else {
      // Equal averages are not a directional signal.
      cited.push(`Short-term trend flat: SMA20 equals SMA50 (${quote.sma20}).`);
    }
  }

  // 3. Daily momentum.
  if (Math.abs(quote.dailyChangePct) >= 3) {
    const dir = quote.dailyChangePct > 0 ? 0.1 : -0.1;
    signals.push({
      label: quote.dailyChangePct > 0 ? "strong up day" : "sharp down day",
      score: dir,
    });
    cited.push(`Today's move is ${quote.dailyChangePct}%, elevated volatility.`);
  }

  // 4. Valuation via P/E.
  if (fundamentals?.peRatio != null) {
    if (fundamentals.peRatio > 40) {
      signals.push({ label: "rich valuation", score: -0.25 });
      cited.push(`P/E of ${fundamentals.peRatio} is high, implying elevated growth expectations.`);
    } else if (fundamentals.peRatio > 0 && fundamentals.peRatio < 15) {
      signals.push({ label: "modest valuation", score: 0.2 });
      cited.push(`P/E of ${fundamentals.peRatio} is relatively modest.`);
    } else {
      cited.push(`P/E of ${fundamentals.peRatio} is within a typical range.`);
    }
  }

  // 5. Macro backdrop (rates).
  const fedFunds = macro.find((m) => m.seriesId === "FEDFUNDS");
  if (fedFunds) {
    if (fedFunds.value >= 4.5) {
      signals.push({ label: "restrictive rates", score: -0.15 });
      cited.push(`Fed Funds Rate at ${fedFunds.value}% is restrictive, a headwind for valuations.`);
    } else if (fedFunds.value <= 2) {
      signals.push({ label: "accommodative rates", score: 0.1 });
      cited.push(`Fed Funds Rate at ${fedFunds.value}% is supportive.`);
    }
  }

  const risk = (criteria.riskTolerance ?? "moderate").toLowerCase();
  const total = signals.reduce((acc, s) => acc + s.score, 0);
  const sentiment = toSentiment(total);
  const keyRisks = buildRisks(quote, fundamentals, fedFunds?.value ?? null);
  const horizon = criteria.horizon ?? "unspecified horizon";
  const goal = criteria.goal ? ` Goal noted: ${criteria.goal}.` : "";

  return {
    ticker: quote.ticker,
    sentiment,
    recommendation: recommend(sentiment, risk, horizon),
    rationale:
      `Composite signal score ${total.toFixed(2)} across ${signals.length} factors ` +
      `(${signals.map((s) => s.label).join(", ") || "no strong signals"}). ` +
      `Assessed for a ${horizon} view with ${risk} risk tolerance.${goal}`,
    keyRisks,
    citedDataPoints: cited,
    engine: "deterministic",
  };
}

function toSentiment(score: number): Sentiment {
  if (score >= 0.25) return "bullish";
  if (score <= -0.25) return "bearish";
  return "neutral";
}

function recommend(s: Sentiment, risk: string, horizon: string): string {
  const map: Record<Sentiment, string> = {
    bullish: `Constructive: data supports accumulating on a ${horizon} basis.`,
    neutral: `Hold / watch: signals are mixed; wait for confirmation.`,
    bearish: `Cautious: data favours waiting or trimming exposure.`,
  };
  let base = map[s];
  if (risk.includes("low") && s === "bullish") base += " Given low risk tolerance, consider phased entry.";
  if (risk.includes("high") && s === "bearish") base += " High risk tolerance may tolerate volatility, but size carefully.";
  return base;
}

function buildRisks(quote: Quote, f: Fundamentals | null, fedFunds: number | null): string[] {
  const risks: string[] = [];
  if (quote.position52w >= 0.85) risks.push("Trading near 52-week highs increases pullback risk.");
  if (f?.peRatio != null && f.peRatio > 40) risks.push("Elevated P/E leaves little room for earnings disappointment.");
  if (fedFunds != null && fedFunds >= 4.5) risks.push("Restrictive monetary policy pressures growth multiples.");
  if (quote.stale) risks.push("Underlying quote is stale; verify against a live source.");
  if (risks.length === 0) risks.push("No acute risks flagged by available data; monitor earnings.");
  return risks;
}
