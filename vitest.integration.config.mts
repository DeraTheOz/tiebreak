import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// SDK/framework tests mock transport; no env files, database or real provider access.
export default defineConfig({
  resolve: { alias: {
    "@": fileURLToPath(new URL("./", import.meta.url)),
    "server-only": fileURLToPath(new URL("./tests/helpers/server-only.ts", import.meta.url)),
  } },
  ssr: { noExternal: ["@neon/auth"] },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    maxWorkers: 2,
    clearMocks: true,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
  },
});
