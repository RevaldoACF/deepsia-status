# Deepsia Status

Status page and uptime monitoring for **Deepsia** services (`api.deepsia.my.id`, `chat.deepsia.my.id`, and `console.deepsia.my.id`), powered by [Upptime](https://upptime.js.org) and GitHub Actions.

<!--live-status-->

## Architecture

Zero-build static site served directly from GitHub Pages using native ES Modules:

- `index.html` — Page shell and accessible markup.
- `assets/styles.css` — Design tokens (light/dark), responsive layout, and CSS intro animations.
- `assets/js/config.js` — Single source of truth for monitored services, thresholds, and endpoints.
- `assets/js/api.js` — Timeout-aware fetch with local → raw GitHub fallback and `sessionStorage` caching.
- `assets/js/parsers.js` — Pure YAML, issue metadata, service matching, and state resolution helpers.
- `assets/js/formatters.js` — Date, duration, relative time, and stale telemetry formatters.
- `assets/js/ui.js` — DOM rendering, popover positioning, keyboard/touch handling, and pagination clamping.
- `assets/js/main.js` — App initialization, manual refresh, and visibility-aware auto-refresh.
- `.upptimerc.yml` — Upptime monitor configuration (checked every 5 minutes).
- `history/` — Auto-generated Upptime telemetry (`summary.json` and `<slug>.yml`).

## Local Development

Requires Node.js (zero external packages needed):

```bash
# Start local preview server on http://localhost:4173
npm run dev

# Validate config consistency and run unit tests
npm run check
```

## Adding a New Service

Update these two files so they stay in sync:

1. Add the endpoint under `sites` in `.upptimerc.yml`.
2. Add the matching entry (`slug`, `name`, `host`, `url`, `aliases`) to `SERVICES` in `assets/js/config.js`.
3. Run `npm run check:config` to verify both files match.

## Updating Status Manually

1. **Automated (Down / Up):** Upptime checks every endpoint every 5 minutes via GitHub Actions and opens/closes issues automatically.
2. **Maintenance / Manual Incident:** Open a GitHub Issue using the **Scheduled Maintenance** or **Incident Report** template. Close the issue once resolved.

For precise date highlighting on the 60-day bar chart, include HTML comment metadata in the issue body:

```html
<!-- affected: api, console -->
<!-- start: 2026-12-20T01:00:00Z -->
<!-- end: 2026-12-20T02:00:00Z -->
```
