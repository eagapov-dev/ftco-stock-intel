import type { Quote } from "../types.js";
import { fmtPrice, fmtPct, dirClass } from "../format.js";

export function CompareTable({ quotes, onPick, active }: { quotes: Quote[]; onPick: (t: string) => void; active: string }) {
  if (quotes.length === 0) return null;
  return (
    <div className="panel">
      <div className="panel-title">Watchlist Comparison</div>
      <table className="cmp">
        <thead>
          <tr><th>Ticker</th><th>Price</th><th>Chg%</th><th>52W</th><th>P/E·SMA</th></tr>
        </thead>
        <tbody>
          {quotes.map((q) => (
            <tr key={q.ticker} onClick={() => onPick(q.ticker)} style={active === q.ticker ? { background: "var(--panel-2)" } : undefined}>
              <td className="tk">{q.ticker}</td>
              <td>${fmtPrice(q.price)}</td>
              <td className={dirClass(q.dailyChangePct)}>{fmtPct(q.dailyChangePct)}</td>
              <td>{Math.round(q.position52w * 100)}%</td>
              <td>{q.sma20 != null ? `$${fmtPrice(q.sma20)}` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
