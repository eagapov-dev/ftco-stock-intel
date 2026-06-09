import type { AnalysisResult } from "../types.js";

export function AICard({ a }: { a: AnalysisResult }) {
  return (
    <div className={`panel ai-card ${a.sentiment} fade-in`}>
      <div className="panel-title">
        AI Analysis
        <span className={`sentiment-badge ${a.sentiment}`}>{a.sentiment}</span>
      </div>
      <div className="ai-rec">{a.recommendation}</div>
      <div className="ai-rationale">{a.rationale}</div>

      <div className="ai-section-label">Key Risks</div>
      <ul className="ai-list">
        {a.keyRisks.map((r, i) => <li key={i}>{r}</li>)}
      </ul>

      <div className="ai-section-label">Cited Data Points</div>
      <ul className="ai-list cite">
        {a.citedDataPoints.map((c, i) => <li key={i}>{c}</li>)}
      </ul>

      <div className="engine-tag">
        engine: {a.engine}{a.engine === "deterministic" ? " (AI fallback active)" : ""}
        {a.promptVersion ? ` · prompt ${a.promptVersion}` : ""}
      </div>
    </div>
  );
}
