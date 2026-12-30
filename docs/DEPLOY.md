# CrimsonScan: operator guide

How to run, deploy and debug CrimsonScan. The public overview is in the [README](../README.md).

A web security scanner: a user submits a URL they own, the API runs **Nuclei** (Light) or **Katana + Nuclei DAST** (Standard) against it, and the client shows the findings mapped to the OWASP Top 10.

```
Browser ──► app.rubenking.me  (Vercel, Next.js 16, folder client/)
   │
   └─────► api.rubenking.me  (Cloudflare edge, HTTPS)
                 │  outbound-only Cloudflare Tunnel "crimsonscan" (no router ports open)
                 ▼
          home server (Debian) ── docker compose
             ├─ cloudflared   ──► http://api:4000          (profile: prod)
             └─ api (Express + TS, Nuclei, Katana, Chromium) ──► MongoDB Atlas
```

| Part | Where it runs | Deploys how |
|---|---|---|
| `client/` | Vercel project `crimson-scan` | Automatically on push to `main` |
| `server/` | Docker on the home server, `~/CrimsonScan` | Automatically by `.github/workflows/ci.yml` on push to `main` (manual fallback: `git pull && docker compose up -d --build`) |
| Database | MongoDB Atlas | n/a |
| Email | Resend (`no-reply@resend.rubenking.me`) | n/a |

> Items marked **(verify)** are written from project notes and not checked against the repo. Check them once.

---

## 1. Run locally (development, Fedora)

Requirements: Git, Node 24, Docker CE with the Compose plugin.

```bash
git clone <repo-url> CrimsonScan && cd CrimsonScan

# Server config
cp server/.env.example server/.env      # then fill it in, see section 3
# Local values: NODE_ENV=development, CLIENT_URL=http://localhost:3000,
# SERVER_URL=http://localhost:4000, COOKIE_DOMAIN empty

# API in Docker (no root .env / no COMPOSE_PROFILES -> cloudflared does NOT start)
docker compose up -d --build
curl -i http://127.0.0.1:4000/health

# Client
cd client
npm ci
npm run dev                              # http://localhost:3000
```

Running the API without Docker also works (`cd server && npm ci && npm run dev` **(verify script name)**), but then you need `nuclei`, `katana` and Chromium on the host and must point `NUCLEI_PATH`, `KATANA_PATH`, `CHROMIUM_PATH` at them (on Fedora Chromium is `/usr/bin/chromium-browser`). Docker is the simpler path.

---

## 2. Set up the server on a new machine

Tested on Debian trixie, x86_64. The steps assume the app lives in `~/CrimsonScan`.

### 2.1 Docker

```bash
# Install Docker Engine + Compose plugin (official Debian instructions: docs.docker.com/engine/install/debian/)
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"          # log out and back in
docker compose version
```

### 2.2 Get the code (read-only deploy key)

```bash
ssh-keygen -t ed25519 -f ~/.ssh/crimsonscan_deploy -N "" -C "rubenserver deploy"
cat ~/.ssh/crimsonscan_deploy.pub
```

GitHub → repo → Settings → Deploy keys → Add key → paste it, **leave "Allow write access" off**.

```bash
cat >> ~/.ssh/config <<'EOF'
Host github-crimsonscan
  HostName github.com
  User git
  IdentityFile ~/.ssh/crimsonscan_deploy
  IdentitiesOnly yes
EOF

git clone git@github-crimsonscan:<owner>/<repo>.git ~/CrimsonScan
cd ~/CrimsonScan && git switch main
```

### 2.3 Config files (never committed)

Two `.env` files are needed. Both must be in `.gitignore`.

**Root `.env`** (next to `docker-compose.yml`, read by Compose itself):

```dotenv
COMPOSE_PROFILES=prod
TUNNEL_TOKEN=<cloudflare-tunnel-token>
```

**`server/.env`**: see section 3. Then lock both down:

```bash
chmod 600 .env server/.env
```

### 2.4 Cloudflare Tunnel

Only needed if the tunnel does not exist yet (or you want a fresh token).

1. Cloudflare → Zero Trust → Networks → Tunnels → Create → Cloudflared → name `crimsonscan`.
2. Copy the token (the part after `--token`) into `TUNNEL_TOKEN` in the root `.env`.
3. Public hostname: `api.rubenking.me` → Service **HTTP** → `api:4000` (`api` is the Compose service name, not `localhost`).

A token belongs to one tunnel: if the old machine still runs `cloudflared` with the same token, stop it first, or both will serve traffic.

### 2.5 MongoDB Atlas IP allowlist

```bash
curl -4 https://ifconfig.me             # public IP of this network
```

Atlas → Network Access → Add IP Address → `<ip>/32`.

The home IP is **dynamic**. If the API logs a Mongo connection/selection timeout after a router restart, the IP probably changed: repeat this step.

### 2.6 First start

```bash
cd ~/CrimsonScan
docker compose up -d --build            # first build takes several minutes (Chromium, templates)
docker compose ps                       # api should be "healthy", cloudflared "running"
docker compose logs -f cloudflared      # look for "Registered tunnel connection"
curl -i http://127.0.0.1:4000/health
curl -i https://api.rubenking.me/health
```

Then open https://app.rubenking.me, log in, and check in DevTools that the `crimsonscan.sid` cookie has `Domain=.rubenking.me`, `Secure`, `HttpOnly`. Run one Light scan on an allowlisted target (e.g. `https://demo.owasp-juice.shop`).

Both services have `restart: unless-stopped`, so they come back after a reboot as long as Docker is enabled.

---

## 3. Environment variables (`server/.env`)

Validated at boot (Zod). The API refuses to start and lists every problem if something is wrong.

```dotenv
# --- runtime ---
NODE_ENV=production
SERVER_PORT=4000
CLIENT_URL=https://app.rubenking.me        # no trailing slash; http://localhost:3000 locally
SERVER_URL=https://api.rubenking.me        # http://localhost:4000 locally

# --- database / session ---
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<db>?retryWrites=true&w=majority
SESSION_SECRET=<at-least-32-random-chars>  # openssl rand -base64 48
COOKIE_NAME=crimsonscan.sid
COOKIE_DOMAIN=.rubenking.me                # required in production, empty locally

# --- OAuth ---
GITHUB_CLIENT_ID=<github-client-id>
GITHUB_CLIENT_SECRET=<github-client-secret>
# callback = ${SERVER_URL}/auth/github/callback
GOOGLE_CLIENT_ID=<google-client-id>        # (verify names)
GOOGLE_CLIENT_SECRET=<google-client-secret>

# --- email ---
RESEND_API_KEY=<resend-api-key>
MAIL_FROM=no-reply@resend.rubenking.me     # (verify exact format, e.g. "CrimsonScan <...>")

# --- scanning ---
SCAN_ALLOWLIST=demo.owasp-juice.shop,ginandjuice.shop   # bare hostnames, comma-separated, NO https:// or paths (verify separator)
```

Set **inside `docker-compose.yml`** (they override `env_file`, do not put them in `server/.env` for Docker):

| Variable | Value in the container |
|---|---|
| `NUCLEI_PATH` | `/usr/local/bin/nuclei` |
| `KATANA_PATH` | `/usr/local/bin/katana` **(verify)** |
| `CHROMIUM_PATH` | `/usr/bin/chromium` |
| `KATANA_HEADLESS` | `true` / `false`: kill-switch for headless crawling |

Rules:
- Use absolute paths. `~` is **not** expanded in `.env` files.
- No quotes needed around values; no spaces around `=`.
- After changing `server/.env`: `docker compose up -d` (recreates the container). A plain `restart` does not reload `env_file`.

Client (Vercel → Project → Settings → Environment Variables): `API_URL_INTERNAL=https://api.rubenking.me` plus the public API URL variable the client uses **(verify name)**. Changing them needs a redeploy.

---

## 4. Container limits (current compose)

| Setting | api | Why |
|---|---|---|
| `mem_limit` / `memswap_limit` | `4g` / `4g` | headless Chromium; `memswap_limit` must be ≥ `mem_limit` or Compose errors |
| `shm_size` | `256m` | Chromium crashes with Docker's default 64 MB `/dev/shm` |
| `pids_limit` | `512` | Chromium spawns many processes |
| `security_opt` / `cap_drop` | `no-new-privileges`, `ALL` | hardening |

The host also runs other services (vaultwarden, dockge, ...), which is why the limits and the SSRF private-range blocklist matter.

---

## 5. Every time you change something

All edits happen **on the PC**. The server only pulls. A push to `main` deploys the API through the CI `deploy` job (see [the workflow](../.github/workflows/ci.yml)); the manual steps below are the fallback.

```bash
# --- on the PC ---
cd client && npm run build && cd ..      # must pass, or Vercel will fail
cd server && npm run build && cd ..      # TypeScript must compile
docker compose up -d --build             # optional: test the API image locally
git add -A && git commit -m "feat: ..."
git push origin main                     # Vercel deploys client/ automatically
```

```bash
# --- on the server (SSH over Tailscale) ---
ssh rubenserver
cd ~/CrimsonScan
git switch main                          # only if you were on another branch
git pull
docker compose up -d --build
docker compose ps
docker compose logs -f api               # Ctrl+C to stop following
```

What needs what:

| You changed | Action |
|---|---|
| Only `client/` | Nothing on the server. Watch the Vercel deployment. |
| `server/` code, `Dockerfile`, `docker-compose.yml` | `git pull && docker compose up -d --build` |
| Only `server/.env` | `docker compose up -d` (no build needed) |
| Root `.env` (tunnel token) | `docker compose up -d` |
| New Nuclei templates only | `docker compose build --no-cache api && docker compose up -d` **(verify: templates are baked into the image at build time)** |

Housekeeping every few deploys: `docker image prune -f` (old images pile up after each `--build`).

---

## 6. Rollback

```bash
cd ~/CrimsonScan
git log --oneline -n 10
git checkout 58540bc                     # or any known-good commit
docker compose up -d --build
```

This leaves the repo in "detached HEAD". When the fix is pushed to `main`, go back with `git switch main && git pull && docker compose up -d --build`.

For the client: Vercel → Deployments → pick a previous one → **Promote to Production** / Instant Rollback.

---

## 7. Sanity checks and debugging

```bash
# Tool versions inside the container
docker compose exec -T api sh -c '$NUCLEI_PATH -version < /dev/null'
docker compose exec -T api sh -c '$KATANA_PATH -version < /dev/null'
docker compose exec -T api sh -c '$CHROMIUM_PATH --version < /dev/null'

# Nuclei by hand (DAST on a known-vulnerable endpoint, expect sqli-error-based within seconds)
docker compose exec -T api sh -c \
  '$NUCLEI_PATH -u "https://demo.owasp-juice.shop/rest/products/search?q=test" -dast -silent < /dev/null'

# Katana by hand, headless
docker compose exec -T api sh -c \
  '$KATANA_PATH -u https://demo.owasp-juice.shop -hl -nos -xhr -fs fqdn -scp $CHROMIUM_PATH -d 2 -ct 1m -silent < /dev/null'

# Resource usage while a scan runs
docker stats crimsonscan-api   # or: docker compose top api   (verify container name with docker compose ps)
```

`< /dev/null` matters: without it Nuclei/Katana inside `exec -T` may wait for stdin and hang.

Common problems:

| Symptom | Likely cause |
|---|---|
| API exits on boot with `Invalid server/.env` | a variable missing or wrong; the message lists which |
| Mongo timeouts after a router restart | home IP changed → update Atlas allowlist |
| `api.rubenking.me` returns Cloudflare 502/1033 | `cloudflared` not running, or api unhealthy (`docker compose ps`) |
| Login works but you are logged out immediately | cookie not `Secure`/wrong domain: check `NODE_ENV=production`, `COOKIE_DOMAIN`, `trust proxy` |
| CORS error in the browser | `CLIENT_URL` has a trailing slash or wrong scheme |
| Scan rejected "target not allowed" | hostname not in `SCAN_ALLOWLIST` (bare hostname, no `https://`) |
| Headless crawl crashes / hangs | `shm_size`, `pids_limit`, or memory; set `KATANA_HEADLESS=false` as a quick switch-off |

---

## 8. Security notes for the operator

- Scans leave from the **home IP**. Keep `SCAN_ALLOWLIST` tight until domain ownership verification exists.
- The SSRF guard must block private ranges, including `100.64.0.0/10` (Tailscale) and Docker networks, because the scanner sits next to other home services.
- Never commit `.env`, `server/.env`, the tunnel token or the deploy key.
- SSH to the server only over Tailscale; nothing is port-forwarded on the router.
