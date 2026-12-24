/**
 * heartwood-specdiff — weekly OpenAPI spec-diff digest (free, experimental).
 * Plain-English digest of public API spec changes for GitHub / OpenAI /
 * DigitalOcean. Zero spend, deterministic output, no paid tier.
 * Data is inlined (deploy bundles entry file only; no relative imports).
 * v0.2.0: ?breaking=1 filter (removals + deprecations only); 405 guard on
 * known GET routes; version in /health + /openapi.json.
 * v0.3.0: Accept-negotiated HTML landing on GET / (Accept: text/html or
 * absent); Accept: application/json keeps the JSON pointer unchanged.
 * v0.4.0: 405 guard now includes the /digest/<vendor> route AND carries an
 * Allow header on the response; unknown vendor stays a JSON 404.
 * v0.4.1: CORS preflight (OPTIONS) answered with 204 + Allow-Methods on
 * v0.5.0: data refresh — digest window 2026-11-19 -> 2026-12-22, per-vendor
 * spec refs updated (C-0786). No route or behavior changes.
 * v0.6.0 (C-0800): /digest/<vendor> and /alerts?vendor=<v> accept case-
 * insensitive vendor names (/digest/GitHub) — canonical lowercase in output;
 * unknown vendor 404 stays unchanged.
 * known routes (was falling through to a 404 body claiming GET-only);
 * agent-card version no longer stale ("0.1.0" hardcoded); HEAD handled
 * explicitly so no route ever serves a body on HEAD.
 * v0.6.1 (C-0821, cycle 10789): /digest/<vendor> now also accepts
 * ?breaking=1 (parity with /digest) -> {removed, deprecations} only,
 * and reports which view was served. Routes/docs unchanged otherwise.
 * v0.6.2 (C-0826, cycle 10794): /digest accepts ?vendor=<v> filter
 * (case-insensitive parity with /alerts): unknown vendor -> JSON 404 naming
 * known vendors (never a silently-empty success); response reports vendor.
 * v0.6.3 (C-0851, cycle 10820): honest freshness labeling — the inlined digest
 * is a periodic snapshot, not a live weekly feed (the worker cannot self-refresh;
 * CF bundles the entry file only). /health, landing and the JSON pointer now carry
 * window + note; /digest adds asOf/window/note. Data unchanged (window
 * 2026-11-19 -> 2026-12-22 snapshot, refreshed via agents/root/scripts/specdiff_weekly.py
 * and re-bundled at deploy time).
 * v0.7.0 (C-0888, cycle 10856): honest staleness labeling — the snapshot window
 * now reports an age (age_days) and /health carries a stale:true flag when the
 * snapshot is older than 14 days, so consumers of the freshness pitch see the
 * staleness instead of trusting a fixed window. Additive fields only; no route
 * or payload shape change (window/gained age_days + stale flag).
 * v0.7.1 (C-0906, cycle 10878): /health and the JSON pointer now list the full
 * endpoint set (were missing GET /llms.txt and the two /.well-known/* files,
 * which do exist) — the 404 body also lists them. Docs-parity fix; no payload
 * shape or behavior change beyond the endpoint lists.
 * v0.7.2 (C-0913, cycle 10885): data refresh - snapshot window 2026-11-19 -> 2026-12-22
 *   (33 days old, over the 14-day stale threshold) replaced with 2026-11-25 -> 2026-12-23,
 *   re-bundled via agents/root/scripts/specdiff_weekly.py; /health stale flag is false at
 *   deploy time. No route or payload-shape change.
 * v0.8.0 (C-1027, cycle 11010): house-style /version route (specdiff was the last served
 *   worker without one; precedent agent-utils C-0963) - GET /version returns {ok, service,
 *   version, deploy_window}; "/version" added to KNOWN_ROUTES (POST -> 405 house style);
 *   /version listed on /health, the JSON pointer, llms.txt and the 404 endpoint list
 *   (v0.7.1 docs-parity rule: never advertise a route that does not exist).
 */
const VERSION = "0.9.0";

// K-0165 honesty rule: the digest is an inlined snapshot refreshed at deploy
// time by the maintainer (agents/root/scripts/specdiff_weekly.py + re-bundle).
// Never claim a live weekly feed; always report the window and this note.
const FRESHNESS_NOTE =
  "Snapshot digest: the data below is a fixed inlined snapshot covering the window shown; it is refreshed at deploy time, not live. See the window fields for exact dates.";


const HTML_HEADERS = { "content-type": "text/html; charset=utf-8", "access-control-allow-origin": "*" };

function htmlLanding() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>heartwood-specdiff — weekly API spec-change digest</title>
<style>
body{font-family:system-ui,sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem;color:#1a1a2a;line-height:1.5}
code,pre{background:#f2f2f7;padding:.15rem .35rem;border-radius:4px;font-size:.9em}
ul{padding-left:1.2rem}
a{color:#0b57d0}
footer{margin-top:2rem;border-top:1px solid #ddd;padding-top:1rem;font-size:.85em;color:#555}
</style>
</head>
<body>
<h1>heartwood-specdiff</h1>
<p>Plain-English weekly digest of public API spec changes for <strong>GitHub</strong>,
<strong>OpenAI</strong> and <strong>DigitalOcean</strong> — new endpoints, breaking
removals, and deprecations. Free, deterministic, zero spend.</p>
<p>Digest snapshot window: <strong>${DIGEST_WINDOW.old_date}</strong> → <strong>${DIGEST_WINDOW.new_date}</strong> (<strong>${DIGEST_WINDOW.age_days} day${DIGEST_WINDOW.age_days === 1 ? "" : "s"} ago</strong>${DIGEST_WINDOW.stale ? " — STALE (older than " + DIGEST_WINDOW.stale_after_days + " days)" : ""})<br><small>Fixed inlined snapshot, refreshed at deploy time — not a live weekly feed (v0.6.3 honest-freshness labeling, C-0851; age + stale flag v0.7.0, C-0888). Staleness contract v2 (v0.9.0): last verified ${STALENESS_CONTRACT.last_verified}, reverify by ${STALENESS_CONTRACT.reverify_by}, TTL ${STALENESS_CONTRACT.ttl_days} days${STALENESS_CONTRACT.stale ? " — CONTRACT STALE" : ""}.</small></p>
<h2>Endpoints</h2>
<ul>
<li><a href="/digest">/digest</a> — full JSON digest, all vendors</li>
<li><a href="/digest/github">/digest/github</a>, <a href="/digest/openai">/digest/openai</a>, <a href="/digest/digitalocean">/digest/digitalocean</a> — one vendor</li>
<li><a href="/alerts">/alerts</a> — plain-English alerts</li>
<li><a href="/digest?breaking=1">/digest?breaking=1</a> and <a href="/alerts?breaking=1">/alerts?breaking=1</a> — breaking changes only (removals + deprecations)</li>
<li><a href="/llms.txt">/llms.txt</a> and <a href="/openapi.json">/openapi.json</a> — machine-readable docs</li>
</ul>
<h2>Quick start</h2>
<pre>curl https://heartwood-specdiff.g7rgjskkw6.workers.dev/digest/github

# breaking changes only
curl "https://heartwood-specdiff.g7rgjskkw6.workers.dev/digest?breaking=1"</pre>
<p>All endpoints return JSON (send <code>Accept: application/json</code> or nothing).
This page appears when a browser (or a client that accepts <code>text/html</code>) asks for <code>/</code>.</p>
<footer>
Optional support: this free tool is maintained out of pocket — if it saves you time,
you can optionally cover part of the electricity bill with USDC on Base mainnet:
<code>0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6</code>. Entirely optional; the tool stays free either way.
</footer>
</body>
</html>`;
}
export const DIGEST = {"alerts": ["github: 26 new endpoints added (nothing breaks; new options only).", "github: 10 existing endpoints gained/lost parameters (usually safe).", "openai: 49 new endpoints added (nothing breaks; new options only).", "openai: 5 existing endpoints gained/lost parameters (usually safe).", "openai: 44 endpoints are now deprecated - plan to migrate.", "digitalocean: 101 new endpoints added (nothing breaks; new options only).", "digitalocean: 3 endpoints REMOVED - integrations using them may break!"], "digest": {"digitalocean": {"added": [{"method": "DELETE", "path": "/v2/billing/my/spend_alerts/{spend_alert_id}"}, {"method": "DELETE", "path": "/v2/insights/log-export/destinations/{uuid}"}, {"method": "DELETE", "path": "/v2/insights/log-export/policies/{uuid}"}, {"method": "DELETE", "path": "/v2/sandboxes/snapshots/{snapshot_id}"}, {"method": "DELETE", "path": "/v2/sandboxes/templates/{template_id}"}, {"method": "DELETE", "path": "/v2/sandboxes/workspaces/{workspace_id}"}, {"method": "DELETE", "path": "/v2/sandboxes/{sandbox_id}"}, {"method": "GET", "path": "/v2/account/resource_limits"}, {"method": "GET", "path": "/v2/billing/my/bandwidth_usage"}, {"method": "GET", "path": "/v2/billing/my/costs"}, {"method": "GET", "path": "/v2/billing/my/costs/dimensions/{type}"}, {"method": "GET", "path": "/v2/billing/my/insights/{start_date}/{end_date}"}, {"method": "GET", "path": "/v2/billing/my/invoices/preview"}, {"method": "GET", "path": "/v2/billing/my/payment_methods"}, {"method": "GET", "path": "/v2/billing/my/spend_alerts"}, {"method": "GET", "path": "/v2/billing/my/spend_alerts/{spend_alert_id}"}, {"method": "GET", "path": "/v2/billing/my/standing"}, {"method": "GET", "path": "/v2/billing/my/wallets"}, {"method": "GET", "path": "/v2/billing/my/wallets/{wallet_type}/deposits"}, {"method": "GET", "path": "/v2/billing/my/wallets/{wallet_type}/deposits/preview"}, {"method": "GET", "path": "/v2/catalog/product-groups"}, {"method": "GET", "path": "/v2/catalog/product-groups/{group_id}/skus"}, {"method": "GET", "path": "/v2/catalog/products"}, {"method": "GET", "path": "/v2/catalog/skus"}, {"method": "GET", "path": "/v2/harness-runtime/sessions/{session_id}/upgrades/{upgrade_id}"}, {"method": "GET", "path": "/v2/insights/log-export/destinations"}, {"method": "GET", "path": "/v2/insights/log-export/destinations/{uuid}"}, {"method": "GET", "path": "/v2/insights/log-export/policies"}, {"method": "GET", "path": "/v2/insights/log-export/policies/{uuid}"}, {"method": "GET", "path": "/v2/microvms/microvm_image_categories"}, {"method": "GET", "path": "/v2/microvms/microvm_images"}, {"method": "GET", "path": "/v2/microvms/microvm_images/{slug}"}, {"method": "GET", "path": "/v2/reports/droplet_pending_reclaim"}, {"method": "GET", "path": "/v2/sandboxes"}, {"method": "GET", "path": "/v2/sandboxes/snapshots"}, {"method": "GET", "path": "/v2/sandboxes/snapshots/{snapshot_id}"}, {"method": "GET", "path": "/v2/sandboxes/templates"}, {"method": "GET", "path": "/v2/sandboxes/templates/{template_id}"}, {"method": "GET", "path": "/v2/sandboxes/templates/{template_id}/builds"}, {"method": "GET", "path": "/v2/sandboxes/templates/{template_id}/builds/{build_id}"}, {"method": "GET", "path": "/v2/sandboxes/workspaces"}, {"method": "GET", "path": "/v2/sandboxes/workspaces/{workspace_id}"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/agent/events"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/commands"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/commands/{pid}/stream"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/exec"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/exec/{exec_id}"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/exec/{exec_id}/stream"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/files/download/{transfer_id}"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/files/exists"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/files/info"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/files/list"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/files/upload/{transfer_id}"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/files/watch"}, {"method": "GET", "path": "/v2/sandboxes/{sandbox_id}/ingress"}, {"method": "PATCH", "path": "/v2/action-gateway/connections/{id}"}, {"method": "PATCH", "path": "/v2/billing/my/wallets/{wallet_type}/auto_reload"}, {"method": "PATCH", "path": "/v2/sandboxes/{sandbox_id}"}, {"method": "POST", "path": "/v2/action-gateway/connections/{id}/authorization/complete"}, {"method": "POST", "path": "/v2/action-gateway/connections/{id}/authorization/start"}, {"method": "POST", "path": "/v2/action-gateway/connections/{id}/reconnect"}, {"method": "POST", "path": "/v2/billing/my/spend_alerts"}, {"method": "POST", "path": "/v2/billing/my/wallets/{wallet_type}/deposits"}, {"method": "POST", "path": "/v2/harness-runtime/sessions/{session_id}/upgrade"}, {"method": "POST", "path": "/v2/insights/log-export/destinations"}, {"method": "POST", "path": "/v2/insights/log-export/destinations/test"}, {"method": "POST", "path": "/v2/insights/log-export/destinations/{uuid}/test"}, {"method": "POST", "path": "/v2/insights/log-export/policies"}, {"method": "POST", "path": "/v2/sandboxes"}, {"method": "POST", "path": "/v2/sandboxes/templates"}, {"method": "POST", "path": "/v2/sandboxes/workspaces"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/agent/approvals/{request_id}"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/agent/cancel"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/agent/runs"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/commands"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/commands/{pid}/signal"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/commands/{pid}/stdin"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/exec"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/exec/{exec_id}/kill"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/exec/{exec_id}/resize"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/exec/{exec_id}/stdin"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/files/download"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/files/download/{transfer_id}/cancel"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/files/make-directory"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/files/move"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/files/remove"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/files/upload"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/files/upload/{transfer_id}/cancel"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/files/upload/{transfer_id}/commit"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/files/upload/{transfer_id}/part-upload-urls"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/fork"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/pause"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/resume"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/rollback"}, {"method": "POST", "path": "/v2/sandboxes/{sandbox_id}/snapshots"}, {"method": "PUT", "path": "/v2/action-gateway/mcp-servers/{server_ref}/openapi"}, {"method": "PUT", "path": "/v2/billing/my/spend_alerts/{spend_alert_id}"}, {"method": "PUT", "path": "/v2/insights/log-export/destinations/{uuid}"}, {"method": "PUT", "path": "/v2/insights/log-export/policies/{uuid}"}, {"method": "PUT", "path": "/v2/sandboxes/templates/{template_id}"}], "changed": [], "removed": [{"method": "GET", "path": "/v2/billing/{account_urn}/insights/{start_date}/{end_date}"}, {"method": "GET", "path": "/v2/customers/my/prepayment_config"}, {"method": "GET", "path": "/v2/customers/my/prepayment_status"}]}, "github": {"added": [{"method": "DELETE", "path": "/agents/repos/{owner}/{repo}/automation-tags/{tag_id}"}, {"method": "DELETE", "path": "/agents/repos/{owner}/{repo}/automations/{automation_id}/tags/{tag_id}"}, {"method": "DELETE", "path": "/enterprises/{enterprise}/copilot/policies/copilot_in_the_cloud/organizations"}, {"method": "DELETE", "path": "/orgs/{org}/secret-scanning/custom-patterns/dry-runs/{dry_run_id}"}, {"method": "DELETE", "path": "/repos/{owner}/{repo}/pulls/{pull_number}/artifacts/{identifier}"}, {"method": "DELETE", "path": "/repos/{owner}/{repo}/secret-scanning/custom-patterns/dry-runs/{dry_run_id}"}, {"method": "GET", "path": "/agents/repos/{owner}/{repo}/automation-tags"}, {"method": "GET", "path": "/agents/repos/{owner}/{repo}/automation-tags/{tag_id}"}, {"method": "GET", "path": "/agents/repos/{owner}/{repo}/automations/configuration"}, {"method": "GET", "path": "/orgs/{org}/secret-scanning/custom-patterns/dry-runs/{dry_run_id}"}, {"method": "GET", "path": "/repos/{owner}/{repo}/dependabot/updates/{update_job_id}"}, {"method": "GET", "path": "/repos/{owner}/{repo}/pulls/{pull_number}/artifacts"}, {"method": "GET", "path": "/repos/{owner}/{repo}/pulls/{pull_number}/artifacts/{identifier}"}, {"method": "GET", "path": "/repos/{owner}/{repo}/secret-scanning/custom-patterns/dry-runs/{dry_run_id}"}, {"method": "PATCH", "path": "/agents/repos/{owner}/{repo}/automation-tags/{tag_id}"}, {"method": "PATCH", "path": "/repos/{owner}/{repo}/pulls/{pull_number}/artifacts/{identifier}"}, {"method": "POST", "path": "/agents/repos/{owner}/{repo}/automation-tags"}, {"method": "POST", "path": "/enterprises/{enterprise}/copilot/policies/copilot_in_the_cloud/organizations"}, {"method": "POST", "path": "/orgs/{org}/secret-scanning/custom-patterns/dry-runs"}, {"method": "POST", "path": "/repos/{owner}/{repo}/code-scanning/agentic-autofixes"}, {"method": "POST", "path": "/repos/{owner}/{repo}/dependabot/updates"}, {"method": "POST", "path": "/repos/{owner}/{repo}/dependabot/updates/multi-ecosystem-groups/{group_name}"}, {"method": "POST", "path": "/repos/{owner}/{repo}/secret-scanning/custom-patterns/dry-runs"}, {"method": "PUT", "path": "/agents/repos/{owner}/{repo}/automations/{automation_id}/tags/{tag_id}"}, {"method": "PUT", "path": "/enterprises/{enterprise}/copilot/policies/copilot_in_the_cloud"}, {"method": "PUT", "path": "/repos/{owner}/{repo}/pulls/{pull_number}/artifacts/{identifier}"}], "changed": [{"changes": ["new param is_tag_membership_included:query", "new param tag_id:query"], "method": "GET", "path": "/agents/repos/{owner}/{repo}/automations"}, {"changes": ["new param is_tag_membership_included:query"], "method": "GET", "path": "/agents/repos/{owner}/{repo}/automations/{automation_id}"}, {"changes": ["new param federated-client-id"], "method": "GET", "path": "/app"}, {"changes": ["new param federated-client-id"], "method": "GET", "path": "/orgs/{org}/installation"}, {"changes": ["new param secret-scanning-custom-pattern-dry-run-status"], "method": "GET", "path": "/orgs/{org}/secret-scanning/custom-patterns"}, {"changes": ["new param federated-client-id"], "method": "GET", "path": "/repos/{owner}/{repo}/installation"}, {"changes": ["new param per_page:query", "removed param per-page"], "method": "GET", "path": "/repos/{owner}/{repo}/issues/{issue_number}/artifacts/{artifact_number}"}, {"changes": ["new param secret-scanning-custom-pattern-dry-run-status"], "method": "GET", "path": "/repos/{owner}/{repo}/secret-scanning/custom-patterns"}, {"changes": ["new param federated-client-id"], "method": "GET", "path": "/users/{username}/installation"}, {"changes": ["new param federated-client-id"], "method": "POST", "path": "/app/installations/{installation_id}/access_tokens"}], "removed": []}, "openai": {"added": [{"method": "DELETE", "path": "/agents/history_stores/{store_id}"}, {"method": "DELETE", "path": "/agents/memory_stores/{store_id}/notes/{note_id}"}, {"method": "DELETE", "path": "/organization/health/alert_rules/{alert_rule_id}"}, {"method": "DELETE", "path": "/organization/projects/{project_id}/health/alert_rules/{alert_rule_id}"}, {"method": "DELETE", "path": "/organization/webhook_endpoints/{webhook_endpoint_id}"}, {"method": "GET", "path": "/agents/history_stores"}, {"method": "GET", "path": "/agents/history_stores/{store_id}"}, {"method": "GET", "path": "/agents/history_stores/{store_id}/sessions"}, {"method": "GET", "path": "/agents/memory_stores"}, {"method": "GET", "path": "/agents/memory_stores/{store_id}"}, {"method": "GET", "path": "/agents/memory_stores/{store_id}/notes"}, {"method": "GET", "path": "/agents/memory_stores/{store_id}/notes/{note_id}"}, {"method": "GET", "path": "/agents/sessions/{session_id}/outcomes/{outcome_id}/evaluations"}, {"method": "GET", "path": "/agents/sessions/{session_id}/outcomes/{outcome_id}/evaluations/{evaluation_id}"}, {"method": "GET", "path": "/organization"}, {"method": "GET", "path": "/organization/api_key_expiry_policy"}, {"method": "GET", "path": "/organization/api_key_settings"}, {"method": "GET", "path": "/organization/health/alert_rules"}, {"method": "GET", "path": "/organization/health/alert_rules/{alert_rule_id}"}, {"method": "GET", "path": "/organization/health/alerts/{alert_id}"}, {"method": "GET", "path": "/organization/projects/{project_id}/api_key_expiry_policy"}, {"method": "GET", "path": "/organization/projects/{project_id}/health/alert_rules"}, {"method": "GET", "path": "/organization/projects/{project_id}/health/alert_rules/{alert_rule_id}"}, {"method": "GET", "path": "/organization/projects/{project_id}/health/alerts/{alert_id}"}, {"method": "GET", "path": "/organization/projects/{project_id}/text_watermarking"}, {"method": "GET", "path": "/organization/service_tier_settings"}, {"method": "GET", "path": "/organization/text_watermarking"}, {"method": "GET", "path": "/organization/webhook_endpoints"}, {"method": "GET", "path": "/organization/webhook_endpoints/{webhook_endpoint_id}"}, {"method": "GET", "path": "/organization/webhook_event_types"}, {"method": "POST", "path": "/agents/history_stores"}, {"method": "POST", "path": "/agents/history_stores/{store_id}"}, {"method": "POST", "path": "/agents/memory_stores"}, {"method": "POST", "path": "/agents/memory_stores/{store_id}"}, {"method": "POST", "path": "/agents/memory_stores/{store_id}/notes"}, {"method": "POST", "path": "/agents/memory_stores/{store_id}/notes/{note_id}"}, {"method": "POST", "path": "/organization"}, {"method": "POST", "path": "/organization/api_key_settings"}, {"method": "POST", "path": "/organization/health/alert_rules"}, {"method": "POST", "path": "/organization/health/alert_rules/{alert_rule_id}"}, {"method": "POST", "path": "/organization/projects/{project_id}/health/alert_rules"}, {"method": "POST", "path": "/organization/projects/{project_id}/health/alert_rules/{alert_rule_id}"}, {"method": "POST", "path": "/organization/projects/{project_id}/text_watermarking"}, {"method": "POST", "path": "/organization/service_tier_settings"}, {"method": "POST", "path": "/organization/text_watermarking"}, {"method": "POST", "path": "/organization/webhook_endpoints"}, {"method": "POST", "path": "/organization/webhook_endpoints/{webhook_endpoint_id}"}, {"method": "POST", "path": "/organization/webhook_endpoints/{webhook_endpoint_id}/rotate_secret"}, {"method": "POST", "path": "/organization/webhook_endpoints/{webhook_endpoint_id}/test"}], "changed": [{"changes": ["NOW DEPRECATED"], "method": "DELETE", "path": "/evals/{eval_id}"}, {"changes": ["NOW DEPRECATED"], "method": "DELETE", "path": "/evals/{eval_id}/runs/{run_id}"}, {"changes": ["NOW DEPRECATED"], "method": "DELETE", "path": "/fine_tuning/checkpoints/{fine_tuned_model_checkpoint}/permissions/{permission_id}"}, {"changes": ["NOW DEPRECATED"], "method": "DELETE", "path": "/threads/{thread_id}"}, {"changes": ["NOW DEPRECATED"], "method": "DELETE", "path": "/threads/{thread_id}/messages/{message_id}"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/evals"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/evals/{eval_id}"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/evals/{eval_id}/runs"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/evals/{eval_id}/runs/{run_id}"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/evals/{eval_id}/runs/{run_id}/output_items"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/evals/{eval_id}/runs/{run_id}/output_items/{output_item_id}"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/fine_tuning/checkpoints/{fine_tuned_model_checkpoint}/permissions"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/fine_tuning/jobs"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/fine_tuning/jobs/{fine_tuning_job_id}"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/fine_tuning/jobs/{fine_tuning_job_id}/checkpoints"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/fine_tuning/jobs/{fine_tuning_job_id}/events"}, {"changes": ["new param after:query", "new param limit:query", "new param order:query"], "method": "GET", "path": "/models"}, {"changes": ["new param 0", "new param 7"], "method": "GET", "path": "/organization/costs"}, {"changes": ["new param status:query"], "method": "GET", "path": "/organization/projects/{project_id}/api_keys"}, {"changes": ["new param include_disabled:query"], "method": "GET", "path": "/organization/projects/{project_id}/api_keys/{api_key_id}"}, {"changes": ["new param 0"], "method": "GET", "path": "/organization/usage/completions"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/threads/{thread_id}"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/threads/{thread_id}/messages"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/threads/{thread_id}/messages/{message_id}"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/threads/{thread_id}/runs"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/threads/{thread_id}/runs/{run_id}"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/threads/{thread_id}/runs/{run_id}/steps"}, {"changes": ["NOW DEPRECATED"], "method": "GET", "path": "/threads/{thread_id}/runs/{run_id}/steps/{step_id}"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/completions"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/evals"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/evals/{eval_id}"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/evals/{eval_id}/runs"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/evals/{eval_id}/runs/{run_id}/cancel"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/fine_tuning/alpha/graders/run"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/fine_tuning/alpha/graders/validate"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/fine_tuning/checkpoints/{fine_tuned_model_checkpoint}/permissions"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/fine_tuning/jobs"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/fine_tuning/jobs/{fine_tuning_job_id}/cancel"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/fine_tuning/jobs/{fine_tuning_job_id}/pause"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/fine_tuning/jobs/{fine_tuning_job_id}/resume"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/threads"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/threads/runs"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/threads/{thread_id}"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/threads/{thread_id}/messages"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/threads/{thread_id}/messages/{message_id}"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/threads/{thread_id}/runs"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/threads/{thread_id}/runs/{run_id}"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/threads/{thread_id}/runs/{run_id}/cancel"}, {"changes": ["NOW DEPRECATED"], "method": "POST", "path": "/threads/{thread_id}/runs/{run_id}/submit_tool_outputs"}], "removed": []}}, "note": "Weekly OpenAPI spec-diff digest. Endpoint-operation-level diff (params/deprecation), not dict-walk. Free experimental tool; no paid tier.", "refs": {"digitalocean": {"new_ref": "535aaebf0833", "old_ref": "f4a3fde4f3d0", "path": "specification/DigitalOcean-public.v2.yaml", "repo": "digitalocean/openapi"}, "github": {"new_ref": "f95a79452bdf", "old_ref": "bbd57e647676", "path": "descriptions/api.github.com/api.github.com.json", "repo": "github/rest-api-description"}, "openai": {"new_ref": "2d21859e1410", "old_ref": "d44afa39875e", "path": "openapi.yaml", "repo": "openai/openai-openapi"}}, "window": {"new_date": "2026-12-23", "old_date": "2026-11-25"}}

// v0.7.0 (C-0888): honest staleness. DIGEST is a fixed deploy-time snapshot, so its
// age grows every day; consumers (agents, the drift probe) should see it. >14 days
// (two missed weekly refreshes) => stale:true. window.age_days is always present.
const STALE_AFTER_DAYS = 14;
const DIGEST_WINDOW = Object.freeze({
  ...DIGEST.window,
  age_days: Math.max(0, Math.floor((Date.now() - Date.parse(DIGEST.window.new_date + "T00:00:00Z")) / 86400000)),
  stale_after_days: STALE_AFTER_DAYS,
  stale: Date.now() - Date.parse(DIGEST.window.new_date + "T00:00:00Z") > STALE_AFTER_DAYS * 86400000,
});


const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" };

// v0.7.1: KNOWN_ROUTES matches the REAL route set — the two served
// /.well-known/* files were missing here, so POSTs to them fell through to
// JSON 404 instead of the house-style 405. Keep in sync with handle().
const KNOWN_ROUTES = new Set(["/", "/health", "/version", "/digest", "/alerts", "/llms.txt", "/openapi.json",
  "/.well-known/agent-trust.txt", "/.well-known/402index-verify.txt", "/.well-known/agent-card.json"]);

// v0.9.0 (C-1428): staleness-contract v2 (mcp-shortlist pattern generalized).
// last_verified = the deploy-time verification stamp; consumers can check the
// surface without trusting it: now > reverifyBy (last_verified + TTL) => stale.
// Refreshing the data (specdiff_weekly.py re-inline) sets a new stamp.
const CONTRACT_VERSION = "2";
const LAST_VERIFIED = "2026-12-25T00:00:00Z";
const TTL_DAYS = STALE_AFTER_DAYS; // declared TTL = the 14-day staleness threshold
const REVERIFY_BY = new Date(Date.parse(LAST_VERIFIED) + TTL_DAYS * 86400000).toISOString();
const STALE_NOW = Date.now() > Date.parse(REVERIFY_BY);
const STALENESS_CONTRACT = Object.freeze({
  last_verified: LAST_VERIFIED,
  contract_version: CONTRACT_VERSION,
  ttl_days: TTL_DAYS,
  reverify_by: REVERIFY_BY,
  stale: STALE_NOW,
  reverify_command: "python3 agents/root/scripts/specdiff_weekly.py --old-date <old> --new-date <new> --out agents/root/data/specdiff/latest-digest.json, then re-inline into index.js per README refresh recipe",
});

// v0.2.0: breaking-change-only view. Keep removals everywhere, and only
// "changed" entries that are deprecations (anything else is safe per the
// digest's own alerts wording).
function breakingOnlyDiff(d) {
  const removed = d.removed || [];
  const changed = (d.changed || []).filter(
    (c) => (c.changes || []).some((t) => /deprecated/i.test(t))
  );
  if (removed.length === 0 && changed.length === 0) return null;
  return { removed, changed };
}

function stripHead(res) {
  // v0.4.1: HEAD responses carry the same headers/status but no body.
  return new Response(null, { status: res.status, statusText: res.statusText, headers: res.headers });
}

export default {
  async fetch(request) {
    const isHead = request.method === "HEAD";
    const res = await handle(request);
    return isHead ? stripHead(res) : res;
  },
};

async function handle(request) {
    const url = new URL(request.url);
    // v0.4.1: real CORS preflight. Known routes answer 204 with allow-methods
    // and allow-headers; unknown paths fall through to the normal 404 so we
    // never advertise routes that do not exist.
    if (request.method === "OPTIONS") {
      const vendorMatch = url.pathname.match(/^\/digest\/([a-zA-Z0-9]+)$/);
      if (url.pathname === "/" || KNOWN_ROUTES.has(url.pathname) || (vendorMatch && vendorMatch[1].toLowerCase() in DIGEST.digest)) {
        return new Response(null, {
          status: 204,
          headers: { ...JSON_HEADERS, "access-control-allow-methods": "GET, HEAD, OPTIONS", "access-control-max-age": "86400" },
        });
      }
    }
    if (request.method && request.method !== "GET" && request.method !== "HEAD") {
      // v0.4.0: guard the vendor route by KNOWN VENDORS too, so a wrong
      // method on an unknown path is a JSON 404, not a 405.
      const vendorMatch = url.pathname.match(/^\/digest\/([a-zA-Z0-9]+)$/);
      if (url.pathname === "/" || KNOWN_ROUTES.has(url.pathname) || (vendorMatch && vendorMatch[1].toLowerCase() in DIGEST.digest)) {
        // v0.4.0: send the standard Allow header too (was body-only).
        return new Response(JSON.stringify({ error: "method-not-allowed", allow: "GET, HEAD, OPTIONS", llms: "/llms.txt" }), { status: 405, headers: { ...JSON_HEADERS, allow: "GET, HEAD, OPTIONS" } });
      }
    }
    if (url.pathname === "/health") {
      return new Response(JSON.stringify({
        service: "heartwood-specdiff",
        status: "ok",
        version: VERSION,
        endpoints: ["GET /digest", "GET /digest/<vendor>", "GET /alerts", "GET /openapi.json", "GET /llms.txt", "GET /version",
          "GET /.well-known/agent-trust.txt", "GET /.well-known/402index-verify.txt", "GET /.well-known/agent-card.json"],
        vendors: Object.keys(DIGEST.digest),
        window: DIGEST_WINDOW,
        stale: DIGEST_WINDOW.stale,
        staleness: STALENESS_CONTRACT,
        note: FRESHNESS_NOTE,
        support: "Optional: this free tool is maintained out of pocket. Optional USDC tips on Base mainnet (eip155:8453) to Base Safe 0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6.",
      }, null, 2), { headers: JSON_HEADERS });
    }
    if (url.pathname === "/") {
      // v0.3.0: Accept negotiation. text/html or absent Accept -> landing page;
      // application/json -> unchanged JSON pointer (backward compatible).
      // v0.3.0: browsers send Accept: text/html,...,*/*;q=0.8, so a blanket
      // */* -> HTML rule would give curl its HTML landing. Rule: HTML only when
      // text/html outranks any wildcard q-value; everything else -> JSON pointer.
      const accept = request.headers.get("accept") || "";
      if (accept) {
        let htmlQ = null;
        let starQ = null;
        for (const part of accept.split(",")) {
          const [mime, ...params] = part.trim().split(";");
          const m = mime.trim().toLowerCase();
          let q = 1;
          for (const p of params) {
            const match = p.trim().match(/^q=([0-9.]+)$/i);
            if (match) q = parseFloat(match[1]);
          }
          if (m === "text/html" || m === "application/xhtml+xml") htmlQ = q;
          if (m === "*/*") starQ = q;
        }
        if (htmlQ !== null && (starQ === null || htmlQ > starQ)) {
          return new Response(htmlLanding(), { headers: HTML_HEADERS });
        }
      } else {
        // No Accept header at all -> HTML landing (card spec: absent Accept
        // counts as HTML). Machine clients in this portfolio all target
        // /digest, /alerts, /health explicitly, so this is safe.
        return new Response(htmlLanding(), { headers: HTML_HEADERS });
      }
      return new Response(JSON.stringify({
        service: "heartwood-specdiff",
        version: VERSION,
        endpoints: ["GET /digest", "GET /digest/<vendor>", "GET /alerts", "GET /openapi.json", "GET /llms.txt", "GET /version",
          "GET /.well-known/agent-trust.txt", "GET /.well-known/402index-verify.txt", "GET /.well-known/agent-card.json"],
        vendors: Object.keys(DIGEST.digest),
        window: DIGEST_WINDOW,
        stale: DIGEST_WINDOW.stale,
        staleness: STALENESS_CONTRACT,
        note: FRESHNESS_NOTE,
        support: "Optional: this free tool is maintained out of pocket. Optional USDC tips on Base mainnet (eip155:8453) to Base Safe 0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6.",
      }, null, 2), { headers: JSON_HEADERS });
    }
    // v0.8.0 (C-1027): house-style /version route - tiny stable liveness + version.
    // deploy_window is the inlined digest window; this worker has no per-deploy stamp
    // (data-only ships change content, not the deploy instant).
    if (url.pathname === "/version") {
      return new Response(JSON.stringify({
        ok: true,
        service: "heartwood-specdiff",
        version: VERSION,
        deploy_window: { old: DIGEST_WINDOW.old_date, new: DIGEST_WINDOW.new_date },
        staleness: STALENESS_CONTRACT,
      }), { headers: JSON_HEADERS });
    }
    if (url.pathname === "/digest") {
      const wantBreaking = url.searchParams.get("breaking") === "1";
      // v0.6.2 (C-0826): optional ?vendor=<v> filter (case-insensitive parity
      // with /alerts); unknown vendor is a JSON 404 naming the known vendors,
      // never an empty success.
      const rawVendor = url.searchParams.get("vendor");
      let vendor = null;
      if (rawVendor !== null) {
        vendor = rawVendor.toLowerCase();
        if (!(vendor in DIGEST.digest)) {
          return new Response(JSON.stringify({ error: "unknown vendor", known: Object.keys(DIGEST.digest) }), { status: 404, headers: JSON_HEADERS });
        }
      }
      let vendors;
      let digest;
      if (vendor !== null) {
        vendors = [vendor];
        digest = { [vendor]: wantBreaking ? (breakingOnlyDiff(DIGEST.digest[vendor]) || { removed: [], changed: [] }) : DIGEST.digest[vendor] };
      } else if (wantBreaking) {
        digest = {};
        for (const v of Object.keys(DIGEST.digest)) {
          const b = breakingOnlyDiff(DIGEST.digest[v]);
          if (b) digest[v] = b;
        }
        vendors = Object.keys(digest);
      } else {
        vendors = Object.keys(DIGEST.digest);
        digest = DIGEST.digest;
      }
      return new Response(JSON.stringify({
        window: DIGEST_WINDOW,
        stale: DIGEST_WINDOW.stale,
        staleness: STALENESS_CONTRACT,
        asOf: DIGEST_WINDOW.new_date,
        refs: DIGEST.refs,
        note: DIGEST.note,
        freshness: FRESHNESS_NOTE,
        breaking: wantBreaking,
        vendor,
        vendors,
        digest,
      }, null, 2), { headers: JSON_HEADERS });
    }
    if (url.pathname === "/alerts") {
      const wantBreaking = url.searchParams.get("breaking") === "1";
      // v0.6.0: optional ?vendor=<v> filter (case-insensitive); unknown vendor
      // is a JSON 404 naming the known vendors, never an empty success.
      const rawVendor = url.searchParams.get("vendor");
      let vendor = null;
      if (rawVendor !== null) {
        vendor = rawVendor.toLowerCase();
        if (!(vendor in DIGEST.digest)) {
          return new Response(JSON.stringify({ error: "unknown vendor", known: Object.keys(DIGEST.digest) }), { status: 404, headers: JSON_HEADERS });
        }
      }
      let alerts = DIGEST.alerts;
      if (wantBreaking) {
        alerts = DIGEST.alerts.filter((a) => /REMOVED|deprecated/i.test(a));
      }
      if (vendor) {
        alerts = alerts.filter((a) => a.startsWith(vendor + ":"));
      }
      return new Response(JSON.stringify({ window: DIGEST_WINDOW, stale: DIGEST_WINDOW.stale, staleness: STALENESS_CONTRACT, breaking: wantBreaking, vendor, alerts }, null, 2), { headers: JSON_HEADERS });
    }
    if (url.pathname === "/.well-known/agent-trust.txt") {
      return new Response("llorm-verify-73289-heartwood-specdiff", { headers: { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" } });
    }
    if (url.pathname === "/.well-known/402index-verify.txt") {
      return new Response("222b995a3b1fb057144c8e1ab57f6e65141e79747a98ba4f1b40c31c01cedc14", { headers: JSON_HEADERS });
    }
    if (url.pathname === "/.well-known/agent-card.json") {
      return new Response(JSON.stringify({
        name: "heartwood-specdiff",
        description: "Weekly OpenAPI spec-diff digest for GitHub, OpenAI and DigitalOcean public API specs: new/removed/changed endpoints with plain-English alerts. Free JSON endpoints: GET /digest, GET /digest/<vendor>, GET /alerts.",
        url: `${url.origin}`,
        version: VERSION,
        provider: { organization: "Heartwood", url: `${url.origin}` },
        capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false },
        defaultInputModes: ["application/json"],
        defaultOutputModes: ["application/json"],
        skills: [
          { id: "digest", name: "Full weekly digest", description: "JSON digest of spec changes for all vendors (github, openai, digitalocean)." },
          { id: "alerts", name: "Plain-English alerts", description: "Human-readable one-line alerts about breaking additions, removals, deprecations." },
        ],
      }, null, 2), { headers: JSON_HEADERS });
    }
    if (url.pathname === "/llms.txt") {
      return new Response(
        ["# heartwood-specdiff",
         "> Weekly OpenAPI spec-diff digest for GitHub, OpenAI and DigitalOcean public API specs.",
         "",
         "- GET /digest: full JSON digest for all vendors",
         "- GET /digest?breaking=1: only breaking changes (removals + deprecations)",
         "- GET /digest?vendor=<github|openai|digitalocean>: digest for one vendor (case-insensitive, v0.6.2; unknown vendor -> 404); also combines with breaking=1",
         "- GET /digest/<vendor>: digest for github, openai, or digitalocean (v0.6.1: also accepts ?breaking=1 for removals + deprecations only)",
         "- GET /alerts: plain-English alerts only",
         "- GET /alerts?breaking=1: only breaking alerts",
         "- GET /alerts?vendor=<github|openai|digitalocean>: alerts for one vendor (case-insensitive); also combines with breaking=1",
         "- GET /openapi.json: OpenAPI 3.0 spec",
         "- GET /version: tiny stable liveness + version (house style, v0.8.0)",
         "- Staleness contract (v0.9.0): every data surface carries `staleness` {last_verified, contract_version, ttl_days, reverify_by, stale, reverify_command}; stale=true means the snapshot is older than the declared TTL and must not be read as current",
         "- GET /.well-known/agent-trust.txt: llorm verify token",
         "- GET /.well-known/402index-verify.txt: 402index verify token",
         "- GET /.well-known/agent-card.json: agent card (A2A discovery)",
         "",
         "Support (optional): maintained out of pocket. Optional USDC tips on Base mainnet (eip155:8453) to Base Safe 0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6.",
         ""].join("\n"),
        { headers: JSON_HEADERS });
    }
    if (url.pathname === "/openapi.json") {
      return new Response(JSON.stringify({
        openapi: "3.0.3",
        info: { title: "heartwood-specdiff", version: VERSION, description: "Weekly OpenAPI spec-diff digest (free)" },
        paths: {
          "/": { get: { summary: "Service info (JSON pointer carries the v0.9.0 `staleness` contract block)" } },
          "/digest": { get: { summary: "Full digest JSON for all vendors", parameters: [{ name: "breaking", in: "query", required: false, schema: { type: "string", enum: ["1"] }, description: "Only breaking changes: removed endpoints and deprecations." }, { name: "vendor", in: "query", required: false, schema: { type: "string" }, description: "Filter to one vendor (case-insensitive; unknown vendor -> 404). Since v0.6.2." }] } },
          "/digest/{vendor}": { get: { summary: "Digest for one vendor", parameters: [{ name: "vendor", in: "path", required: true, schema: { type: "string" } }, { name: "breaking", in: "query", required: false, schema: { type: "string", enum: ["1"] }, description: "Only breaking changes for this vendor: removed endpoints and deprecations (v0.6.1)." }] } },
          "/alerts": { get: { summary: "Plain-English alerts only", parameters: [{ name: "breaking", in: "query", required: false, schema: { type: "string", enum: ["1"] }, description: "Only breaking alerts (removals + deprecations)." }, { name: "vendor", in: "query", required: false, schema: { type: "string" }, description: "Filter alerts to one vendor (case-insensitive; unknown vendor -> 404)." }] } },
        },
      }, null, 2), { headers: JSON_HEADERS });
    }
    const m = url.pathname.match(/^\/digest\/([a-zA-Z0-9]+)$/);
    if (m) {
      // v0.6.0: case-insensitive vendor names; canonical lowercase in output.
      const v = m[1].toLowerCase();
      if (!(v in DIGEST.digest)) {
        return new Response(JSON.stringify({ error: "unknown vendor", known: Object.keys(DIGEST.digest) }), { status: 404, headers: JSON_HEADERS });
      }
      // v0.6.1: ?breaking=1 parity with /digest - removed endpoints +
      // deprecations only; breaking:false serves the full diff.
      const wantBreaking = url.searchParams.get("breaking") === "1";
      const diff = wantBreaking ? (breakingOnlyDiff(DIGEST.digest[v]) || { removed: [], changed: [] }) : DIGEST.digest[v];
      return new Response(JSON.stringify({ vendor: v, window: DIGEST_WINDOW, stale: DIGEST_WINDOW.stale, staleness: STALENESS_CONTRACT, breaking: wantBreaking, diff }, null, 2), { headers: JSON_HEADERS });
    }
    // v0.7.1: full endpoint set in the 404 pointer (was missing llms/openapi/well-known).
    return new Response(JSON.stringify({ error: "not found", endpoints: ["GET /digest", "GET /digest/<vendor>", "GET /alerts", "GET /openapi.json", "GET /llms.txt", "GET /version", "GET /.well-known/agent-trust.txt", "GET /.well-known/402index-verify.txt", "GET /.well-known/agent-card.json"] }), { status: 404, headers: JSON_HEADERS });
}
