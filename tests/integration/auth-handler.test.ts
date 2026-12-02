import { beforeEach, expect, it, vi } from "vitest";
const upstream = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({ getAuth: () => ({ handler: () => ({ GET: upstream, POST: upstream }) }) }));
import { handleAuth } from "@/lib/auth/handler";
const origin = "http://localhost:3000";
/** Synthetic request boundary; never reaches an actual provider. */
function request(path: string, body: unknown, requestOrigin: string | null = origin) {
  return handleAuth(new Request(`${origin}/api/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(requestOrigin ? { Origin: requestOrigin } : {}) }, body: JSON.stringify(body) }), { params: Promise.resolve({ path: path.split("/") }) });
}
beforeEach(() => { vi.stubEnv("APP_ORIGIN", origin); upstream.mockResolvedValue(Response.json({ success: true })); });
it.each([null, "null", "https://evil.test"])("rejects untrusted/missing Origin %s", async (value) => {
  expect((await request("sign-out", {}, value)).status).toBe(403); expect(upstream).not.toHaveBeenCalled();
});
it("rejects invalid inputs before provider calls", async () => {
  expect((await request("sign-up/email", { email: "bad" })).status).toBe(400); expect(upstream).not.toHaveBeenCalled();
});
it("does not expose unrelated managed capabilities", async () => {
  expect((await request("admin/create-user", {})).status).toBe(404);
});
it("preserves provider cookie flags and no-store on sign-out", async () => {
  upstream.mockResolvedValue(new Response("{}", { headers: { "Set-Cookie": "__Secure-neon-auth.session_token=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0" } }));
  const response = await request("sign-out", {});
  expect(response.status).toBe(200); expect(response.headers.get("set-cookie")).toContain("HttpOnly; Secure; SameSite=Lax"); expect(response.headers.get("cache-control")).toBe("private, no-store");
});
it("sanitizes upstream errors", async () => {
  upstream.mockResolvedValue(Response.json({ message: "password=private internal stack", code: "INTERNAL" }, { status: 500 }));
  const response = await request("sign-out", {});
  expect(response.status).toBe(503); expect(await response.text()).not.toContain("private internal");
});
it("does not report failed sign-out as successful", async () => {
  upstream.mockResolvedValue(Response.json({ message: "no" }, { status: 401 }));
  expect((await request("sign-out", {})).status).toBe(401);
});
it("rejects oversized bodies even without Content-Length", async () => {
  expect((await request("sign-in/email", { email: "a@example.test", password: "x".repeat(33000) })).status).toBe(413);
  expect(upstream).not.toHaveBeenCalled();
});
it("rejects malformed JSON without forwarding it", async () => {
  const response = await handleAuth(new Request(`${origin}/api/auth/sign-out`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: "{" }), { params: Promise.resolve({ path: ["sign-out"] }) });
  expect(response.status).toBe(400); expect(upstream).not.toHaveBeenCalled();
});
