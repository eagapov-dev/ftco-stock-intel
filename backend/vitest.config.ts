import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Only our source tests; never the SAM build output (.aws-sam) or deps.
    include: ["tests/**/*.test.ts"],
    exclude: ["node_modules/**", ".aws-sam/**", "dist/**"],
  },
});
