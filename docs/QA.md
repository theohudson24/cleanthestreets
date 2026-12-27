# Review and verification

Windows, Node 22.16.0, npm 10.9.2, Prisma 4.16.2, PostgreSQL 15.15 in an isolated Docker container, Next 16.5.3 production server and headless Playwright Chromium. No production credentials or database were used.

## Security and performance milestone

Local verification on December 25, 2026. These results supersede earlier settings. See [security controls and residual risks](SECURITY.md) and [measurements](PERFORMANCE.md).

| Check | Result |
|---|---|
| Backup and preservation | Took separate custom-format backups of cts_map and cts_test and restored into isolated databases. Checked the migration ledger and applied all eight migrations on a new test DB. Compared counts and order-independent row digests again before resuming the worker. User, Report, ReportEvent, Session, ReportImage, Observation, Source, SyncRun and Upload matched both baselines. This comparison excludes transient throttle counters. |
| Inventory | cts_map had 35,353 reports, 35,353 events, eight sources and 31 runs. cts_test had 14 accounts, 14 sessions, four reports and 17 events. Local review routes and the national map returned 200 with 4,043 active results at the final check. |
| Build | npm run verify passed lint, policy, 12 unit groups, production build and redacted secret checks. npm audit --audit-level=low reported no known vulnerabilities. The scan flagged five historical blobs with default DB settings. See rotation instructions before reuse. No OS vulnerability scan was performed. |
| Containers | Docker Compose build --pull --no-cache app ran npm ci and built on Node 22.24.0. After recreation the isolated login and stored photo survived. Health showed the SF feed OK. The temporary stack was stopped with volumes retained. |
| Database and sync | npm run test:db passed grouping and filtering with 10k fixtures, concurrency controls, invalid records, missing rows, status transitions, rollback, recovery and cleanup. Dry runs reached all eight enabled releases. The review worker restarted and health reported eight OK with none stale. Houston and Philadelphia remain disabled. No uninterrupted day-long cycle was measured. |
| Security | Tests on loopback covered CSP nonce rotation, CSRF, invalid origins, anonymous and expired sessions, password revocation, role and ownership restrictions, malformed bodies, query bounds, duplicate submissions and observations, response privacy and absence of a sync route. 24 parallel local searches produced 20 successes and four 429s with Retry-After. One more request after process restart returned 429, then 200 after test-only expiry. |
| Smoke and images | Local smoke passed signup, profile, password change, logout, throttling, moderation, owner and non-owner actions, image claims, hidden media, deletion and invalid files. Unit fixtures cover oversized decoded dimensions and redirect validation. Earlier persistence and restore checks are recorded below. |
| Browser | A location interaction timed out during Docker image extraction. The standalone repeat passed without browser issues. Tested search, clustering, filters, refresh recovery, offline/online, back and forward, GPS failure states, draft and photo, authentication, publishing, observations, history, profile and deletion. |
| Accessibility | Zero axe violations for selected WCAG A/AA tags on map, list, detail, mobile and report. Layout checks passed 320×640, 375×812, 430×932, 768×1024, 1366×768, 1440×900 and 1920×1080. Inspected desktop map, mobile detail and report captures with local placeholder tiles. Full manual accessibility and real tile rendering remain unverified in this milestone. |

### Repeat on disposable fixtures

1. Use a separate checkout or stop servers that share the build directory. Follow the [fresh setup](../README.md), install Playwright Chromium, then run npm run verify and npm audit. The history scan needs Git metadata. For a clean container build use docker compose --env-file .env.local build --pull --no-cache app.
2. Create an empty cts_security_test on 127.0.0.1. Set DATABASE_URL to this isolated DB, APP_URL and APP_ORIGIN to http://localhost:3148 and TRUST_PROXY=false in the test environment. Run npm run prisma -- migrate deploy and npm run test:db. Use NODE_ENV=test and a private random LOCAL_ADMIN_PASSWORD of 16–72 ASCII characters for npm run prisma:seed once. Keep that password only in the smoke-test terminal. Remove the NODE_ENV override before running the built server. Include an imported fixture on the test copy to exercise conditional official moderation cases.
3. Start npm start -- -H localhost -p 3148 on the same disposable DB. Run npm run test:security. Restart this server and run npm run test:security -- --resume within 60 seconds of the burst. Run npm run smoke:local. The suites create users and change fixture state. Never point them at preserved data. Repeated runs may hit legitimate hourly limits.
4. Use a second server on http://localhost:3149 with a populated map copy and matching APP_ORIGIN. Set MAP_URL to that address in the test terminal. Confirm APP_URL is still the disposable write server before npm run e2e. Browser tests substitute local tile responses. For performance, stop the test server and follow the separate [benchmark procedure](PERFORMANCE.md).

## Earlier keyless regression checks

These checks predate the security milestone. The two existing databases were backed up separately. All nine compared tables matched by record count and digest before and after migration. These checks used loopback only.

| Check | Evidence |
|---|---|
| Dependency control | npm run audit:policy passed for 452 lock entries with negative credential, configuration and network probes. npm audit reported zero vulnerabilities. |
| Install and build | Random local setup password matched the DB URL. Node lint, unit tests (8), production build and Prisma generate, validate, migrate status and db:test passed. Clean Docker build ran npm ci without private env files and applied all eight migrations to a new PostgreSQL volume. |
| Upgrade | Restored pre-upgrade archives and applied migration eight. Preserved 35,353 imported reports, 35,353 report events, 14 test accounts, 14 sessions and four test reports across both databases. Verified a previous moderator password hash on a restored copy. No production database accessed. |
| Data | npm run test:db passed through 10,000 synthetic rows, grouping, filtered totals, advisory locks, stale publication, recovery, repair, reopening, missing records and expired-photo cleanup. SF live dry run returned 72. Review health showed eight active feeds and no unfinished runs. |
| Worker | With no browser open, a fresh Compose worker imported 793 SF requests. An immediate worker --once tick skipped the feed. One SyncRun remained after restart. The eight-source review worker was resumed separately. |
| Photo persistence | Created a test account, report and real JPEG upload on the clean stack. Confirmed WebP, stripped metadata, exact byte digest and sign-in again after full stack restart and after app and worker recreation. Ten pending uploads allowed, eleventh blocked. A separate pg_restore retained all 11 image digests and 794 reports. Expiring the ten unattached test photos on that copy retained the linked one. Tested offline restoration of a synthetic legacy ID while preserving its URL. |
| Security and account | Extended npm run smoke:local passed with CSRF, profile edits, password change, ownership, invalid content and size, anonymous upload denial, pending and hidden photo 404s, cross-user claim denial, single-use claims, moderation, deletion, filters, imported read-only behavior and rate limits. |
| Browser | Playwright Chromium passed on both the isolated Node and clean Compose write servers with the review map. Checked tile URL and credit, forced outage and retry, zoom, clustering, city/state/ZIP, keyboard input, failure handling, GPS permission scenarios, manual correction, auth draft recovery, bad then valid PNG, published photo decode and deletion. A focus race in the initial test was corrected by waiting for the panel to return focus. |
| Accessibility and layout | Zero automated axe violations across map, list, detail, mobile and report screens for selected WCAG A/AA tags. No control overlap at widths 320, 375, 430, 768, 1366, 1440 and 1920. |
| Address service | Live Census sample 4600 Silver Hill Rd, Washington, DC 20233 matched. Three repeated lookups left the shared throttle counter unchanged. Full state and abbreviation returned matching local results. |

OSM public tiles were intercepted before navigation and replaced with a neutral local raster for automated tests. Find the latest generated checks in ignored tmp/keyless. For a normal interactive review open the map, check road and label visibility, verify the attribution link, drag or zoom and open a marker. Do not preload or automate public tiles.

## Historical redesign baseline

|Check|Result|
|---|---|
|npm ci, npm audit, npm run prisma:generate|Passed with zero reported dependency vulnerabilities on the installed lock. The original Next 15.5.14 audit had critical issues including a [Windows server advisory](https://github.com/advisories/GHSA-p293-qw3h-jr36).|
|npm run prisma -- migrate deploy and migrate status|Passed on clean cts_map and cts_test upgraded from five migrations to seven. Original test IDs 1 and 2 retained descriptions, reported/fixed state and ownership. No production upgrade attempted.|
|npm run lint, npm run build, npm start|Passed. Both localhost instances served the production build. The synthetic test server is stopped after testing.|
|docker compose --profile sync config --quiet and docker compose build app|Passed. Image configured as node user, npm start, no automatic seed. Linux image built before final presentation changes. Did not run a production container stack.|
|npm test|Eight passing groups. Return destinations, boundaries, bounds, adapter fixtures, status rules, conflicting versions, annual discovery, retry, signature fields, provider transport and cleanup.|
|node tests/database.mjs|Passed. Advisory locks, failure recovery and watermark preservation, stale and uncovered areas, empty filters, repair, reopening, missing rows, distinct conflicting neighbors and complete viewport results. Synthetic scale rows rolled back.|
|npm run smoke:local|Passed. Signup, signin, CSRF, rate limits, password change, profile, ownership, signed-out protection, imported read-only enforcement, admin hide/restore, observation deduplication, metadata rejection, concurrent retry and deletion.|
|npm run sync and npm run health|Eight verified feeds healthy on review. [Ledger](RUNS.md) and [source register](SOURCES.md). Full reconciliation was idempotent. A subsequent SF incremental dry run screened 72 records. Local worker started and first tick checked. No full daily interval or deployed scheduler observed.|
|npm run e2e|Passed against live tiles and the imported map plus a separate test database for writes. Search results and keyboard selection, empty and failed searches, denied/unanswered/unavailable location, GPS and correction, signup with retained draft and file, failed upload recovery, publish without photo, observation, edit, deletion and responsive layout.|
|Accessibility|Zero axe violations for the tested WCAG A/AA rule tags on map, list, detail, mobile and reporting. Tab navigation reached search, filters, report, menu and View list. Escape restored focus to View list. Keyboard detail selection and the search flow passed. A failed target-size check led to extra marker separation and a passing rerun. This is partial evidence, not conformance certification.|
|Viewport matrix|320×640, 375×812, 430×932, 768×1024, 1366×768, 1440×900 and 1920×1080 checked for control overlap, viewport bounds, filter sheet reflow and Escape. Screenshots inspected. Forced tile outage exposed retry and usable list. A live Census numbered address returned a mapped position.|

### Earlier timings

One final 1366×768 loopback run measured LCP 656 ms and CLS 0. A 375×812 Chromium run with 80 ms emulated latency, 5 Mbps down and 1.5 Mbps up measured LCP 1,172 ms, CLS 0, Chicago search results 216 ms, selected-place query 325 ms and pan-to-response 535 ms. Largest observed Event Timing interaction was 16 ms in this short sample. No field INP or production network claims. Timings fluctuate with the tile service and machine.

PostgreSQL test inserted road coordinates spread over the Denver area in a rolled-back transaction. The broad bound queries for 28, 100, 1,000 and 10,000 rows took 14, 4, 7 and 31 ms in one run. The narrower 6,591-row zoomed query took 38 ms. Last-page retrieval at 10,000 took 33 ms. The sum of returned group sizes matched each total. Example live request at /api/map?south=13&north=70&west=-180&east=-62&zoom=4 returned 4,044 active results. Filtered Failed repair showed 56 nationally during keyboard review.

## Reproduce keyless tests

Use the disposable fixture procedure above. In a fresh checkout run npm ci and npm run prisma:generate before building. Never use a preserved installation for write tests. Supply the moderator password to the seed and smoke processes only. Start the production build in a separate environment without LOCAL_ADMIN_PASSWORD. Use separate browser and benchmark databases to avoid shared throttle state. Set up synthetic source-backed map data near San Diego and clusters around Austin and San Francisco. The benchmark script accepts only its dedicated loopback database names. Do not automate public tile requests.

### Remaining checks

Live public OSM raster delivery, a separately installed tile renderer, public DNS and TLS, proxy behavior, real devices and screen readers, manual 200–400% zoom, a full daily scheduling interval and field performance remain unverified. The current review used Chromium only. No production deployment or human study was performed. No existing legacy photos were available to recover.

## Historical screenshots

The six previous basemap captures remain local pending visual privacy and redistribution review. New QA uses synthetic tile images.

## Owner usability checklist

Recruit five to eight first-time users across phone and desktop. Observe without coaching and record time, task success, interpretation errors and blockers.

- After five seconds, ask what the map does.
- Find a city and inspect a public report. Ask who published it and whether a closed request proves repair.
- Deny location permission, recover with search, then correct a pin.
- Check nearby reports and submit a different issue on a test server. Pause for sign-in and resume.
- Find the new report under My reports and edit it.
- Repeat a core task using only a keyboard. Check large text, real mobile keyboards and screen readers.

Proposed targets are 80% first-screen comprehension, 90% unassisted core completion, under one minute after location selection excluding account and upload time, and no critical accessibility or status misunderstandings. These are goals for the study.

## Independent checks on 2026-12-26

Use the [latest gate](SECURITY-AUDIT.md) for publication decisions. npm ci and Prisma generation ran in a separate file copy without private configuration. The clean build scanned 275 output files for unique database canaries with zero matches. Tested selected HTTP responses separately. npm run verify passed including 13 tests. The strict release scan fails on historical and index content.

Disposable PostgreSQL 15 used loopback only and temporary storage. The web process used a non-owner login with table grants. The test driver, migrations and fixtures used the disposable owner. A second fixture applied the first five SQL migrations, inserted synthetic legacy reports and an image reference, then applied the final three in order. Checked the mapped and archived records and reference. A synthetic pg_dump and pg_restore round trip preserved report, user and migration counts. No preserved DB was opened.

The HTTP suite, restart within the same window, admin smoke, worker cleanup/health and database tests passed. The 24 concurrent requests used varying forwarded headers with trust disabled. Twenty succeeded and four received 429. A missing fixture database produced 503 on the protected read. The browser fixture needed municipal-style records near San Diego and Austin clusters. A shared benchmark quota was isolated in a separate database. A dense viewport exposed a marker partially covered by map controls. The repeated test passed after the marker fix. Chromium with intercepted tiles reported zero axe violations across five tested states and zero layout collisions at seven widths from 320 to 1920. Manual accessibility work remains open.

The ordinary verification command reports historical indicators. Run npm run audit:release independently and treat any nonzero exit as a stop. Use the optional hooks described in [SECURITY.md](../SECURITY.md). No exact staged or committed release exists for a final checkout.

## Registration follow-up

For accepted registration requests expect HTTP 202, generic sign-in instructions, no account payload and no session cookie. Test a case-normalized duplicate with different credentials. Verify anonymous access stays denied and only the original credentials sign in. The security suite now checks the timing floor, response shape and unchanged display name. Browser automation performs the separate sign-in and checks draft and attachment retention. The smoke and measurement scripts also sign in explicitly. Use separate synthetic databases if additional runs consume the shared client budget. Keep every throttle enabled.
