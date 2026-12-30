# CrimsonScan benchmark

This page measures how many **known** vulnerabilities CrimsonScan finds on public, deliberately vulnerable test sites, and how that changed between versions. It is written for the course report.

Cells marked **pending** have not been measured yet. The scans for them are listed in [What to run](#what-to-run).

## Method

- **Targets**: only sites built to be scanned (see the table below). All of them must be in `SCAN_ALLOWLIST`.
- **Scan types**: Light (curated Nuclei templates on the base URL) and Standard (Light + Katana crawl + `nuclei -dast` on up to 50 crawled URLs).
- **Environment**: production (`app.rubenking.me`, API on the home server), so results include the real network path and the container limits.
- **Expected issues** come from each target's own documentation. A finding counts as a **true positive** when its type and URL match an expected issue. A finding that matches none of them is counted as **other** and checked by hand (real but undocumented, or a false positive).
- **Duration** = `finishedAt - startedAt` of the scan document.
- **Repeat** each Standard scan twice and report both, because crawling is not fully deterministic.

### Targets and expected issues

| Target | Expected issues used for scoring | Source |
|---|---|---|
| `demo.owasp-juice.shop` | SQL injection in `/rest/products/search?q=`, open redirect in `/redirect?to=`, exposed `/ftp` directory, DOM XSS in search | [Juice Shop challenges](https://pwning.owasp-juice.shop/) |
| `public-firing-range.appspot.com` | reflected XSS (many variants under `/reflected/`), open redirects under `/redirect/` | [Firing Range](https://github.com/google/firing-range) |
| `ginandjuice.shop` | SQL injection in `/catalog?category=`, reflected XSS, other PortSwigger lab issues | [Gin & Juice Shop](https://ginandjuice.shop/) |
| `brokencrystals.com` | LFI, open redirect, exposed `.git`, and more | [Broken Crystals](https://github.com/NeuraLegion/brokencrystals) |

## Results so far

### Before and after: crawl cap per site section (PR #7, commit `d8ae42c`)

Before this change the 50-URL DAST cap was filled by the first section the crawler reached. After it, the cap is shared between site sections (first path segment) and URLs with the same shape are deduplicated.

| Target | Scan | Before (7 Dec 2026) | After (23 Dec 2026) |
|---|---|---|---|
| Firing Range | Standard | 0 XSS | **9 reflected XSS, 4 open redirects** |
| Firing Range | Standard, duration | pending | pending |

Source: production scans, after result from a screenshot of the scan page.

### Other observed results (single runs, not yet repeated)

| Target | How | Found | Missed | Date |
|---|---|---|---|---|
| Juice Shop | `nuclei -dast` by hand on `/rest/products/search?q=test` | `sqli-error-based:sqlite`, critical, in 9 s | | 7 Dec 2026 |
| Gin & Juice Shop | `nuclei -dast` by hand on `/catalog?category=Juice` | CRLF injection, cookie injection | SQL injection | 7 Dec 2026 |
| Broken Crystals | Production scan | LFI (high), open redirect, exposed `.git` | pending | by 23 Dec 2026 |

The Gin & Juice miss shows a known limit: Nuclei's SQL injection templates mostly detect error-based injection.

## Full matrix

Fill one row per scan. `TP` = true positives, `Other` = findings that match no expected issue.

| Target | Scan | Run | Duration | Critical | High | Medium | Low | TP / expected | Other | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| Juice Shop | Light | 1 | pending | pending | pending | pending | pending | pending | pending | |
| Juice Shop | Standard | 1 | pending | pending | pending | pending | pending | pending | pending | |
| Juice Shop | Standard | 2 | pending | pending | pending | pending | pending | pending | pending | |
| Firing Range | Light | 1 | pending | pending | pending | pending | pending | pending | pending | |
| Firing Range | Standard | 1 | pending | pending | pending | pending | pending | pending | pending | |
| Firing Range | Standard | 2 | pending | pending | pending | pending | pending | pending | pending | |
| Gin & Juice Shop | Light | 1 | pending | pending | pending | pending | pending | pending | pending | |
| Gin & Juice Shop | Standard | 1 | pending | pending | pending | pending | pending | pending | pending | |
| Gin & Juice Shop | Standard | 2 | pending | pending | pending | pending | pending | pending | pending | |
| Broken Crystals | Light | 1 | pending | pending | pending | pending | pending | pending | pending | |
| Broken Crystals | Standard | 1 | pending | pending | pending | pending | pending | pending | pending | |
| Broken Crystals | Standard | 2 | pending | pending | pending | pending | pending | pending | pending | |

## What to run

1. Make sure `SCAN_ALLOWLIST` in `server/.env` on the server contains:
   `demo.owasp-juice.shop,public-firing-range.appspot.com,ginandjuice.shop,brokencrystals.com`
   (then `docker compose up -d`).
2. On [app.rubenking.me](https://app.rubenking.me), run these 12 scans one after the other (only one scan per user can run at a time, and new scans are rate limited, so wait for each to finish):

   | # | URL | Type |
   |---|---|---|
   | 1 | `https://demo.owasp-juice.shop` | Light |
   | 2 | `https://demo.owasp-juice.shop` | Standard |
   | 3 | `https://demo.owasp-juice.shop` | Standard |
   | 4 | `https://public-firing-range.appspot.com` | Light |
   | 5 | `https://public-firing-range.appspot.com` | Standard |
   | 6 | `https://public-firing-range.appspot.com` | Standard |
   | 7 | `https://ginandjuice.shop` | Light |
   | 8 | `https://ginandjuice.shop` | Standard |
   | 9 | `https://ginandjuice.shop` | Standard |
   | 10 | `https://brokencrystals.com` | Light |
   | 11 | `https://brokencrystals.com` | Standard |
   | 12 | `https://brokencrystals.com` | Standard |

3. Export the results from MongoDB (Atlas shell or `mongosh`):

   ```js
   db.scans.aggregate([
     { $match: { status: "completed", createdAt: { $gte: ISODate("2026-12-31") } } },
     { $lookup: { from: "findings", localField: "_id", foreignField: "scanId", as: "f" } },
     { $project: {
         target: 1, type: 1, counts: 1, createdAt: 1,
         seconds: { $divide: [{ $subtract: ["$finishedAt", "$startedAt"] }, 1000] },
         findings: { $map: { input: "$f", as: "x", in: { ruleId: "$$x.ruleId", severity: "$$x.severity", url: "$$x.url" } } }
     } },
     { $sort: { createdAt: 1 } }
   ])
   ```

   Change the date to the day you run the scans.
4. Paste the output (or screenshots of each scan page) in the project chat, and the matrix above gets filled in from it.

## Limits

- Four targets and a few runs each: this shows trends, not statistically strong numbers.
- Public demo sites change and can be down or reset, so a later run may differ.
- Scoring "expected issues" by hand can be biased. The list of expected issues per target is fixed above, before the runs.
