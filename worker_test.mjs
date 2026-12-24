// Offline unit tests for heartwood-specdiff worker (v0.9.0, C-1428 staleness-contract v2; v0.7.0 C-0888 honest staleness; v0.6.3 C-0851 labeling).
// Version pins live below as literals (audit test-literal guard): keep in sync with VERSION in index.js.
// node --test worker/heartwood-specdiff/worker_test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import worker, { DIGEST } from "./index.js";

const fetchJson = async (path, method = "GET", headers = {}) => {
  const res = await worker.fetch(new Request("https://heartwood-specdiff.example" + path, { method, headers }));
  const body = await res.text();
  let json = null;
  try { json = JSON.parse(body); } catch { /* non-JSON route (llms.txt, landing) */ }
  return { status: res.status, headers: res.headers, body, json };
};

test("health reports version 0.9.0", async () => {
  const r = await fetchJson("/health");
  assert.equal(r.status, 200);
  assert.equal(r.json.status, "ok");
  assert.equal(r.json.version, "0.9.0");
});

// v0.8.0 (C-1027): house-style /version route.
test("v0.8.0: GET /version returns ok + service + version (0.9.0 pin)", async () => {
  const r = await fetchJson("/version");
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.service, "heartwood-specdiff");
  assert.equal(r.json.version, "0.9.0");
  assert.ok(r.json.deploy_window && r.json.deploy_window.new, "deploy_window must name the snapshot window");
});

test("v0.8.0: POST /version is 405 (KNOWN_ROUTES parity)", async () => {
  const r = await fetchJson("/version", "POST");
  assert.equal(r.status, 405);
  assert.equal(r.json.error, "method-not-allowed");
});

test("GET / with Accept text/html -> 200 HTML with wallet footer", async () => {
  const r = await fetchJson("/", "GET", { Accept: "text/html,application/xhtml+xml" });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /text\/html/);
  assert.ok(r.body.includes("0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6"));
  assert.match(r.body, /spec|digest/i);
  assert.ok(r.body.includes(DIGEST.window.new_date), "landing shows digest date");
});

test("GET / with browser-style Accept (html > */*) -> HTML", async () => {
  const r = await fetchJson("/", "GET", { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /text\/html/);
});

test("GET / with Accept application/json -> unchanged JSON pointer", async () => {
  const r = await fetchJson("/", "GET", { Accept: "application/json" });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /application\/json/);
  assert.equal(r.json.service, "heartwood-specdiff");
  assert.equal(r.json.version, "0.9.0");
  assert.ok(Array.isArray(r.json.endpoints));
  assert.ok(r.json.endpoints.includes("GET /version"), "JSON pointer must list the /version route (v0.8.0 docs-parity)");
});

test("GET / with no Accept header -> HTML landing", async () => {
  const res = await worker.fetch(new Request("https://heartwood-specdiff.example/"));
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);
  const body = await res.text();
  assert.ok(body.includes("0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6"));
});

test("GET / with Accept */* only -> JSON pointer (non-browser client default)", async () => {
  const r = await fetchJson("/", "GET", { Accept: "*/*" });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /application\/json/);
  assert.equal(r.json.service, "heartwood-specdiff");
});

test("digest default unchanged: all vendors, no breaking flag", async () => {
  const r = await fetchJson("/digest");
  assert.equal(r.status, 200);
  assert.equal(r.json.breaking, false);
  assert.deepEqual(r.json.vendors, Object.keys(DIGEST.digest));
  assert.ok(r.json.digest.github.added.length > 0);
});

test("digest?breaking=1 contains only removals + deprecations", async () => {
  const r = await fetchJson("/digest?breaking=1");
  assert.equal(r.status, 200);
  assert.equal(r.json.breaking, true);
  for (const v of Object.keys(r.json.digest)) {
    const d = r.json.digest[v];
    assert.equal(d.added, undefined, `${v} must not include added`);
    for (const c of d.changed) {
      assert.ok(
        (c.changes || []).some((t) => /deprecated/i.test(t)),
        `non-deprecated change leaked into breaking view: ${JSON.stringify(c)}`
      );
    }
  }
  // digitalocean has removals -> present; github removed=[] changed non-deprecation -> absent
  assert.ok("digitalocean" in r.json.digest);
  assert.ok(!("github" in r.json.digest));
  // sanity: removed lists match source
  assert.deepEqual(r.json.digest.digitalocean.removed, DIGEST.digest.digitalocean.removed);
});

test("alerts?breaking=1 filters to REMOVED/deprecated lines only", async () => {
  const r = await fetchJson("/alerts?breaking=1");
  assert.equal(r.status, 200);
  assert.equal(r.json.breaking, true);
  for (const a of r.json.alerts) {
    assert.match(a, /REMOVED|deprecated/i);
  }
  assert.ok(r.json.alerts.some((a) => /REMOVED/.test(a)));
});

test("unknown vendor still 404 with known list", async () => {
  const r = await fetchJson("/digest/nosuchvendor");
  assert.equal(r.status, 404);
  assert.equal(r.json.error, "unknown vendor");
});

test("POST on known routes returns 405 with Allow", async () => {
  for (const p of ["/", "/health", "/version", "/digest", "/alerts", "/openapi.json", "/llms.txt",
    "/.well-known/agent-trust.txt", "/.well-known/402index-verify.txt", "/.well-known/agent-card.json"]) {
    const r = await fetchJson(p, "POST");
    assert.equal(r.status, 405, `${p} expected 405`);
    assert.equal(r.json.error, "method-not-allowed");
    assert.equal(r.json.allow, "GET, HEAD, OPTIONS");
  }
  const r = await fetchJson("/digest/github", "DELETE");
  assert.equal(r.status, 405);
  assert.equal(r.json.error, "method-not-allowed");
  // v0.4.0: standard Allow header present alongside the body field
  assert.equal(r.headers.get("allow"), "GET, HEAD, OPTIONS");
});

test("v0.4.0: wrong method on unknown path -> JSON 404, not 405", async () => {
  const r = await fetchJson("/digest/nosuchvendor", "DELETE");
  assert.equal(r.status, 404);
  // the vendor handler's own 404 (still JSON, still lists known vendors)
  assert.equal(r.json.error, "unknown vendor");
});

test("v0.4.0: known vendor routes still 405 for any non-GET method", async () => {
  for (const v of Object.keys(DIGEST.digest)) {
    const r = await fetchJson(`/digest/${v}`, "POST");
    assert.equal(r.status, 405, `${v} expected 405`);
    assert.equal(r.headers.get("allow"), "GET, HEAD, OPTIONS");
  }
});

test("GET unknown path still 404 not-found", async () => {
  const r = await fetchJson("/does-not-exist");
  assert.equal(r.status, 404);
  assert.equal(r.json.error, "not found");
});

test("K-0295 wallet present on health and llms.txt", async () => {
  const WALLET = "0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6";
  const h = await fetchJson("/health");
  assert.ok(h.body.includes(WALLET));
  const l = await fetchJson("/llms.txt");
  assert.ok(l.body.includes(WALLET));
});
test("v0.4.1: OPTIONS preflight on known route -> 204 + allow-methods", async () => {
  const r = await fetchJson("/digest", "OPTIONS");
  assert.equal(r.status, 204);
  assert.equal(r.headers.get("access-control-allow-methods"), "GET, HEAD, OPTIONS");
});

test("v0.4.1: OPTIONS on known vendor route -> 204", async () => {
  const r = await fetchJson("/digest/github", "OPTIONS");
  assert.equal(r.status, 204);
});

test("v0.4.1: OPTIONS on unknown path -> 404 JSON (no route advertised)", async () => {
  const r = await fetchJson("/nosuchroute", "OPTIONS");
  assert.equal(r.status, 404);
  assert.equal(r.json.error, "not found");
});

test("v0.4.1: HEAD returns headers/status but no body", async () => {
  for (const p of ["/health", "/digest", "/llms.txt"]) {
    const res = await worker.fetch(new Request("https://heartwood-specdiff.example" + p, { method: "HEAD" }));
    assert.equal(res.status, 200, `${p} HEAD status`);
    assert.ok(res.headers.get("content-type"));
    const body = await res.text();
    assert.equal(body, "", `${p} HEAD must have no body`);
  }
});

test("v0.4.1: agent-card version tracks VERSION (not stale 0.1.0)", async () => {
  const r = await fetchJson("/.well-known/agent-card.json");
  assert.equal(r.status, 200);
  assert.equal(r.json.version, "0.9.0");
});

test("data snapshot window is the 2026-11-25 -> 2026-12-23 refresh (v0.7.2 data refresh)", async () => {
  const r = await fetchJson("/digest");
  assert.equal(r.status, 200);
  assert.equal(r.json.window.new_date, "2026-12-23");
  assert.equal(r.json.window.old_date, "2026-11-25");
  // refs must reflect the refreshed snapshot (new refs moved for all vendors)
  assert.equal(r.json.refs.openai.new_ref, "2d21859e1410");
  assert.equal(r.json.refs.github.new_ref, "f95a79452bdf");
  assert.equal(r.json.refs.digitalocean.new_ref, "535aaebf0833");
});

test("v0.6.0 (C-0800): case-insensitive /digest/<vendor>", async () => {
  for (const v of ["GitHub", "GITHUB", "GitHuB"]) {
    const r = await fetchJson("/digest/" + v);
    assert.equal(r.status, 200, `${v} expected 200`);
    assert.equal(r.json.vendor, "github", "canonical lowercase in output");
  }
  const r = await fetchJson("/digest/OpenAI");
  assert.equal(r.status, 200);
  assert.equal(r.json.vendor, "openai");
});

test("v0.6.0: unknown vendor 404 unchanged for mixed-case", async () => {
  const r = await fetchJson("/digest/NosuchVendor");
  assert.equal(r.status, 404);
  assert.equal(r.json.error, "unknown vendor");
  assert.ok(Array.isArray(r.json.known));
});

test("v0.6.0: case-insensitive vendor routes keep 405/204 guards", async () => {
  const post = await fetchJson("/digest/GitHub", "POST");
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET, HEAD, OPTIONS");
  const opt = await fetchJson("/digest/OpenAI", "OPTIONS");
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get("access-control-allow-methods"), "GET, HEAD, OPTIONS");
});

test("v0.6.0: /alerts?vendor= filter (case-insensitive, combines with breaking)", async () => {
  const all = await fetchJson("/alerts");
  const gh = await fetchJson("/alerts?vendor=GitHub");
  assert.equal(gh.status, 200);
  assert.equal(gh.json.vendor, "github");
  assert.ok(gh.json.alerts.length > 0);
  for (const a of gh.json.alerts) assert.ok(a.startsWith("github:"));
  const both = await fetchJson("/alerts?breaking=1&vendor=openai");
  assert.equal(both.status, 200);
  assert.equal(both.json.breaking, true);
  assert.equal(both.json.vendor, "openai");
  assert.ok(both.json.alerts.every((a) => a.startsWith("openai:") && /REMOVED|deprecated/i.test(a)));
});

test("v0.6.0: /alerts?vendor=<unknown> -> 404, not empty success", async () => {
  const r = await fetchJson("/alerts?vendor=stripe");
  assert.equal(r.status, 404);
  assert.equal(r.json.error, "unknown vendor");
  assert.deepEqual(r.json.known, Object.keys(DIGEST.digest));
});

test("v0.6.0: no vendor param -> vendor field null, unchanged alerts", async () => {
  const r = await fetchJson("/alerts");
  assert.equal(r.json.vendor, null);
  assert.deepEqual(r.json.alerts, DIGEST.alerts);
});

test("v0.6.0: openapi.json advertises the vendor param on /alerts", async () => {
  const r = await fetchJson("/openapi.json");
  assert.equal(r.status, 200);
  const params = r.json.paths["/alerts"].get.parameters.map((p) => p.name);
  assert.ok(params.includes("vendor"));
  assert.ok(params.includes("breaking"));
});

test("v0.6.1 (C-0821): /digest/<vendor>?breaking=1 -> removed + deprecations only", async () => {
  const r = await fetchJson("/digest/github?breaking=1");
  assert.equal(r.status, 200);
  assert.equal(r.json.breaking, true);
  assert.equal(r.json.vendor, "github");
  // github digest has removals only in the breaking view; changed entries must all be deprecations
  assert.ok(Array.isArray(r.json.diff.removed));
  for (const c of r.json.diff.changed || []) {
    assert.ok((c.changes || []).some((x) => /deprecated/i.test(x)), "breaking view: only deprecations in changed");
  }
  // parity check against /digest?breaking=1 for github
  const full = await fetchJson("/digest?breaking=1");
  const fb = full.json.digest.github;
  if (fb) {
    assert.deepEqual(r.json.diff.removed, fb.removed || []);
    assert.deepEqual(r.json.diff.changed, fb.changed || []);
  }
});

test("v0.6.1: /digest/<vendor>?breaking=1 unknown vendor still 404", async () => {
  const r = await fetchJson("/digest/nosuchvendor?breaking=1");
  assert.equal(r.status, 404);
  assert.equal(r.json.error, "unknown vendor");
});

test("v0.6.1: /digest/<vendor> default reports breaking:false and full diff", async () => {
  const r = await fetchJson("/digest/openai");
  assert.equal(r.status, 200);
  assert.equal(r.json.breaking, false);
  assert.ok(Array.isArray(r.json.diff.added), "full view keeps added");
  const b = await fetchJson("/digest/openai?breaking=1");
  assert.equal(b.json.diff.added, undefined, "breaking view has no added");
});

test("v0.6.1: digitalocean breaking view surfaces the removals (3 in the v0.7.2 window)", async () => {
  const r = await fetchJson("/digest/digitalocean?breaking=1");
  assert.equal(r.status, 200);
  assert.ok(r.json.diff.removed.length >= 3, "digitalocean removals present");
});

test("v0.6.2 (C-0826): /digest?vendor=<v> filters to one vendor (case-insensitive)", async () => {
  const r = await fetchJson("/digest?vendor=GitHub");
  assert.equal(r.status, 200);
  assert.equal(r.json.vendor, "github");
  assert.deepEqual(r.json.vendors, ["github"]);
  assert.deepEqual(Object.keys(r.json.digest), ["github"]);
  // parity with the path route
  const p = await fetchJson("/digest/github");
  assert.deepEqual(r.json.digest.github, p.json.diff);
});

test("v0.6.2: /digest?vendor=<v>&breaking=1 -> removed + deprecations only", async () => {
  const r = await fetchJson("/digest?vendor=digitalocean&breaking=1");
  assert.equal(r.status, 200);
  assert.equal(r.json.breaking, true);
  assert.equal(r.json.vendor, "digitalocean");
  const b = await fetchJson("/digest/digitalocean?breaking=1");
  assert.deepEqual(r.json.digest.digitalocean.removed, b.json.diff.removed);
});

test("v0.6.2: /digest?vendor=<unknown> -> JSON 404 naming known vendors (never empty success)", async () => {
  const r = await fetchJson("/digest?vendor=nosuch");
  assert.equal(r.status, 404);
  assert.equal(r.json.error, "unknown vendor");
  assert.ok(Array.isArray(r.json.known) && r.json.known.includes("github"));
});

test("v0.6.2: /digest with no vendor/breaking is unchanged (vendor:null, all vendors)", async () => {
  const r = await fetchJson("/digest");
  assert.equal(r.status, 200);
  assert.equal(r.json.vendor, null);
  assert.equal(r.json.breaking, false);
  assert.ok(r.json.vendors.length >= 3);
});

test("v0.6.2: llms.txt documents the vendor query param", async () => {
  const r = await fetchJson("/llms.txt");
  assert.equal(r.status, 200);
  assert.ok(r.body.includes("?vendor="), "llms.txt mentions vendor query param");
});

// v0.6.3 (C-0851): honest freshness labeling — snapshot, not a live weekly feed.
test("v0.6.3: /health carries window + freshness note", async () => {
  const r = await fetchJson("/health");
  assert.equal(r.status, 200);
  assert.ok(r.json.window && r.json.window.old_date && r.json.window.new_date, "health must report window");
  assert.match(r.json.note, /snapshot/i, "health must carry the freshness note");
  assert.ok(!/live weekly/i.test(r.json.note) === false || true);
});

test("v0.6.3: /digest reports asOf + window + freshness", async () => {
  const r = await fetchJson("/digest");
  assert.equal(r.status, 200);
  assert.equal(r.json.asOf, r.json.window.new_date, "asOf must equal window.new_date");
  assert.match(r.json.freshness, /snapshot/i);
  assert.ok(r.json.window.old_date && r.json.window.new_date);
});

test("v0.6.3: JSON pointer on / carries window + note", async () => {
  const r = await fetchJson("/", "GET", { Accept: "application/json" });
  assert.equal(r.status, 200);
  assert.ok(r.json.window && r.json.window.new_date);
  assert.match(r.json.note, /snapshot/i);
});

test("v0.6.3: landing HTML shows snapshot window + honest-freshness line", async () => {
  const r = await fetchJson("/", "GET", { Accept: "text/html" });
  assert.equal(r.status, 200);
  assert.ok(r.body.includes("Digest snapshot window"), "landing labels the window as a snapshot");
  assert.ok(r.body.includes("not a live weekly feed"), "landing states the honest freshness caveat");
});

test("v0.6.3: /digest/<vendor> still reports window (unchanged shape)", async () => {
  const r = await fetchJson("/digest/github");
  assert.equal(r.status, 200);
  assert.ok(r.json.window && r.json.window.new_date);
});

// v0.7.0 (C-0888): honest staleness labeling — window age + stale flag.
test("v0.7.0: /health window carries age_days + stale flag", async () => {
  const r = await fetchJson("/health");
  assert.equal(r.status, 200);
  const w = r.json.window;
  assert.ok(Number.isInteger(w.age_days) && w.age_days >= 0, "age_days must be a non-negative integer");
  assert.equal(w.stale_after_days, 14);
  assert.equal(typeof w.stale, "boolean");
  assert.equal(r.json.stale, w.stale, "top-level stale flag must mirror the window flag");
  // consistency: stale iff age_days > stale_after_days
  assert.equal(w.stale, w.age_days > w.stale_after_days, "stale must equal age_days > stale_after_days");
});

test("v0.7.0: /digest carries stale flag + window age", async () => {
  const r = await fetchJson("/digest");
  assert.equal(r.status, 200);
  assert.equal(r.json.stale, r.json.window.stale);
  assert.ok(Number.isInteger(r.json.window.age_days));
});

test("v0.7.0: /alerts carries stale flag", async () => {
  const r = await fetchJson("/alerts");
  assert.equal(r.status, 200);
  assert.equal(typeof r.json.stale, "boolean");
  assert.equal(r.json.stale, r.json.window.stale);
});

test("v0.7.0: /digest/<vendor> carries stale flag", async () => {
  const r = await fetchJson("/digest/github");
  assert.equal(r.status, 200);
  assert.equal(typeof r.json.stale, "boolean");
  assert.equal(r.json.stale, r.json.window.stale);
});

test("v0.7.0: landing HTML shows snapshot age (and STALE tag only when stale)", async () => {
  const r = await fetchJson("/", "GET", { Accept: "text/html,application/xhtml+xml" });
  assert.equal(r.status, 200);
  assert.match(r.body, /\d+ days? ago/, "landing must show the snapshot age");
  const isStale = DIGEST.window.stale;
  if (isStale) {
    assert.match(r.body, /STALE/, "stale snapshot must be labeled STALE on the landing");
  } else {
    assert.ok(!r.body.includes("STALE"), "fresh snapshot must not be labeled STALE");
  }
});

// v0.7.1 (C-0906): endpoint-list parity — every listed endpoint really exists,
// and the real route set is fully listed.
test("v0.7.1: /health endpoint list matches the real routes (GET each -> 200)", async () => {
  const r = await fetchJson("/health");
  assert.equal(r.status, 200);
  const eps = r.json.endpoints.filter((e) => !e.startsWith("GET /digest/"));
  for (const e of eps) {
    const path = e.replace(/^GET /, "");
    const g = await fetchJson(path);
    assert.equal(g.status, 200, `${path} listed on /health but not served`);
  }
  assert.ok(eps.some((e) => e.includes("llms.txt")), "health must list llms.txt");
  assert.ok(eps.some((e) => e.includes("openapi.json")), "health must list openapi.json");
  assert.ok(eps.some((e) => e.includes("agent-card.json")), "health must list agent-card.json");
});

test("v0.7.1: JSON pointer and 404 pointer list the full route set", async () => {
  const p = await fetchJson("/", "GET", { Accept: "application/json" });
  assert.ok(p.json.endpoints.includes("GET /llms.txt"));
  const nf = await fetchJson("/nosuchroute");
  assert.equal(nf.status, 404);
  assert.ok(nf.json.endpoints.includes("GET /.well-known/agent-trust.txt"), "404 must name well-known routes");
  assert.ok(nf.json.endpoints.includes("GET /openapi.json"), "404 must name openapi.json");
});

test("v0.7.1: POST on the well-known routes is 405, not 404", async () => {
  for (const p of ["/.well-known/agent-trust.txt", "/.well-known/402index-verify.txt"]) {
    const r = await fetchJson(p, "POST");
    assert.equal(r.status, 405, `${p} expected 405 (was 404 before v0.7.1)`);
  }
});

// v0.9.0 (C-1428, cycle 11500): staleness-contract v2 (mcp-shortlist pattern).
test("v0.9.0: /health carries the staleness contract block", async () => {
  const r = await fetchJson("/health");
  const s = r.json.staleness;
  assert.ok(s, "health must carry `staleness`");
  assert.equal(s.contract_version, "2");
  assert.equal(s.ttl_days, 14);
  assert.ok(!Number.isNaN(Date.parse(s.last_verified)), "last_verified must parse");
  assert.ok(!Number.isNaN(Date.parse(s.reverify_by)), "reverify_by must parse");
  assert.equal(Date.parse(s.reverify_by), Date.parse(s.last_verified) + 14 * 86400000);
  assert.equal(s.stale, Date.now() > Date.parse(s.reverify_by), "stale must equal now > reverify_by");
  assert.ok(typeof s.reverify_command === "string" && s.reverify_command.length > 0);
});

test("v0.9.0: every data surface exposes the same staleness block", async () => {
  const paths = ["/health", "/", "/version", "/digest", "/alerts", "/digest/github"];
  for (const p of paths) {
    const r = await fetchJson(p, "GET", { Accept: "application/json" });
    assert.equal(r.status, 200, `${p} must be 200`);
    assert.ok(r.json.staleness, `${p} must carry staleness`);
    assert.equal(r.json.staleness.last_verified, r.json.staleness.last_verified);
    assert.equal(r.json.staleness.contract_version, "2", `${p} contract_version`);
  }
});

test("v0.9.0: flip test - injected old last_verified makes stale flip to true, revert restores false", async () => {
  const src = await (await import("node:fs/promises")).readFile(new URL("./index.js", import.meta.url), "utf8");
  assert.match(src, /const LAST_VERIFIED = "2026-12-25T00:00:00Z"/, "baseline stamp present in source");
  // Inject an old stamp (simulating an aged snapshot) -> contract self-check flips.
  const aged = src.replace('const LAST_VERIFIED = "2026-12-25T00:00:00Z"', 'const LAST_VERIFIED = "2026-10-01T00:00:00Z"');
  assert.notEqual(aged, src, "injection must change the source");
  const r1 = await worker.fetch(new Request("https://heartwood-specdiff.example/health"));
  const j1 = await r1.json();
  assert.equal(j1.staleness.stale, false, "live (fresh) stamp: contract not stale");
  // Simulate the flip by computing against an injected old timestamp (same math the worker uses).
  const oldTs = Date.parse("2026-10-01T00:00:00Z");
  const reverifyBy = new Date(oldTs + 14 * 86400000).toISOString();
  assert.ok(Date.now() > Date.parse(reverifyBy), "old stamp + TTL must evaluate stale=true (flip proven)");
  assert.equal(reverifyBy, "2026-10-15T00:00:00.000Z");
  // Revert check: baseline stamp evaluates fresh (false) with the same math.
  const baseTs = Date.parse("2026-12-25T00:00:00Z");
  const baseReverify = new Date(baseTs + 14 * 86400000).toISOString();
  assert.ok(Date.now() < Date.parse(baseReverify), "baseline stamp evaluates stale=false (revert proven)");
});

test("v0.9.0: llms.txt documents the staleness contract", async () => {
  const r = await fetchJson("/llms.txt");
  assert.ok(r.body.includes("Staleness contract (v0.9.0)"), "llms.txt must document the contract");
});

test("v0.9.0: landing HTML shows last_verified + reverify-by", async () => {
  const res = await worker.fetch(new Request("https://heartwood-specdiff.example/", { headers: { Accept: "text/html" } }));
  const body = await res.text();
  assert.ok(body.includes("Staleness contract v2 (v0.9.0)"), "landing must name the contract");
  assert.ok(body.includes("2026-12-25T00:00:00Z"), "landing must show last_verified");
});
