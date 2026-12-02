// Local protocol fixture only. Never imported by application or connected to Neon.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const cookieName = '__Secure-neon-auth.session_token';
const sessions = new Map();
const revoked = new Set();
const fixture = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1:3211');
  const path = url.pathname.replace('/auth/', '');
  const token = request.headers.cookie?.split(';').map(v => v.trim()).find(v => v.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  const userFor = (id, verified = true) => ({ id, name: id === 'creator-b' ? 'Blair' : 'Alex', email: `${id}@example.test`, emailVerified: verified, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), image: null });
  const sessionFor = (id, verified = true) => ({ user: userFor(id, verified), session: { id: `session-${id}`, userId: id, token: 'synthetic-only', expiresAt: new Date(Date.now() + 3600000).toISOString(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } });
  const json = (body, status = 200) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(body)); };
  const setSession = (id = 'creator-a') => { const t = `fixture-${id}-${Date.now()}`; sessions.set(t, sessionFor(id)); response.setHeader('Set-Cookie', `${cookieName}=${t}; Path=/; HttpOnly; Secure; SameSite=Lax`); return sessions.get(t); };
  if (path === 'get-session') {
    if (revoked.has(token)) return json(null);
    if (token === 'fixture-unavailable') return json({ message: 'private upstream exception' }, 503);
    if (token === 'fixture-unverified') return json(sessionFor('unverified', false));
    if (token === 'fixture-expired') return json({ ...sessionFor('expired'), session: { ...sessionFor('expired').session, expiresAt: '2000-01-01T00:00:00.000Z' } });
    if (token === 'fixture-creator-a' || token === 'fixture-creator-b') return json(sessionFor(token.slice(8)));
    return json(sessions.get(token) ?? null);
  }
  let text = ''; for await (const chunk of request) text += chunk;
  let body; try { body = JSON.parse(text || '{}'); } catch { return json({}, 400); }
  if (path === 'sign-up/email') return json({ user: userFor('new-user', false), token: null });
  if (path === 'sign-in/email') {
    if (body.password !== 'fixture-password') return json({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'sensitive upstream account detail' }, 401);
    return json(setSession(body.email === 'blair@example.test' ? 'creator-b' : 'creator-a'));
  }
  if (path === 'email-otp/send-verification-otp') return json({ status: true });
  if (path === 'email-otp/verify-email') {
    if (body.email !== 'alex@example.test' || body.otp !== '123456') return json({ code: 'INVALID_OTP', message: 'private detail' }, 400);
    setSession(); return json({ status: true });
  }
  if (path === 'email-otp/reset-password') return body.otp === 'fixture-valid' ? json({ status: true }) : json({ code: 'INVALID_OTP' }, 400);
  if (path === 'sign-out') { revoked.add(token); response.setHeader('Set-Cookie', `${cookieName}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`); return json({ success: true }); }
  if (path === 'sign-in/social') return json({ code: 'FIXTURE_NO_OAUTH', message: 'OAuth requires real provider testing' }, 400);
  json({}, 404);
});
fixture.listen(3211, '127.0.0.1');
// NODE_ENV=test prevents Next from reading .env.local. No development/production credentials inherited.
const app = spawn(process.execPath, [resolve('node_modules/next/dist/bin/next'), 'start', '--hostname', 'localhost', '--port', '3210'], {
  stdio: 'inherit', env: { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'test', NEXT_TELEMETRY_DISABLED: '1', APP_ORIGIN: 'http://localhost:3210', NEON_AUTH_BASE_URL: 'http://127.0.0.1:3211/auth', NEON_AUTH_COOKIE_SECRET: 'synthetic-browser-test-secret-at-least-32-characters', DATABASE_URL: '', DATABASE_URL_POOLED: '', NEON_API_KEY: '', NEON_PROJECT_ID: '', NEON_BRANCH_ID: '', GOOGLE_CLIENT_ID: '', GOOGLE_SECRET: '' }
});
function close() { app.kill('SIGTERM'); fixture.close(); }
process.on('SIGTERM', close); process.on('SIGINT', close);
app.on('exit', code => { fixture.close(); process.exitCode = code ?? 0; });
