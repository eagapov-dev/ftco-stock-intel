import { useState } from "react";
import { signUp, confirmSignUp, signIn, type AuthUser } from "../auth.js";

type Mode = "signin" | "signup" | "confirm";

export function AuthPanel({ onAuth }: { onAuth: (u: AuthUser) => void }) {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function fail(e: unknown) { setErr(e instanceof Error ? e.message : "Something went wrong"); }

  async function handleSignUp() {
    setBusy(true); setErr(null);
    try {
      await signUp(email, password);
      setNotice("We emailed you a confirmation code.");
      setMode("confirm");
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function handleConfirm() {
    setBusy(true); setErr(null);
    try {
      await confirmSignUp(email, code);
      setNotice("Email confirmed — you can sign in now.");
      setMode("signin");
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function handleSignIn() {
    setBusy(true); setErr(null);
    try { onAuth(await signIn(email, password)); }
    catch (e) { fail(e); } finally { setBusy(false); }
  }

  const switchTo = (m: Mode) => { setMode(m); setErr(null); setNotice(null); };

  // Enter submits the form for the current mode.
  function onKey(e: React.KeyboardEvent) {
    if (e.key !== "Enter" || busy) return;
    if (mode === "signin") void handleSignIn();
    else if (mode === "signup") void handleSignUp();
    else void handleConfirm();
  }

  return (
    <div className="auth-card" onKeyDown={onKey}>
      <div className="auth-brand">
        <span className="auth-logo">FTCO·INTEL</span>
        <span className="auth-sub">Market Intelligence</span>
      </div>

      {mode !== "confirm" && (
        <div className="auth-tabs">
          <button className={`auth-tab ${mode === "signin" ? "on" : ""}`} onClick={() => switchTo("signin")}>Sign in</button>
          <button className={`auth-tab ${mode === "signup" ? "on" : ""}`} onClick={() => switchTo("signup")}>Create account</button>
        </div>
      )}
      {mode === "confirm" && <div className="auth-confirm-title">Confirm your email</div>}

      {notice && <div className="auth-notice">{notice}</div>}
      {err && <div className="auth-error">{err}</div>}

      {mode !== "confirm" ? (
        <div className="auth-fields">
          <label className="auth-label">
            Email
            <input className="auth-input" type="email" placeholder="you@example.com" value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoFocus />
          </label>
          <label className="auth-label">
            Password
            <div className="auth-pw-wrap">
              <input className="auth-input" type={showPw ? "text" : "password"} placeholder="At least 8 characters"
                value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "signin" ? "current-password" : "new-password"} />
              <button type="button" className="auth-pw-toggle" onClick={() => setShowPw((s) => !s)} tabIndex={-1}>
                {showPw ? "hide" : "show"}
              </button>
            </div>
          </label>
        </div>
      ) : (
        <div className="auth-fields">
          <label className="auth-label">
            Confirmation code
            <input className="auth-input" placeholder="6-digit code" value={code}
              onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoFocus />
          </label>
          <div className="auth-hint">Sent to {email || "your email"}.</div>
        </div>
      )}

      <div className="auth-actions">
        {mode === "signin" && (
          <button className="btn auth-submit" disabled={busy} onClick={handleSignIn}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        )}
        {mode === "signup" && (
          <button className="btn auth-submit" disabled={busy} onClick={handleSignUp}>
            {busy ? "Creating…" : "Create account"}
          </button>
        )}
        {mode === "confirm" && (
          <button className="btn auth-submit" disabled={busy} onClick={handleConfirm}>
            {busy ? "Confirming…" : "Confirm"}
          </button>
        )}
      </div>

      <div className="auth-foot">Secured by AWS Cognito · SRP</div>
    </div>
  );
}
