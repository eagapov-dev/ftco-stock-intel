import { describe, it, expect } from "vitest";
import { shouldRetryWithinBudget, PROMPT_VERSIONS, ACTIVE_PROMPT_VERSION } from "../src/services/gemini.js";

describe("shouldRetryWithinBudget", () => {
  it("retries a transient status when the budget has headroom (>=9s)", () => {
    expect(shouldRetryWithinBudget(503, 12000)).toBe(true);
    expect(shouldRetryWithinBudget(429, 9000)).toBe(true);
  });
  it("does NOT retry when budget is too low (protects the Lambda timeout)", () => {
    expect(shouldRetryWithinBudget(503, 8000)).toBe(false);
    expect(shouldRetryWithinBudget(503, 0)).toBe(false);
  });
  it("does NOT retry non-transient statuses even with full budget", () => {
    expect(shouldRetryWithinBudget(404, 20000)).toBe(false);
    expect(shouldRetryWithinBudget(400, 20000)).toBe(false);
  });
});

describe("prompt versioning", () => {
  const dataLines = ["TICKER: AAPL", "PRICE: 212.4 (prev close 210, daily 1.1%)"];

  it("exposes named prompt versions and a valid active version", () => {
    expect(Object.keys(PROMPT_VERSIONS).length).toBeGreaterThanOrEqual(2);
    expect(PROMPT_VERSIONS[ACTIVE_PROMPT_VERSION]).toBeTypeOf("function");
  });

  it("renders the data lines into every version (data-grounded prompt)", () => {
    for (const render of Object.values(PROMPT_VERSIONS)) {
      const prompt = render({ dataLines });
      expect(prompt).toContain("TICKER: AAPL");
      expect(prompt).toContain("STRICT JSON");
    }
  });

  it("produces distinct templates per version (so A/B is meaningful)", () => {
    const v1 = PROMPT_VERSIONS.v1({ dataLines });
    const v2 = PROMPT_VERSIONS.v2({ dataLines });
    expect(v1).not.toEqual(v2);
  });
});
