# AGENTS.md

CrimsonScan: a user submits a URL they own, the API scans it (Light = Nuclei, Standard = Katana crawl + Nuclei DAST) and the client shows findings mapped to the OWASP Top 10.

## Layout
- `client/`: Next.js 16 (App Router, `src/proxy.ts`, CSS Modules), deployed on Vercel. Route groups: `(app)` logged-in, `(auth)`, `(wiki)` public pages. API calls live in `src/api/` (server-side ones in `src/api/server/`), types in `src/types/`.
- `server/`: Express + TypeScript (ESM, `.js` import suffixes), MongoDB via Mongoose, sessions with `express-session` (cookie `crimsonscan.sid`, no JWT). Scanners run in `src/scanner/` (`runner.ts` queue, `pipeline.ts`, `katana.ts`, `nuclei*.ts`, `codeScan.ts` + `semgrep*.ts` + `github/`), inside the Docker image.
- `docker-compose.yml`: `api` (+ `cloudflared` under profile `prod`). Deploys run automatically from `main` via `.github/workflows/ci.yml`.

## Commands
- Server: `cd server && npm ci && npx tsc --noEmit && npm test && npm run build` (Vitest, tests in `server/tests/`). Dev: `npm run dev` (needs `server/.env`).
- Client: `cd client && npm ci && npm run build`. Dev: `npm run dev` (needs `NEXT_PUBLIC_API_URL`).
- Full API with scanners: `docker compose up -d --build`, then `curl http://127.0.0.1:4000/health`.

## Code rules
- TypeScript: no `any`, no non-null `!`, explicit parameter and return types, `readonly` and `as const` unions, `import type` for types, safe under `strict` and `exactOptionalPropertyTypes`.
- Every exported function gets JSDoc with an `@example`.
- Validate request input with the schemas in `server/src/schemas/`. Error responses use `{ "error": "..." }`.
- UI text is English. Prefer server components and form actions over `useEffect`.

## Security rules (this is a scanner that runs from a home server)
- Every website target URL passes `isSafeUrl` (`server/src/utils/ssrf.ts`) and `isHostAllowed` (`server/src/utils/allowlist.ts`) before any scan or fetch. Never weaken or bypass these checks.
- Code scans (type `code`) are the one exception: the target must pass `parseGithubRepo` (`server/src/utils/githubRepo.ts`), and the server only talks to the fixed hosts `api.github.com` and `codeload.github.com`. Repo code is only read by Semgrep, never run.
- Never scan anything outside the allowlist, and never use real third-party sites in tests. Use Juice Shop, DVWA or other deliberately vulnerable demo targets.
- Never commit secrets or `.env` files. Add new config keys to the matching `.env.example` with an empty value.
- Do not loosen the container hardening in `docker-compose.yml` (limits, `cap_drop`, `no-new-privileges`) or the CSP in `client/next.config.ts` without saying why.

## Working with the maintainer
- This is a course project: the maintainer writes the code. Default to review, hints and small snippets; write whole files only when asked.
- Do not push, merge or open pull requests unless explicitly asked.
