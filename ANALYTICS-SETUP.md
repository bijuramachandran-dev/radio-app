# Taranga Radio privacy-first analytics (staged branch)

This branch is deliberately separate from `main`. No public counter is added.

## Data model
- Daily aggregate counters only; no raw event log, IP, cookie, account, or persistent device ID is stored by these functions.
- Search phrases are normalised and rejected if they look like an email address, URL, or phone number. Reports suppress search terms with fewer than three searches.
- Data retention: an authenticated cleanup endpoint is available at `POST /api/maintenance/cleanup`. It deletes rows older than 12 months and requires `Authorization: Bearer <ANALYTICS_REPORT_TOKEN>`. Pages Functions do not run on a schedule by themselves; configure a trusted external scheduler to POST to this endpoint monthly, or run `DELETE FROM daily_metrics WHERE day < date('now','-12 months');` manually in D1. Never put the token in a public URL or client-side code.
- Country is counted as daily totals (`country_*` metrics) from Cloudflare's `request.cf.country`, never combined with station or search term. The report groups countries with fewer than 5 events as "Other".
- Precise location, advertising IDs, and cross-site identifiers are not collected.
- Note: Cloudflare and hosting infrastructure may process standard request metadata independently. This application code does not persist it.

## Cloudflare Pages setup
1. Create D1 database `taranga-radio-stats`.
2. Execute `schema.sql` in the D1 console.
3. In Pages project `taranga-radio`, Settings -> Functions -> D1 database bindings, add binding name `DB` pointing to that database.
4. Add secret `ANALYTICS_REPORT_TOKEN` in Pages environment variables (Production and Preview as appropriate). Generate a long random secret; never commit it.
5. Deploy this branch as a Preview first. Verify `/api/track`, authenticated `/api/report?from=YYYY-MM-DD&to=YYYY-MM-DD`, and authenticated `POST /api/maintenance/cleanup`.
6. Only merge to `main` after preview and privacy-policy review.

## Excel report
The authenticated report endpoint emits an Excel-readable multi-sheet SpreadsheetML workbook (.xls): Summary, Daily detail, Station popularity, Search demand, Countries. Request:
`GET /api/report?from=2026-12-01&to=2026-12-31` with header `Authorization: Bearer <ANALYTICS_REPORT_TOKEN>`.
Do not publish or share the token. This is an owner-only endpoint, not a public dashboard.

## Android
The Android app opens the website, so `analytics.js` records it too. Events are labelled `android` when the page is opened by the app package, and `app_launch` is sent instead of `visit`. No persistent installation IDs are used.
