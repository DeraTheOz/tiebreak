import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import queryPlugin from "@tanstack/eslint-plugin-query";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...queryPlugin.configs["flat/recommended"],
  {
    files: ["components/**/*.{ts,tsx}", "lib/query/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["server-only", "@/lib/auth/**", "@/lib/db/**", "@/lib/env/**", "**/services/**", "**/repositories/**"],
          message: "Keep shared UI and client query infrastructure independent of server-only data access.",
        }],
      }],
    },
  },
  {
    files: ["features/*/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["@/lib/auth/**", "@neon/auth/**", "@tanstack/react-query", "react-hook-form", "@hookform/resolvers/**", "**/mutations/**", "**/queries/**", "**/actions/**", "**/services/**", "**/repositories/**", "server-only"],
          message: "Presentation components consume feature hooks; keep operations and server guards in their owning layers.",
        }],
      }],
    },
  },
  {
    files: ["features/*/hooks/**/*.{ts,tsx}", "features/*/mutations/**/*.{ts,tsx}", "features/*/queries/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["server-only", "**/services/**", "**/repositories/**", "@/lib/db/**", "@/lib/auth/server", "@/lib/auth/session", "@/lib/auth/handler", "next/headers"],
          message: "Client workflows and operations must not import server implementations.",
        }],
      }],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
