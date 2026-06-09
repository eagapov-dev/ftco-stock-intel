export const fmtPrice = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
export const fmtVol = (n: number) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n.toLocaleString("en-US");
export const dirClass = (n: number) => (n > 0 ? "up" : n < 0 ? "down" : "flat");
export function sessionLabel(state: string): string {
  switch (state) {
    case "regular": return "Market open";
    case "pre": return "Pre-market";
    case "post": return "After hours";
    case "closed": return "Market closed";
    default: return "Session unknown";
  }
}
