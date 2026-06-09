import type { MacroPoint } from "../types.js";

export function MacroStrip({ macro }: { macro: MacroPoint[] }) {
  if (!macro.length) return null;
  return (
    <div className="macro-strip">
      {macro.map((m) => (
        <span key={m.seriesId}>{m.label}: <span className="mv">{m.value}{m.seriesId === "FEDFUNDS" ? "%" : ""}</span> <span style={{ color: "var(--txt-faint)" }}>({m.date})</span></span>
      ))}
    </div>
  );
}
