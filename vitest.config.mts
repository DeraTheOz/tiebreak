import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Node-only unit suite: no Next env loading, provider calls, or database fixtures.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    maxWorkers: 2,
    clearMocks: true,
    restoreMocks: true,
  },
});
