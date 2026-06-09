import { describe, it, expect } from "vitest";
import { getMarketState, quoteTtlSeconds } from "../src/lib/marketHours.js";

// The module uses a fixed ET = UTC-5 offset (documented trade-off, no DST).
// These cases pick UTC times that map cleanly onto that offset.
describe("getMarketState (fixed ET-5 offset)", () => {
  it("open during weekday trading hours (Wed 15:00 UTC = 10:00 ET)", () => {
    expect(getMarketState(new Date("2024-01-03T15:00:00Z"))).toBe("open");
  });
  it("closed before the open (Wed 13:00 UTC = 08:00 ET)", () => {
    expect(getMarketState(new Date("2024-01-03T13:00:00Z"))).toBe("closed");
  });
  it("closed after the close (Wed 22:00 UTC = 17:00 ET)", () => {
    expect(getMarketState(new Date("2024-01-03T22:00:00Z"))).toBe("closed");
  });
  it("weekend on Saturday", () => {
    expect(getMarketState(new Date("2024-01-06T15:00:00Z"))).toBe("weekend");
  });
});

describe("quoteTtlSeconds", () => {
  it("15s when the market is open", () => {
    expect(quoteTtlSeconds(new Date("2024-01-03T15:00:00Z"))).toBe(15);
  });
  it("1h when closed on a weekday", () => {
    expect(quoteTtlSeconds(new Date("2024-01-03T22:00:00Z"))).toBe(3600);
  });
  it("12h on a weekend", () => {
    expect(quoteTtlSeconds(new Date("2024-01-06T15:00:00Z"))).toBe(43200);
  });
});
