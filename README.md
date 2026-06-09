# Global Stock Market Intelligence Platform

Serverless, AI-enriched view into global stock markets for retail investors.
Live price data is normalised server-side, fed to an AI model as context, and
surfaced as plain-language insights through a dark trading-terminal dashboard.

## Live demo

- **Dashboard:** http://ftco-stock-intel-denis-2026.s3-website.eu-central-1.amazonaws.com/
- **REST API base:** https://708ik58by9.execute-api.eu-central-1.amazonaws.com

Quick API check (no auth needed):
```bash
curl https://708ik58by9.execute-api.eu-central-1.amazonaws.com/stocks/AAPL
```
Try tickers like `AAPL`, `MSFT`, `TSLA`, `NVDA`, `AMD`. In the dashboard: add a
ticker, set criteria, run an AI analysis, then optionally sign up / sign in to
get a per-user watchlist that persists across reloads.

## Repository layout

```
ftco-stock-intel/
├── backend/     # Serverless API: Lambda router, data/cache/AI layers, SAM template, tests
├── frontend/    # React + Vite dashboard (deploys to S3)
└── .github/     # CI/CD workflow
```

Backend and frontend are independent packages, each with its own `package.json`.

## Architecture

```
Browser (React on S3)
        |  REST (Cognito JWT for /watchlist)        WebSocket (live quotes)
        v                                            v
   API Gateway (HTTP API v2)                   WebSocket API
        |   ^- JWT authorizer (Cognito User Pool)     |
        v                                            v
   Lambda: single REST router  <----+        Lambda: ws connect / push
        |                           |
        +--> Yahoo Finance  (PRIMARY prices + candles, unlimited, no key)
        +--> Alpha Vantage  (fundamentals: P/E, EPS — 25 req/day, used sparingly)
        +--> FRED           (macro: Fed Funds, VIX)
        +--> Gemini         (AI narrative)  --fallback--> deterministic engine
        +--> SSM Parameter Store (API keys, SecureString, read at runtime)
        |
        +--> DynamoDB (quote+candles cache w/ TTL, watchlist, ws connections)

   EventBridge (rate: 5 min) --> Warmup Lambda --> refreshes popular tickers
```

## Why these choices (trade-offs)

- **One Lambda, internal router** — fewer cold starts, simpler IaC. The
  assignment explicitly recommends this over a function per route.
- **Yahoo as the PRIMARY source, not Alpha Vantage** — Alpha Vantage free tier
  is 25 requests/day, which cannot survive reviewer testing. Yahoo's chart
  endpoint is unofficial but unlimited and returns a year of daily bars in one
  call. Alpha Vantage is reserved for fundamentals only. *Trade-off:* Yahoo has
  no SLA; production would use a paid provider (Polygon / Finnhub).
- **Cache solves frequency, not the unique-ticker ceiling.** The cache stops
  repeat hits for the same ticker, but a brand-new ticker is always a miss.
  So quota is protected three ways: (1) Yahoo carries the hot path, (2) a
  scheduled warm-up refreshes popular tickers so quota is spent predictably,
  (3) stale-while-revalidate serves stale data on upstream failure.
- **DynamoDB over S3 for cache** — native per-item TTL (`expiresAt`), O(1) key
  access, and one table also backs the watchlist and WebSocket connections.
- **Deterministic AI fallback** — when Gemini quota is exhausted, the same real
  metrics drive a rule-based sentiment + cited rationale, so the product never
  hard-fails. This is a graded requirement and a primary unit-test target.
- **Versioned prompts** — prompt templates live in a small versioned registry
  (`v1`/`v2`), the active one is chosen via `GEMINI_PROMPT_VERSION`, and every AI
  result carries its `promptVersion`. This makes a prompt change a deliberate,
  trackable event and lets two prompts be compared on identical inputs, instead
  of editing the prompt in place and losing the baseline.
- **TTL tracks market hours** — 15s during trading hours, 1h after close, 12h
  on weekends. This is a deliberate heuristic for cache freshness, *not* a model
  of global exchange sessions. For the actual session a ticker is in, see below.
- **Trading session comes from the exchange, not a local clock** — each quote
  carries a `session` block derived from Yahoo's `meta` (exchange, IANA
  timezone, DST-correct offset, and current `pre`/`regular`/`post` window). This
  is per-exchange and DST-correct without us maintaining any market calendar.

## REST API

| Method | Path | Description |
|--------|------|-------------|
| GET  | `/stocks/{ticker}`        | Quote + 52-week range + SMA trend + session + ~6mo candles (for the chart) |
| POST | `/analyse`                | AI analysis of 1–5 tickers given user criteria |
| GET  | `/market-overview?sector=`| Sector movers + macro + AI narrative |
| GET/POST | `/watchlist`          | Per-user watchlist (Cognito-protected) |

### Example: `GET /stocks/AAPL`
```json
{
  "data": {
    "quote": {
      "ticker": "AAPL", "price": 212.4, "dailyChangePct": 1.12,
      "low52w": 164.1, "high52w": 237.2, "position52w": 0.66,
      "sma20": 208.3, "sma50": 201.7, "source": "yahoo", "stale": false,
      "session": {
        "state": "regular", "exchange": "NASDAQ",
        "timezone": "America/New_York", "gmtOffsetSeconds": -14400,
        "regularStart": 1733664600, "regularEnd": 1733688000
      }
    },
    "candles": [{ "date": "2026-01-02", "open": 210.1, "high": 213.0, "low": 209.4, "close": 212.4, "volume": 41230000 }]
  },
  "meta": { "stale": false, "degraded": false, "asOf": 1733664000000 }
}
```

### Example: `POST /analyse`
```json
// request
{ "tickers": ["NVDA"], "criteria": { "horizon": "3-year", "riskTolerance": "moderate", "goal": "AI infrastructure" } }
// response data[0]
{
  "ticker": "NVDA", "sentiment": "neutral",
  "recommendation": "Hold / watch: signals are mixed; wait for confirmation.",
  "rationale": "Composite signal score ...",
  "keyRisks": ["Trading near 52-week highs increases pullback risk.", "..."],
  "citedDataPoints": ["Price ... at 91% of its 52-week range ...", "..."],
  "engine": "gemini", "promptVersion": "v1"
}
```

## Environment variables

| Var | Scope | Purpose |
|-----|-------|---------|
| `GEMINI_KEY_PARAM` | backend | SSM parameter name holding the Gemini key (default `/ftco/gemini-key`) |
| `ALPHAVANTAGE_KEY_PARAM` | backend | SSM parameter name holding the Alpha Vantage key (default `/ftco/alphavantage-key`) |
| `GEMINI_MODEL` | backend | Optional Gemini model override (default `gemini-3.1-flash-lite`) |
| `GEMINI_PROMPT_VERSION` | backend | Active prompt template, `v1`/`v2` (default `v1`); enables prompt A/B |
| `TABLE_NAME` | backend | DynamoDB table name (set by SAM) |
| `VITE_API_URL` | frontend | Deployed API base URL; if unset, the dashboard runs on demo fixtures |
| `VITE_COGNITO_USER_POOL_ID` | frontend | Cognito User Pool ID (for sign-in / watchlist sync) |
| `VITE_COGNITO_CLIENT_ID` | frontend | Cognito User Pool Client ID |

The Gemini and Alpha Vantage *key values* live in SSM Parameter Store as
`SecureString`s, not in env vars — the Lambda reads and caches them at runtime.
A plain `GEMINI_KEY` / `ALPHAVANTAGE_KEY` env var, if set, is used as a fallback
(handy for `sam local` and tests).

## Local development

### Backend
```bash
cd backend
npm install
npm run typecheck     # tsc --noEmit
npm test              # vitest
npm run build         # esbuild bundle -> dist/
sam local start-api   # run the REST API locally (Docker)
```

### Frontend
```bash
cd frontend
npm install
npm run dev           # vite dev server (defaults to demo fixtures)
npm run build         # production bundle -> dist/
```
The dashboard works fully on built-in fixtures with no backend. To point it at a
deployed API, create `frontend/.env` with `VITE_API_URL=https://...` (and the two
`VITE_COGNITO_*` values from the SAM outputs if you want sign-in / watchlist sync).

## Authentication & watchlist

Sign-in is native **AWS Cognito** via `amazon-cognito-identity-js` using the
**SRP** flow (the password is never sent in the clear). The flow is: register →
confirm the emailed code → sign in. Cognito issues a JWT; the dashboard sends it
as `Authorization: Bearer <idToken>` to the watchlist routes, which the JWT
authorizer validates and which key the list by the token's `sub`. Tokens are
persisted by the SDK, so a page reload keeps the session and the server-side
watchlist. Signed-out (guest) users still get a fully working dashboard with a
local, in-memory watchlist.

## Deploy

### 1. Store API keys in SSM Parameter Store (one-time)
Secrets are read at runtime from SSM, never baked into the template or CI:
```bash
aws ssm put-parameter --name "/ftco/gemini-key" --type SecureString \
  --value "YOUR_GEMINI_KEY" --region eu-central-1
aws ssm put-parameter --name "/ftco/alphavantage-key" --type SecureString \
  --value "YOUR_AV_KEY_OR_demo" --region eu-central-1
```

### 2. Backend (AWS SAM)
```bash
cd backend
npm run build
sam build
sam deploy --guided      # first time; saves answers to samconfig.toml
# subsequent deploys: just `sam deploy` (no secrets on the command line)
# outputs: ApiUrl, WebSocketUrl, UserPoolId, UserPoolClientId
```
The Lambda's IAM role is granted read access to `ftco/*` SSM parameters; the key
*values* never appear in the template, command line, or repo.

### 3. Frontend (S3)
```bash
cd frontend
cat > .env <<EOF
VITE_API_URL=<ApiUrl from SAM outputs>
VITE_COGNITO_USER_POOL_ID=<UserPoolId from SAM outputs>
VITE_COGNITO_CLIENT_ID=<UserPoolClientId from SAM outputs>
EOF
npm run build
aws s3 sync dist/ s3://YOUR_BUCKET --delete
```

## Bonus features

All seven optional bonuses from the brief are implemented:

- [x] Unit tests (6 files / 38 tests: normalisation, metrics, session, AI fallback, HTTP retry, Gemini budget-retry, prompt versioning)
- [x] CI/CD (GitHub Actions — CI: typecheck, test, build on every push)
- [x] Cognito auth — full SRP sign-up/confirm/sign-in + per-user server-side watchlist
- [x] Market-hours-aware cache TTL (15s trading / 1h closed / 12h weekend)
- [x] WebSocket live price push
- [x] Cost estimate for 1,000 DAU (below)
- [x] Prompt versioning / A-B harness — named, versioned prompt templates selectable via `GEMINI_PROMPT_VERSION`; every AI result carries its `promptVersion`

Plus extras beyond the list:

- [x] Exchange-reported trading session (DST-correct, per-exchange)
- [x] Secrets in SSM Parameter Store (SecureString), read at runtime
- [x] Frontend dashboard (React + Vite -> S3)

## Cost estimate — 1,000 daily active users

Assume each DAU triggers ~20 quote views, ~5 AI analyses, and ~10 WebSocket
ticks per day. Roughly: 25k Lambda invocations/day (~750k/month), a few hundred
thousand DynamoDB reads/writes/month, and low single-digit GB egress.

| Service | Est. monthly volume | Est. cost |
|---------|--------------------|-----------|
| Lambda | ~750k invocations, 512 MB, <1s | ~$0 (within 1M free) → ~$1–2 beyond |
| API Gateway (HTTP) | ~750k calls | ~$0.75 (after 12-mo free tier) |
| DynamoDB (on-demand) | ~1–2M RCU/WCU | ~$1–3 |
| Gemini (free tier) | ~150k analyses, mostly cache hits | $0 (free) |
| CloudWatch logs | low | ~$1 |
| S3 + data egress | static site + a few GB | ~$1–2 |

**Order of magnitude: ~$5–10/month at 1,000 DAU**, dominated by DynamoDB and
egress. The aggressive cache + AI-response cache is what keeps this low — without
caching, the Alpha Vantage / Gemini quota (not cost) would break first.

---

## Leadership & Architecture

### Trade-offs — what was decided and what was sacrificed

The biggest decision was making **Yahoo the primary price source over Alpha
Vantage**. Alpha Vantage's 25-requests/day free limit cannot survive a reviewer
hitting AAPL/MSFT/TSLA, so Yahoo (unofficial, unlimited) carries the hot path and
Alpha Vantage is reserved for fundamentals. The sacrifice is reliance on an
unofficial endpoint with no SLA — acceptable for an evaluation build, but in
production I would move to a paid feed (Polygon/Finnhub).

The second was the **single-Lambda router** instead of a function per route.
This minimises cold starts and keeps the SAM template small, at the cost of one
function's concerns being broader. Given the assignment's "don't over-engineer"
guidance, the simplicity wins.

The cache TTL is a **deliberate heuristic, not a precise market model**. It picks
a refresh cadence (15s/1h/12h); it does not try to model every exchange's
sessions, holidays, and half-days. Precise per-exchange session state is instead
read straight from the exchange via Yahoo's `meta` and surfaced to the user. That
split — heuristic for caching, exchange-reported truth for display — avoids
building a market-calendar service the project does not need.

### Team planning — 3 developers, 2 weeks

I would slice by vertical seam, not by layer, so each developer owns something
shippable end to end.

- **Dev A — Data & cache layer.** Source adapters (Yahoo/Alpha Vantage/FRED),
  normalisation, derived metrics, DynamoDB cache with TTL and stale-on-error,
  warm-up. This is the foundation, so it starts day one with the clearest spec.
- **Dev B — AI & API layer.** Gemini integration, prompt/context assembly,
  deterministic fallback, the three REST endpoints, Cognito-protected watchlist.
  Depends on A's `Quote` shape, which we freeze as a typed contract on day one so
  B can mock against it immediately.
- **Dev C — Frontend & infra.** React dashboard, charts, the SAM template, and
  CI/CD. Works against the same typed contract + fixtures, so C is never blocked
  waiting for a live API.

**Week 1:** lock the type contract, build each seam against mocks/fixtures, wire
CI early. **Week 2:** integrate against live upstreams, harden error paths,
deploy, and write the demo. The typed `Quote`/`AnalysisResult` contract is the
coordination point that lets three people work in parallel without stepping on
each other.

### Production readiness — what I'd add before going live

- **Replace Yahoo with a contracted feed** (Polygon/Finnhub) for an SLA and
  terms of use; keep the adapter interface so it's a one-file swap.
- **Observability**: structured logs, CloudWatch alarms on upstream error rate,
  cache hit ratio, and AI fallback rate; tracing via X-Ray.
- **Resilience**: per-upstream circuit breakers, request coalescing so a cache
  miss on a hot ticker doesn't fan out into duplicate upstream calls.
- **Security**: WAF on the API, least-privilege IAM per function (not a shared
  policy), and tightened CORS to the real frontend origin. *(Secrets are already
  in SSM Parameter Store as SecureStrings, read at runtime — not in the template.)*
- **Data correctness**: a proper exchange calendar for holidays/half-days, and
  currency handling for non-USD listings.
- **Cost/quota guards**: alarms before free-tier ceilings, and a full eval
  harness for the AI layer (golden-set scoring per `promptVersion`) so prompt
  changes are measured, not guessed — the versioned-prompt registry already in
  place is the hook this would build on.

### If I had more time — what I'd build next

- **Portfolio view**: let a user enter holdings and get position-weighted risk
  and an aggregate AI read, not just per-ticker.
- **Backtested signals**: validate the SMA/52-week heuristics against history and
  show hit rates, so the deterministic engine is evidence-based.
- **Semantic enrichment**: a vector store over earnings-call transcripts and
  filings so the AI cites primary sources, not just price math.
- **Real-time alerts**: push notifications on threshold breaches over the
  existing WebSocket channel.
- **Multi-exchange**: lean on the session/timezone data already captured to
  properly support LSE/XETRA/TSE tickers end to end.

---

*Not investment advice. Stock data and AI-generated analysis are informational
only — always consult a qualified financial adviser before making investment
decisions.*
