// US equity market state + cache TTL selection. The cache is a core
// requirement (Alpha Vantage free tier = 25 req/day), so TTLs track activity.

export type MarketState = "open" | "closed" | "weekend";

// Approximate ET offset. No DST/holiday table - documented as a trade-off.
const ET_OFFSET_HOURS = -5;

function nowInET(d: Date): { day: number; minutes: number } {
  const utcMinutes = d.getUTCHours() * 60 + d.getUTCMinutes();
  let etMinutes = utcMinutes + ET_OFFSET_HOURS * 60;
  let day = d.getUTCDay();
  if (etMinutes < 0) {
    etMinutes += 24 * 60;
    day = (day + 6) % 7;
  } else if (etMinutes >= 24 * 60) {
    etMinutes -= 24 * 60;
    day = (day + 1) % 7;
  }
  return { day, minutes: etMinutes };
}

export function getMarketState(now: Date = new Date()): MarketState {
  const { day, minutes } = nowInET(now);
  if (day === 0 || day === 6) return "weekend";
  const open = 9 * 60 + 30;
  const close = 16 * 60;
  return minutes >= open && minutes < close ? "open" : "closed";
}

/** Quote TTL seconds: 15s open, 1h closed, 12h weekend. */
export function quoteTtlSeconds(now: Date = new Date()): number {
  switch (getMarketState(now)) {
    case "open":
      return 15;
    case "closed":
      return 60 * 60;
    case "weekend":
      return 12 * 60 * 60;
  }
}

export const FUNDAMENTALS_TTL_SECONDS = 24 * 60 * 60;
export const MACRO_TTL_SECONDS = 12 * 60 * 60;
export const AI_TTL_SECONDS = 60 * 60;
