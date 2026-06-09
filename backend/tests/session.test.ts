import { describe, it, expect } from "vitest";
import { deriveSession } from "../src/lib/metrics.js";
import type { UpstreamMeta } from "../src/lib/types.js";

const meta = (over: Partial<UpstreamMeta> = {}): UpstreamMeta => ({
  exchangeName: "NYQ",
  fullExchangeName: "NYSE",
  exchangeTimezoneName: "America/New_York",
  gmtoffset: -14400,
  currentTradingPeriod: {
    pre: { start: 1000, end: 2000 },
    regular: { start: 2000, end: 3000 },
    post: { start: 3000, end: 4000 },
  },
  ...over,
});

describe("deriveSession", () => {
  it("reports regular when now is inside the regular window", () => {
    const s = deriveSession(meta(), 2500 * 1000);
    expect(s.state).toBe("regular");
    expect(s.exchange).toBe("NYSE");
    expect(s.timezone).toBe("America/New_York");
    expect(s.gmtOffsetSeconds).toBe(-14400);
  });

  it("reports pre / post correctly", () => {
    expect(deriveSession(meta(), 1500 * 1000).state).toBe("pre");
    expect(deriveSession(meta(), 3500 * 1000).state).toBe("post");
  });

  it("reports closed outside all windows when periods are present", () => {
    expect(deriveSession(meta(), 5000 * 1000).state).toBe("closed");
  });

  it("reports unknown when trading periods are absent (e.g. some non-US venues)", () => {
    const s = deriveSession(meta({ currentTradingPeriod: {} }), 2500 * 1000);
    expect(s.state).toBe("unknown");
    expect(s.exchange).toBe("NYSE");
  });

  it("handles null meta gracefully", () => {
    const s = deriveSession(null);
    expect(s.state).toBe("unknown");
    expect(s.exchange).toBeNull();
  });
});
