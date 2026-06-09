import { useEffect, useState, useCallback, useRef } from "react";
import { getStock, postAnalyse, getWatchlist, saveWatchlist, USING_FIXTURES } from "./api.js";
import { fixtureMacro } from "./fixtures.js";
import { getCurrentUser, signOut, type AuthUser } from "./auth.js";
import type { AnalysisResult, Candle, MacroPoint, Quote } from "./types.js";
import { QuotePanel } from "./components/QuotePanel.js";
import { AICard } from "./components/AICard.js";
import { CriteriaForm, type Criteria } from "./components/CriteriaForm.js";
import { CompareTable } from "./components/CompareTable.js";
import { MacroStrip } from "./components/MacroStrip.js";
import { AuthPanel } from "./components/AuthPanel.js";

const DEFAULT_WATCH = ["AAPL", "MSFT", "NVDA", "TSLA", "GOOGL"];

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [watch, setWatch] = useState<string[]>(DEFAULT_WATCH);
  const [active, setActive] = useState("AAPL");
  const [input, setInput] = useState("");
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [candles, setCandles] = useState<Record<string, Candle[]>>({});
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [macro, setMacro] = useState<MacroPoint[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const hydrated = useRef(false);

  // Restore a Cognito session on load; if signed in, pull the server watchlist.
  // The `hydrated` ref guards the save effect from firing during this initial load.
  useEffect(() => {
    (async () => {
      const u = await getCurrentUser();
      if (u) {
        setUser(u);
        try {
          const remote = await getWatchlist(u.idToken);
          if (remote.length > 0) { setWatch(remote); setActive(remote[0]); }
        } catch { /* keep defaults if the server list can't be read */ }
      }
      hydrated.current = true;
    })();
  }, []);

  // Persistence is explicit: we save only when a signed-in user changes the
  // list themselves (add/remove), never as a side effect of logging in. This
  // avoids the race where login would otherwise overwrite the saved list with
  // the post-logout defaults.
  const persist = useCallback((next: string[]) => {
    if (!user) return;
    void saveWatchlist(user.idToken, next).catch(() => { /* non-fatal */ });
  }, [user]);

  const loadStock = useCallback(async (ticker: string): Promise<boolean> => {
    setLoading(true); setErr(null);
    try {
      const { quote, candles: cs } = await getStock(ticker);
      setQuotes((p) => ({ ...p, [ticker]: quote }));
      setCandles((p) => ({ ...p, [ticker]: cs }));
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load");
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  // Load active ticker + prefetch the rest of the watchlist for the table.
  useEffect(() => { void loadStock(active); }, [active, loadStock]);
  useEffect(() => {
    watch.filter((t) => !quotes[t]).forEach((t) => { void loadStock(t); });
    if (USING_FIXTURES) setMacro(fixtureMacro());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch]);

  async function addTicker() {
    const t = input.toUpperCase().trim();
    if (!t || !/^[A-Z.\-]{1,10}$/.test(t)) return;
    if (watch.includes(t)) { setActive(t); setInput(""); setAnalysis(null); return; }
    // Load first; only add to the watchlist if the ticker actually resolves.
    // An unknown ticker (backend 404) shows an error and is NOT added to chips.
    const loaded = await loadStock(t);
    if (!loaded) return;
    const next = [...watch, t];
    setWatch(next);
    persist(next);
    setActive(t); setInput(""); setAnalysis(null);
  }
  function removeTicker(t: string) {
    const next = watch.filter((x) => x !== t);
    setWatch(next);
    persist(next);
    // Drop the removed ticker's cached data so nothing stale lingers.
    setQuotes((p) => { const c = { ...p }; delete c[t]; return c; });
    setCandles((p) => { const c = { ...p }; delete c[t]; return c; });
    if (active === t) {
      // Move to the next available ticker, or clear the view entirely when the
      // last one is removed (no chips -> no quote panel / chart).
      setActive(next[0] ?? "");
      setAnalysis(null);
    }
  }
  async function runAnalysis(c: Criteria) {
    setAnalysing(true); setErr(null);
    try {
      const { results } = await postAnalyse({ tickers: [active], criteria: c });
      setAnalysis(results[0] ?? null);
      if (USING_FIXTURES) setMacro(fixtureMacro());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      setAnalysing(false);
    }
  }

  function onAuth(u: AuthUser) {
    setUser(u);
    setShowAuth(false);
    (async () => {
      try {
        const remote = await getWatchlist(u.idToken);
        if (remote.length > 0) { setWatch(remote); setActive(remote[0]); }
      } catch { /* ignore */ }
    })();
  }
  function logout() {
    signOut();
    setUser(null);
    setWatch(DEFAULT_WATCH);
    setActive(DEFAULT_WATCH[0]);
  }

  const q = quotes[active];
  const watchQuotes = watch.map((t) => quotes[t]).filter(Boolean) as Quote[];

  return (
    <div className="app">
      <header className="masthead">
        <div className="brand">
          <h1>FTCO·INTEL</h1>
          <span className="tag">Market Intelligence</span>
        </div>
        <div className="masthead-right">
          <span className={`mode-pill ${USING_FIXTURES ? "" : "live"}`}>
            {USING_FIXTURES ? "DEMO · fixtures" : "LIVE · API"}
          </span>
          {!USING_FIXTURES && (
            user ? (
              <span className="auth-status">
                {user.email}
                <button className="btn ghost auth-btn" onClick={logout}>Sign out</button>
              </span>
            ) : (
              <button className="btn ghost auth-btn" onClick={() => setShowAuth((s) => !s)}>Sign in</button>
            )
          )}
        </div>
      </header>

      {showAuth && !user && (
        <div className="auth-overlay" onClick={() => setShowAuth(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <AuthPanel onAuth={onAuth} />
          </div>
        </div>
      )}

      <div className="search-row">
        <input className="search-input" placeholder="Add ticker — e.g. AMZN" value={input}
          onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addTicker()} />
        <button className="btn" onClick={addTicker}>Add</button>
      </div>

      <div className="chips">
        {watch.map((t) => (
          <span key={t} className={`chip ${active === t ? "active" : ""}`} onClick={() => { setActive(t); setAnalysis(null); }}>
            {t}<span className="x" onClick={(e) => { e.stopPropagation(); removeTicker(t); }}>×</span>
          </span>
        ))}
        {user && <span className="synced-tag">· synced</span>}
      </div>

      {err && <div className="empty" style={{ color: "var(--bear)" }}>{err}</div>}

      <div className="grid">
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {watch.length === 0 || !active ? (
            <div className="panel empty">No tickers in your watchlist. Add one above to see quotes and a price chart.</div>
          ) : loading && !q ? (
            <div className="panel loading"><div className="spinner" /></div>
          ) : q ? (
            <QuotePanel quote={q} candles={candles[active] ?? []} />
          ) : (
            <div className="panel empty">No data</div>
          )}
          <CompareTable quotes={watchQuotes} onPick={(t) => { setActive(t); setAnalysis(null); }} active={active} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <CriteriaForm onRun={runAnalysis} busy={analysing} />
          {!active ? (
            <div className="panel empty">Select or add a ticker to run an AI analysis.</div>
          ) : analysing ? (
            <div className="panel loading"><div className="spinner" /><div style={{ marginTop: 12 }}>Feeding market data to the model…</div></div>
          ) : analysis ? (
            <AICard a={analysis} />
          ) : (
            <div className="panel empty">Set your criteria and run an AI analysis on {active}.</div>
          )}
        </div>
      </div>

      <MacroStrip macro={macro} />

      <div className="footer">
        Data: Yahoo Finance (prices), Alpha Vantage (fundamentals), FRED (macro). AI: Google Gemini with deterministic fallback.<br />
        Not investment advice. Stock data and AI-generated analysis are informational only — consult a qualified financial adviser.
      </div>
    </div>
  );
}
