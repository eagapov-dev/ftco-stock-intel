// EventBridge-scheduled cache warm-up. Proactively refreshes popular tickers
// during market hours so user requests hit a warm cache and Alpha Vantage /
// upstream quota is spent predictably rather than per user click.

import { fetchYahooQuoteWithCandles } from "../src/services/yahoo.js";
import { setCache, keys } from "../src/services/cache.js";
import { quoteTtlSeconds, getMarketState } from "../src/lib/marketHours.js";

const POPULAR = ["AAPL", "MSFT", "TSLA", "NVDA", "GOOGL", "AMZN", "META"];
const CHART_DAYS = 130; // keep in sync with the /stocks route

export const handler = async () => {
  if (getMarketState() === "weekend") return { warmed: 0, skipped: "weekend" };
  let warmed = 0;
  for (const ticker of POPULAR) {
    try {
      // Write the SAME shape the /stocks route caches ({ quote, candles }), so a
      // warmed entry serves the chart too - not a bare quote.
      const { quote, candles } = await fetchYahooQuoteWithCandles(ticker);
      await setCache(keys.quote(ticker), { quote, candles: candles.slice(-CHART_DAYS) }, quoteTtlSeconds());
      warmed++;
    } catch (err) {
      console.warn(`[warmup] failed ${ticker}:`, err);
    }
  }
  return { warmed };
};
