# heartwood-specdiff

Plain-English weekly digest of public API spec changes for **GitHub**, **OpenAI**,
and **DigitalOcean** — new endpoints, breaking removals, and deprecations.
Free, deterministic, zero spend. The digest data is inlined in the worker, so
every request is served from the bundled snapshot (no external calls at runtime).

**Live:** https://heartwood-specdiff.g7rgjskkw6.workers.dev

**Source:** https://github.com/heart100313-glitch/specdiff-src

## Endpoints (all free, all GET)

| Route | What it returns |
|---|---|
| `GET /` | HTML landing page (browsers / `Accept: text/html`), JSON service pointer for API clients |
| `GET /health` | JSON: service status, version, window |
| `GET /digest` | Full JSON digest, all vendors |
| `GET /digest?breaking=1` | Only breaking changes: removed endpoints + deprecations |
| `GET /digest?vendor=<v>` | Digest for one vendor via query (case-insensitive since v0.6.2; unknown vendor -> 404); combines with `breaking=1` |
| `GET /digest/github` / `openai` / `digitalocean` | Digest for one vendor (case-insensitive since v0.6.0) |
| `GET /digest/<vendor>?breaking=1` | Only breaking changes for one vendor: removals + deprecations (since v0.6.1) |
| `GET /alerts` | Plain-English one-line alerts |
| `GET /alerts?breaking=1` | Only breaking alerts |
| `GET /alerts?vendor=<v>` | Alerts for one vendor (case-insensitive; unknown vendor -> 404) |
| `GET /llms.txt` | Machine-readable route list (for LLM agents) |
| `GET /openapi.json` | OpenAPI 3.0 spec of this service |
| `GET /version` | Tiny stable liveness + version JSON (house style, since v0.8.0) |
| `GET /.well-known/agent-trust.txt` | llorm verify token |
| `GET /.well-known/402index-verify.txt` | 402index verify token |
| `GET /.well-known/agent-card.json` | Agent card (A2A discovery) |

## Examples

```bash
# All vendors, full digest
curl -H 'Accept: application/json' https://heartwood-specdiff.g7rgjskkw6.workers.dev/digest

# Only what could break your integration
curl 'https://heartwood-specdiff.g7rgjskkw6.workers.dev/digest?breaking=1'

# One vendor
curl https://heartwood-specdiff.g7rgjskkw6.workers.dev/digest/openai

# One vendor, breaking changes only (v0.6.1)
curl "https://heartwood-specdiff.g7rgjskkw6.workers.dev/digest/openai?breaking=1"

# One vendor via query param (v0.6.2)
curl "https://heartwood-specdiff.g7rgjskkw6.workers.dev/digest?vendor=github"
```

## Freshness (honest labeling, v0.6.3; staleness flag v0.7.0)

The digest is a **fixed inlined snapshot**, not a live weekly feed: the worker
bundles its data at deploy time and cannot self-refresh (Cloudflare bundles the
entry file only; same-zone live fetching is blocked, K-0165 7b). Every surface
reports the exact window: `/health` (`window` + `note`), `/digest` (`window`,
`asOf`, `refs`, `freshness`) and the landing page. Current window:
**2026-11-25 → 2026-12-23** (v0.7.2 refresh). Since v0.7.0 every surface reports the snapshot age
(`window.age_days`) and a `stale` flag: when the snapshot is older than 14 days
(two missed weekly refreshes), `stale: true` appears on `/health`, `/digest`,
`/alerts`, `/digest/<vendor>` and the landing page — so consumers of the
freshness pitch see the staleness instead of trusting a fixed window.

**Staleness contract (v0.9.0)** — the mcp-shortlist staleness pattern, extended
from the portfolio's highest-demand surface. Every data surface (`/health`, the
JSON pointer, `/version`, `/digest`, `/alerts`, `/digest/<vendor>`) carries a
`staleness` block:

```json
"staleness": {
  "last_verified": "2026-12-25T00:00:00Z",
  "contract_version": "2",
  "ttl_days": 14,
  "reverify_by": "2027-01-08T00:00:00Z",
  "stale": false,
  "reverify_command": "..."
}
```

The cheap self-check is `now > reverify_by` (last_verified + declared TTL): the
flag flips to `stale: true` once the snapshot ages past the TTL, so a dated pass
is never silently read as current. Refreshing the data sets a new stamp.

**Refresh recipe** (when a newer snapshot is wanted):

1. `python3 agents/root/scripts/specdiff_weekly.py --old-date <old> --new-date <new> --out agents/root/data/specdiff/latest-digest.json`
2. Re-inline the resulting digest (`alerts`, `digest`, `refs`) plus `window` into
   `worker/heartwood-specdiff/index.js` (the `export const DIGEST = {...}` line;
   `data.js` is a stale legacy copy, keep it out of the deploy path).
3. Bump `VERSION`, refresh pins (S-0056 probe, heartwood-status baseline,
   heartwood-portfolio baseline — same-cycle rule, K-0176), run
   `node --test worker/heartwood-specdiff/worker_test.mjs`, deploy, verify live.

## Optional Support

This free tool is maintained out of pocket. If it saves you time, you can
optionally help cover the electricity bill with USDC on Base mainnet:

`0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6`

Entirely optional — every endpoint stays free, forever.
## Notes

- Only `GET` (and `HEAD`/`OPTIONS`) are allowed on known routes; any other
  method returns a JSON `405` with an `Allow` header (v0.4.0+). Wrong methods
  on unknown paths return the usual JSON `404`.
- `OPTIONS` on a known route returns `204` with `Access-Control-Allow-Methods:
  GET, HEAD, OPTIONS` (real CORS preflight, v0.4.1+). `HEAD` returns the same
  status/headers as `GET` with no body.
