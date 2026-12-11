import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), false);
const primary = process.env.DATABASE_URL;
const test = process.env.DATABASE_TEST_URL;
if (!primary || !test || primary === test || !new URL(test).hostname.includes("-pooler."))
  throw new Error("An isolated pooled DATABASE_TEST_URL is required.");
if (!process.env.M06_CREATOR_ID) throw new Error("M06_CREATOR_ID is required.");
const direct = new URL(test);
direct.hostname = direct.hostname.replace("-pooler.", ".");

const cookieName = "__Secure-neon-auth.session_token";
const fixture = createServer((request, response) => {
  const path = new URL(request.url, "http://127.0.0.1:3213").pathname;
  response.setHeader("Content-Type", "application/json");
  if (path !== "/auth/get-session") { response.writeHead(404); response.end("{}"); return; }
  const recognized = request.headers.cookie?.split(";").some((part) => part.trim() === `${cookieName}=fixture-m06`);
  if (!recognized) { response.end("null"); return; }
  const now = new Date().toISOString();
  const id = process.env.M06_CREATOR_ID;
  response.end(JSON.stringify({
    user: { id, name: "M06 Creator", email: "m06-creator@example.test", emailVerified: true, createdAt: now, updatedAt: now, image: null },
    session: { id: `session-${id}`, userId: id, token: "local-fixture-only", expiresAt: new Date(Date.now() + 3_600_000).toISOString(), createdAt: now, updatedAt: now },
  }));
});
fixture.listen(3213, "127.0.0.1");

const app = spawn(process.execPath, ["--require", resolve("tests/helpers/m06-ipv4-fetch.cjs"), resolve("node_modules/next/dist/bin/next"), "start", "--hostname", "localhost", "--port", "3212"], {
  stdio: "inherit",
  env: {
    PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: "test", NEXT_TELEMETRY_DISABLED: "1",
    NODE_OPTIONS: "--dns-result-order=ipv4first", APP_ORIGIN: "http://localhost:3212",
    NEON_AUTH_BASE_URL: "http://127.0.0.1:3213/auth",
    NEON_AUTH_COOKIE_SECRET: "m06-local-browser-fixture-secret-32-characters",
    DATABASE_URL: direct.toString(), DATABASE_URL_POOLED: direct.toString(), TEST_DATABASE_URL: direct.toString(),
    TIEBREAK_ISOLATED_DB: "YES", TIEBREAK_DB_TARGET: "test",
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    GUEST_CREDENTIAL_SECRET: process.env.GUEST_CREDENTIAL_SECRET,
  },
});

function close() { app.kill("SIGTERM"); fixture.close(); }
process.on("SIGTERM", close);
process.on("SIGINT", close);
app.on("exit", (code) => { fixture.close(); process.exitCode = code ?? 0; });
