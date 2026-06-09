import { useState } from "react";

export interface Criteria { horizon: string; riskTolerance: string; goal: string; }

const HORIZONS = ["short", "medium", "long"];
const RISKS = ["low", "moderate", "high"];

export function CriteriaForm({ onRun, busy }: { onRun: (c: Criteria) => void; busy: boolean }) {
  const [horizon, setHorizon] = useState("long");
  const [risk, setRisk] = useState("moderate");
  const [goal, setGoal] = useState("");

  return (
    <div className="panel">
      <div className="panel-title">Investment Criteria</div>
      <div className="form-grid">
        <div className="field">
          <label>Horizon</label>
          <div className="seg">
            {HORIZONS.map((h) => (
              <button key={h} className={horizon === h ? "on" : ""} onClick={() => setHorizon(h)}>{h}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Risk Tolerance</label>
          <div className="seg">
            {RISKS.map((rr) => (
              <button key={rr} className={risk === rr ? "on" : ""} onClick={() => setRisk(rr)}>{rr}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Portfolio Goal</label>
          <input className="text" placeholder="e.g. AI infrastructure, long-term hold"
            value={goal} onChange={(e) => setGoal(e.target.value)} />
        </div>
        <button className="btn" disabled={busy} onClick={() => onRun({ horizon, riskTolerance: risk, goal })}>
          {busy ? "Analysing…" : "Run AI Analysis"}
        </button>
      </div>
    </div>
  );
}
