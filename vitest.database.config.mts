import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: {
    "@": fileURLToPath(new URL("./", import.meta.url)),
    "server-only": fileURLToPath(new URL("./tests/helpers/server-only.ts", import.meta.url)),
  } },
  test: {
    environment: "node",
    include: ["tests/database/**/*.test.ts"],
    maxWorkers: 1,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
