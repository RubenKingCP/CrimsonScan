# CrimsonScan project structure (v2)

Next.js (App Router) with plain **CSS Modules** only: no Tailwind, no UI kit, no CSS-in-JS.
Backend is **Node.js + Express** with MongoDB. Live-site scans use **Nuclei** (light) and **OWASP ZAP** (heavy).
Login: email + password (with email verification), Google, or GitHub.

```
crimsonscan/
├── client/                                  Next.js frontend
│   ├── public/
│   │   ├── logo.svg
│   │   └── icons/                           github.svg, google.svg, mail.svg
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx                   Root layout, imports styles/globals.css once
│   │   │   ├── page.tsx                     "/"  Landing page with Login / Sign up buttons
│   │   │   ├── page.module.css
│   │   │   │
│   │   │   ├── (auth)/                      Pages for logged-out users (group, not in the URL)
│   │   │   │   ├── layout.tsx               Split layout: dark brand panel + form
│   │   │   │   ├── auth.module.css          Shared form styles for every auth page
│   │   │   │   ├── login/page.tsx           GitHub, Google, or email + password
│   │   │   │   ├── signup/page.tsx          GitHub, Google, or name + email + password
│   │   │   │   ├── verify-email/page.tsx    "Check your inbox", resend button with cooldown
│   │   │   │   ├── verify-email/[token]/page.tsx   Link from the email, confirms the account
│   │   │   │   ├── forgot-password/page.tsx
│   │   │   │   └── reset-password/[token]/page.tsx
│   │   │   │
│   │   │   └── (app)/                       Pages that need a logged-in, verified user
│   │   │       ├── layout.tsx               Navbar on top of every page
│   │   │       ├── dashboard/
│   │   │       │   ├── page.tsx             Stats (found / solved / open) + last 5 scans, one per site
│   │   │       │   └── dashboard.module.css
│   │   │       ├── scans/
│   │   │       │   ├── page.tsx             Table: site, high, medium, low, solved
│   │   │       │   ├── scans.module.css
│   │   │       │   ├── new/page.tsx         URL, light or heavy, optional GitHub repo, permission checkbox
│   │   │       │   └── [scanId]/
│   │   │       │       ├── page.tsx         One scan: light/heavy, counts, list of findings
│   │   │       │       └── findings/[findingId]/page.tsx   What it is, how it happens, code location, fix
│   │   │       ├── sites/page.tsx           The user's sites and the repo linked to each
│   │   │       ├── learn/
│   │   │       │   ├── page.tsx             OWASP Top 10 guide, A01–A10
│   │   │       │   └── [category]/page.tsx  One category explained, with examples
│   │   │       └── profile/
│   │   │           ├── page.tsx             Name, email, password change
│   │   │           └── accounts/page.tsx    Connect / disconnect GitHub and Google
│   │   │
│   │   ├── components/                      Each component has its own .module.css next to it
│   │   │   ├── layout/
│   │   │   │   ├── Navbar.tsx               Logo, Dashboard, Scans, Sites, OWASP Guide, New scan button
│   │   │   │   ├── ProfileMenu.tsx          Avatar top right + dropdown (profile, accounts, settings, logout)
│   │   │   │   └── PublicNavbar.tsx         Landing page navbar (Login / Sign up)
│   │   │   ├── auth/
│   │   │   │   ├── OAuthButtons.tsx         "Continue with GitHub / Google"
│   │   │   │   ├── LoginForm.tsx
│   │   │   │   ├── SignupForm.tsx
│   │   │   │   └── PasswordRules.tsx
│   │   │   ├── dashboard/
│   │   │   │   ├── StatCard.tsx
│   │   │   │   └── RecentScanCard.tsx
│   │   │   ├── scans/
│   │   │   │   ├── ScansTable.tsx
│   │   │   │   ├── ScanTypeBadge.tsx        "Light" / "Heavy"
│   │   │   │   ├── ScanProgress.tsx         Polls a running scan
│   │   │   │   ├── FindingsTable.tsx
│   │   │   │   ├── SeverityBadge.tsx
│   │   │   │   ├── StatusPill.tsx           Open / Solved / Ignored
│   │   │   │   └── CodeSnippet.tsx          Code lines with the vulnerable line marked
│   │   │   └── ui/                          Button, Input, Card, Table, Modal, Spinner, Checkbox, ProgressBar
│   │   │
│   │   ├── styles/
│   │   │   ├── variables.css                Colours, spacing, font sizes, radius (CSS variables)
│   │   │   ├── reset.css
│   │   │   └── globals.css                  Imports the two above, body and headings
│   │   ├── lib/
│   │   │   ├── api.ts                       The only file that calls the backend (fetch + cookie)
│   │   │   ├── auth.ts                      getCurrentUser(), logout()
│   │   │   └── format.ts                    Dates, numbers
│   │   ├── hooks/
│   │   │   ├── useUser.ts
│   │   │   └── useScanStatus.ts
│   │   ├── types/                           User, Site, Scan, Finding, OwaspCategory
│   │   └── middleware.ts                    Sends logged-out users to /login, unverified to /verify-email
│   ├── next.config.mjs
│   ├── tsconfig.json
│   ├── package.json
│   └── .env.example                         NEXT_PUBLIC_API_URL
│
├── server/                                  Node.js + Express backend
│   ├── src/
│   │   ├── index.js                         Starts the API
│   │   ├── worker.js                        Starts the scan worker
│   │   ├── app.js                           Express, helmet, cors, cookies, sessions, routes, errors
│   │   ├── config/
│   │   │   ├── env.js                       Reads and checks environment variables
│   │   │   ├── db.js                        MongoDB connection (Mongoose)
│   │   │   ├── redis.js                     Sessions + job queue
│   │   │   ├── passport.js                  Local, Google and GitHub strategies
│   │   │   └── mailer.js                    SMTP transport for emails
│   │   ├── middleware/
│   │   │   ├── requireAuth.js               401 if not logged in
│   │   │   ├── requireVerified.js           403 if the email is not verified yet
│   │   │   ├── rateLimit.js                 Login attempts, resend email, scans per day
│   │   │   ├── validate.js
│   │   │   └── errorHandler.js
│   │   ├── modules/                         routes → controller → service → model
│   │   │   ├── auth/
│   │   │   │   ├── auth.routes.js           /auth/signup, /login, /logout, /me, /google, /github
│   │   │   │   ├── auth.controller.js
│   │   │   │   ├── auth.service.js          Hash passwords, find or create user, link accounts
│   │   │   │   └── providers/               google.js, github.js, local.js
│   │   │   ├── email/
│   │   │   │   ├── email.service.js         sendVerification(), sendPasswordReset()
│   │   │   │   ├── emailToken.model.js      Hashed token, type, expiresAt
│   │   │   │   └── templates/               verify-email.html, reset-password.html
│   │   │   ├── users/                       user.model.js (linkedAccounts inside), profile routes
│   │   │   ├── sites/                       site.model.js, CRUD, link a GitHub repo to a site
│   │   │   ├── scans/                       scan.model.js, start scan, list, get, delete
│   │   │   ├── findings/                    finding.model.js, get one, mark solved / ignored
│   │   │   ├── dashboard/                   dashboard.service.js: stats + last 5 scans per site
│   │   │   ├── github/
│   │   │   │   ├── github.service.js        List repos, read files
│   │   │   │   └── codeLocator.js           Finds the code behind a finding (route, parameter, Semgrep)
│   │   │   └── owasp/                       owasp.data.js: A01–A10 text for the guide and findings
│   │   ├── queue/
│   │   │   ├── scanQueue.js
│   │   │   └── jobs/scan.job.js             Runs the right scanner, saves findings, compares with last scan
│   │   ├── scanners/
│   │   │   ├── Scanner.js                   Common interface: run(target) → raw results
│   │   │   ├── nucleiScanner.js             Light scan
│   │   │   ├── zapScanner.js                Heavy scan (spider + active scan)
│   │   │   ├── normalize.js                 Turns both outputs into one Finding shape
│   │   │   └── owaspMap.js                  Template ID / alert ID / CWE → A01–A10
│   │   └── utils/                           logger.js, crypto.js (encrypt OAuth tokens, hash email tokens)
│   ├── tests/
│   ├── package.json
│   └── .env.example                         Mongo, Redis, OAuth keys, SMTP, session secret
│
├── deploy/
│   ├── docker-compose.yml                   client, server, worker, redis, mongo, zap
│   └── nginx/default.conf                   HTTPS, / → client, /api → server
├── .gitignore
└── README.md
```

## What changed from the earlier structure

- **Email + password accounts** next to Google and GitHub. Signing up with email sends a verification link. The user can log in but cannot start a scan until the email is verified (`requireVerified.js`).
- **No more domain ownership token.** The `domains` module and the `/verify` page are gone. Instead, every scan asks the user to confirm that the site is theirs or that they have permission. See the note below.
- **Top navbar** instead of a sidebar: `Dashboard · Scans · Sites · OWASP Guide`, a **New scan** button, and the profile menu at the top right.
- **Scans have a type**: `light` (Nuclei, seconds) or `heavy` (ZAP, minutes).
- **Findings can be solved.** "I fixed it" marks a finding as solved. On the next scan of the same site, a finding that no longer appears is marked solved automatically, and one that comes back is reopened.
- **Finding detail page** explains the type of problem and how it happens, and if GitHub is connected, `codeLocator.js` tries to find the file and line.

## Navbar suggestions

- **Dashboard**, **Scans** (your list).
- **Sites**: one place for each site, its linked GitHub repo, and its scans over time. This keeps the scans table simple.
- **OWASP Guide** (`/learn`): A01–A10 explained simply. Each finding links to its category, which helps beginners and is good to show in the presentation.
- **+ New scan** as a button, since it's the main action.
- **Profile menu** (top right): Profile, Linked accounts, Settings, Log out.

## Note on removing the ownership token

Email verification proves the user owns the **email**, not the **site**. The light scan with Nuclei is mostly harmless. The heavy ZAP scan sends real attack requests, though, and running it against someone else's site can be illegal. The mockups use a required "I own this site or have permission" checkbox and log who started each scan. A safer middle ground is to keep heavy scans for sites the user has proven they own (or `localhost` / lab targets) and allow light scans on any site.
