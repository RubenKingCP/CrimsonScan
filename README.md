# CrimsonScan

**A free pre-launch security check for people who just deployed a website.**
Give CrimsonScan a URL, it runs real scanners against it and shows what it found, mapped to the [OWASP Top 10:2025](https://owasp.org/Top10/), with a short description and a link to a Learn page for its category.

**Live demo: [app.rubenking.me](https://app.rubenking.me)** (sign up with email, GitHub or Google)

> Scans are limited to an allowlist of deliberately vulnerable demo sites, such as [OWASP Juice Shop](https://demo.owasp-juice.shop). The scanner runs from a home server, so it never scans sites that have not been approved.

---

## What it does

| Scan | What runs | Typical time |
|---|---|---|
| **Light** | [Nuclei](https://github.com/projectdiscovery/nuclei) with 48 hand-picked templates (misconfigurations, exposed files, CORS, open redirect, LFI, missing security headers), each mapped to an OWASP category | about 1 minute |
| **Standard** | Light, then a [Katana](https://github.com/projectdiscovery/katana) crawl of the site and `nuclei -dast`, which fuzzes the query parameters of up to 50 crawled URLs (SQL injection, XSS, open redirect, CRLF, LFI and more) | a few minutes |

After a scan you get:

- a list of findings with severity (critical, high, medium, low), the URL and the matching OWASP category;
- a detail page per finding, where you can mark it as open, closed or ignored;
- a public **Learn** section with one page per OWASP Top 10 category;
- a dashboard with your recent scans and the most common issues.

Most free "vibe-code" scanners only make passive checks, such as headers and exposed files. CrimsonScan's Standard scan also crawls the site and sends active test payloads, which is how it finds injection bugs.

## How it works

```
Browser ──► app.rubenking.me   Next.js 16 on Vercel            (client/)
   │
   └─────► api.rubenking.me    Cloudflare edge, HTTPS
                 │  outbound-only Cloudflare Tunnel (no open router ports)
                 ▼
          home server ── Docker Compose
             ├─ cloudflared
             └─ api: Express + TypeScript, Nuclei, Katana, Chromium   (server/)
                    └─► MongoDB Atlas
```

1. The client sends `POST /scans` with the target URL and scan type.
2. The API validates the input (Zod), checks the URL against the SSRF guard and the scan allowlist, applies a rate limit and allows one active scan per user.
3. A queue runs the scan pipeline in the background: Nuclei for Light, then Katana and Nuclei DAST for Standard. Crawled URLs are kept on the target host, deduplicated by URL shape and capped per site section.
4. Findings are stored in MongoDB and the client polls the scan page until it is done.

| Part | Stack |
|---|---|
| Client | Next.js 16 (App Router, server components, `proxy.ts`), React 19, CSS Modules, TypeScript |
| API | Node.js, Express 5, TypeScript (ESM), Mongoose, Zod, `express-session` with `connect-mongo` |
| Auth | Email and password (bcrypt, email verification via Resend), GitHub OAuth, Google OAuth with PKCE |
| Scanners | Nuclei, Katana, headless Chromium, inside the API's Docker image |
| Delivery | GitHub Actions: type check, tests, build, `npm audit`, Docker build, then deploy over Tailscale |

## Security of the scanner itself

A scanner that sends requests from a home network is itself a risk, so the API has these guards:

- **SSRF guard** (`server/src/utils/ssrf.ts`): blocks loopback, private, link-local and carrier-grade NAT (`100.64.0.0/10`) addresses, including IPv4-mapped IPv6.
- **Scan allowlist** (`server/src/utils/allowlist.ts`): only approved hostnames can be scanned, enforced on `POST /scans`.
- **Rate limits** on auth routes and on new scans, and one active scan per user.
- **Sessions** in an `HttpOnly`, `Secure` cookie (`crimsonscan.sid`), no tokens in `localStorage`.
- **OAuth account linking** never attaches a provider login to an unverified email account.
- **Container hardening**: memory, CPU and process limits, `cap_drop: ALL`, `no-new-privileges`.
- **Frontend headers**: enforced Content Security Policy, `X-Frame-Options`, `nosniff`, `Referrer-Policy`.

## Run it locally

Requirements: Git, Node.js 22 or newer, Docker with the Compose plugin.

```bash
git clone https://github.com/RubenKingCP/CrimsonScan.git && cd CrimsonScan

# API (with the scanners) in Docker
cp server/.env.example server/.env      # fill it in, see docs/DEPLOY.md section 3
docker compose up -d --build
curl -i http://127.0.0.1:4000/health

# Client
cd client
npm ci
NEXT_PUBLIC_API_URL=http://localhost:4000 npm run dev    # http://localhost:3000
```

Set `SCAN_ALLOWLIST` in `server/.env` to the demo hosts you want to scan, for example `demo.owasp-juice.shop`.

Checks that CI also runs:

```bash
cd server && npm ci && npx tsc --noEmit && npm test && npm run build
cd client && npm ci && npm run build
```

Deployment, environment variables, rollback and debugging are in **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Results

How well the scans find known vulnerabilities on public test sites, before and after changes, is in **[docs/BENCHMARK.md](docs/BENCHMARK.md)**.

One example: on Google's [Firing Range](https://public-firing-range.appspot.com), the Standard scan found **0** XSS issues on 7 Dec 2026. After crawled URLs were shared across site sections and deduplicated by shape, it found **9 reflected XSS and 4 open redirects** in production (23 Dec 2026).

## Roadmap

Work planned before the course deadline (18 Jan 2027). None of these are live yet:

- admin page to manage the scan allowlist;
- a time limit for every scan and a progress bar with scan phases;
- explanation and fix advice per vulnerability category, and grouping of identical findings;
- a scan of a GitHub repository with [Semgrep](https://semgrep.dev), and linking a live finding to the file and line that causes it;
- PKCE for GitHub login, a read-only container filesystem and tests for the auth routes.

## Use responsibly

Only scan systems you own or have written permission to test. Active scanning of other people's sites can be illegal.

## About

CrimsonScan is a university course project (CEID, University of Patras) by Konstantinos Laios.
Licensed under the [GNU GPL v3](LICENSE).
