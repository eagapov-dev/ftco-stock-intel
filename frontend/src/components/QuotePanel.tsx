import type { Quote } from "../types.js";
import { fmtPrice, fmtPct, fmtVol, dirClass, sessionLabel } from "../format.js";
import { PriceChart } from "./PriceChart.js";
import type { Candle } from "../types.js";

export function QuotePanel({ quote, candles }: { quote: Quote; candles: Candle[] }) {
  const up = quote.dailyChange >= 0;
  const pos = Math.round(quote.position52w * 100);
  const st = quote.session?.state ?? "unknown";
  return (
    <div className="panel fade-in">
      <div className="quote-head">
        <span className="quote-ticker">{quote.ticker}</span>
        <span className="quote-price">${fmtPrice(quote.price)}</span>
        <span className={`quote-chg ${dirClass(quote.dailyChange)}`}>
          {up ? "▲" : "▼"} {fmtPrice(Math.abs(quote.dailyChange))} ({fmtPct(quote.dailyChangePct)})
        </span>
        {quote.stale && <span className="stale-flag">STALE</span>}
      </div>
      {quote.session && (
        <div className="session-line">
          <span className={`session-dot dot-${st}`} />
          {sessionLabel(st)}
          {quote.session.exchange ? ` · ${quote.session.exchange}` : ""}
          {quote.session.timezone ? ` · ${quote.session.timezone}` : ""}
        </div>
      )}

      <div style={{ marginTop: 18 }}>
        <PriceChart candles={candles} up={up} />
      </div>

      <div className="metrics">
        <div className="metric"><div className="k">Prev Close</div><div className="v">${fmtPrice(quote.previousClose)}</div></div>
        <div className="metric"><div className="k">Volume</div><div className="v">{fmtVol(quote.volume)}</div></div>
        <div className="metric"><div className="k">52W Pos</div><div className="v">{pos}%</div></div>
        <div className="metric"><div className="k">SMA 20</div><div className="v">{quote.sma20 != null ? `$${fmtPrice(quote.sma20)}` : "—"}</div></div>
        <div className="metric"><div className="k">SMA 50</div><div className="v">{quote.sma50 != null ? `$${fmtPrice(quote.sma50)}` : "—"}</div></div>
        <div className="metric"><div className="k">Source</div><div className="v" style={{ fontSize: 12 }}>{quote.source}</div></div>
      </div>

      <div className="range-bar">
        <div className="range-track">
          <div className="range-fill" style={{ width: "100%" }} />
          <div className="range-mark" style={{ left: `${pos}%` }} />
        </div>
        <div className="range-labels">
          <span>52W Low ${fmtPrice(quote.low52w)}</span>
          <span>${fmtPrice(quote.high52w)} 52W High</span>
        </div>
      </div>
    </div>
  );
}
