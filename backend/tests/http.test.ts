import { describe, it, expect } from "vitest";
import { isRetryableStatus, isRetryableError, UpstreamError } from "../src/services/http.js";

describe("isRetryableStatus", () => {
  it("retries 429 and 5xx", () => {
    expect(isRetryableStatus(429)).toBe(true);
    expect(isRetryableStatus(500)).toBe(true);
    expect(isRetryableStatus(503)).toBe(true);
  });
  it("does not retry 4xx (except 429) or 2xx", () => {
    expect(isRetryableStatus(400)).toBe(false);
    expect(isRetryableStatus(404)).toBe(false);
    expect(isRetryableStatus(200)).toBe(false);
  });
});

describe("isRetryableError", () => {
  it("retries transient UpstreamError by status", () => {
    expect(isRetryableError(new UpstreamError(503))).toBe(true);
    expect(isRetryableError(new UpstreamError(404))).toBe(false);
  });
  it("retries transport failures (abort / network)", () => {
    expect(isRetryableError(new Error("The operation was aborted"))).toBe(true);
    expect(isRetryableError(new Error("fetch failed"))).toBe(true);
  });
  it("does not retry arbitrary errors", () => {
    expect(isRetryableError(new Error("bad json"))).toBe(false);
  });
});
