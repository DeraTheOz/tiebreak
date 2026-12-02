# Tiebreak

Make the decision together. A group polling application with account-free voting.

The foundation and Milestone 02 authentication implementation are present. Auth uses
Neon Managed Better Auth; build/browser and real-provider verification gates are
recorded in docs/TASKS.md. Polling, domain database integration and the full landing
experience remain future milestones.

## Local development

Use Node **24.15.0** (`.nvmrc`) and npm **12.2.3** with the committed npm lockfile.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The public placeholder works without credentials.
For authentication, configure APP_ORIGIN, NEON_AUTH_BASE_URL and
NEON_AUTH_COOKIE_SECRET using `.env.example` and docs/PROJECT_SETUP.md; preserve
any existing `.env.local`. Never commit env files, including `.env.example`, or expose secrets through `NEXT_PUBLIC_*`.

```sh
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run build
npx playwright install chromium
npm run test:e2e
npm start
```

`test:unit:watch` runs Vitest interactively. Unit tests use synthetic fixtures and
never load Next environment files. Integration tests mock provider transport; browser
tests use a loopback fixture and require a successful build. Neither proves real
Google/email flows. See docs/TESTING_STRATEGY.md for the dedicated-provider checklist. Existing `db:*`
and `generate:icons` scripts are pre-existing setup and are not configured by M01.

## Structure

- `app/`: thin Server Component routes/layout, metadata and global design tokens.
- `components/ui/`: domain-independent Card, Button and TextField primitives.
- `features/auth/`: authentication forms, shared schemas and safe redirect/error helpers.
- `lib/auth/`: managed SDK, verified-session guard and HTTP policy.
- `proxy.ts`: SDK OAuth callback exchange only.
- `lib/query/`: client cache provider and isolated QueryClient factory.
- `tests/`: unit checks, mocked SDK integration and isolated browser journeys.
- `docs/`: source specifications, setup decisions and task evidence.

Use `@/*` imports from the repository root. Add feature slices only when needed.
Services/repositories/secret readers must import `server-only`; Client Components
must not import them. The mandatory target is **Feature-Sliced / Vertical Slice Architecture + Thin Next.js App Router + Hook-Driven Components + Layered Service Pattern**.
Presentation components consume feature hooks; hooks coordinate workflows through
queries/ and mutations/ (HTTP/SDK operations) or appropriate thin Server Actions
in `features/<feature>/actions/`. Services enforce domain rules and repositories own
persistence. Existing REST contracts remain supported; actions must not duplicate
or replace them without explicit approval. Auth SDK operations remain client-compatible.
These are architecture requirements; existing implementation refactoring is a separate task.
Private queries live in the creator scope, keyed by the canonical managed subject.
Auth transitions clear caches and navigate with a fresh document. Future guest
identity transitions must also isolate their cache scope.

The dark palette, focus styles and reduced motion are defined in `app/globals.css`.
Fredoka and Nunito Sans use Next font optimization; see `docs/DESIGN_SYSTEM.md`.

Read [AGENTS.md](AGENTS.md), [setup decisions](docs/PROJECT_SETUP.md),
[architecture](docs/ARCHITECTURE.md), and [task evidence](docs/TASKS.md) before work.
The owner accepted M02 authentication after testing on 2026-12-02; see
`docs/TASKS.md` for the acceptance record and earlier check results. M03 remains
unstarted and must confirm the managed-auth subject before adding creator-owned
database records. Production configuration and release QA remain separate work.
