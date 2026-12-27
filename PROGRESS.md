# CleanTheStreets implementation checkpoint

Working locally on feature/road-surface-redesign. No deployment, push, merge or production database access.

1. Baseline and safeguards (in progress). Clean HEAD 805dedf2ef886ebcd8d33498f26b55b7c5cac57a matched freshly fetched origin/main. No repository AGENTS.md. theme-makeover included, profile-page 8ad3080 diverges 1/1. Adapt password verification, timestamp and settings, omit the theme switcher. Source confirms first-page map, unsafe returns, permissive image metadata, seeding and geolocation issues. Node 22.16, npm 10.9, Windows. npm run lint passed with hook/image warnings, npm run build passed. db:test and smoke:local initially failed with Docker and localhost offline. npm audit --omit=dev reported 7 affected packages including critical Next. Use isolated Postgres for migration, smoke and load tests.
2. Additive schema, status/age policy, licensed feed verification and imports, recurring worker and health. No records imported yet.
3. Viewport SQL, search, map, list, details, observations and provenance.
4. Responsive shell, drafts, photos, auth/account, help and privacy.
5. Run clean install, migration and upgrade, lint/build, automated tests, real imports, performance and browser review. Update README, source evidence, screenshots and owner checklist. Record unverified dependencies explicitly.

### Stage 1
Isolated container cts-redesign-test at 127.0.0.1:55438, database cts_test (local secret in ignored private local configuration). Original five migrations passed on PostgreSQL 15.15. Seed first failed P2022 because a stale generated client expected passwordUpdatedAt. After npm run prisma:generate the baseline seed and entire original smoke passed. Generated two additive migrations from saved baseline, shared taxonomy and strict return helper, proxy/CSRF and shared rate buckets, profile password route revoking other sessions. Removed automatic seed and default passwords. Next 16 upgrade in progress. Wire return helper in stage 4, test migrations and new security contracts in stage 5.

### Stage 2
Both migrate deploy paths passed, cts_map initialized clean, cts_test upgraded with original smoke data. npm audit fix reported 0 issues. npm run sync -- nyc,sf,austin,waymo,chi,la,sd --full imported 34,226 records into cts_map. NYC 9,754 accepted / 5,112 missing coordinates, SF 793, Austin 981, Waymo 139, Chicago 7,441 / 21 rejected, LA 11,182 / 17 rejected, San Diego 3,936. Six non-NYC repeat imports inserted and updated zero. See SyncRun for per-status totals and timestamps. Worker implemented but no production configuration. Philadelphia stale, Houston lacks affirmative reuse permission, Seattle license scope under review. GeoNames US dataset prepared, city/ZIP search local, Census address lookup. Windows PowerShell local test setup uses $env:DATABASE_URL="postgresql://postgres:$((Get-Content -Raw private local configuration).Trim())@127.0.0.1:55438/cts_map" (switch to cts_test for synthetic tests).

### Stage 3
NYC repeat added zero rows. Viewport SQL over cts_map returned 4,020 active in six national clusters at zoom 4. Map, search, report details, owners, site moderation and observation routes wired. All city sync precedes client updates by at most the 60s refresh once committed, subject to browser/network availability. Check responsive layouts, navigation, DTOs and failure paths next.

### Stage 4
Replaced global chrome and old dashboard components, shared workspace on /, /map, /report, /issue/[id], simplified profile/auth and data pages. npm run build and seven unit suites passed. Live US Census sample returned 4600 Silver Hill Rd. First browser check exposed PostgreSQL 22P03 after mixed integer/decimal binds and mobile grid wrapping. Patched both. Next rerun lint, Chromium, migrations, smoke and scale checks. No Cloudinary credentials in local config.

### Verification in progress
Seattle open data group verified. Final full import totals 35,353 records, 4,044 active as of 04:43 UTC. All eight repeat imports produced 0 inserts and changes. Fixed PostgreSQL timestamp handling for Windows and viewport parameter binding. npm ci, npm audit (0), Prisma generate/status, npm run lint, npm test, node tests/database.mjs, docker compose --profile sync config --quiet and docker compose build app passed. First browser pass and visual review done. Rerun final smoke, browser tests and screenshots on ports 3148/3149 after rebuild, then verify docs and Git.

### Stage 5 complete for local review

Branch feature/road-surface-redesign. Local production build at http://localhost:3149 uses cts_map (35,353 stored, 4,044 active). Node worker started with sd,sf,austin,waymo,chi,nyc,la,sea. Web and worker PIDs logged in ignored tmp/3149.pid and tmp/worker.pid. The worker logs to tmp/worker.log and tmp/worker-error.log. These processes depend on the local machine and do not auto-start at boot. Stop only the matching processes after verifying command lines. The synthetic server on 3148 is stopped. The two databases remain separate in cts-redesign-test.

Final npm ci, audit, prisma generate/status, lint, eight unit groups, build, local startup, smoke, tests/database.mjs, Playwright and five axe scans passed. Reviewed desktop and mobile images after fixing dense marker targets, duplicate address text, mobile grid and stale tile warnings. Forced tile failure and keyboard checks passed. Original two test report IDs, descriptions, ownership and status survived upgrade. [QA](docs/QA.md) includes timings and rerun steps. [README](README.md) covers installation and release, [source register](docs/SOURCES.md) and [ledger](docs/RUNS.md) hold integration evidence.

Pending external work is restricted to the checks documented in QA and source register, including Cloudinary test credentials, Houston permissions, Philadelphia license and data recency, actual hosted domain/scheduler validation, manual accessibility and usability work. No push, PR, main merge, paid activation, production database write or production launch. Changes remain uncommitted for owner review.

## Zero-cost infrastructure overhaul • recovery

Resumed on feature/road-surface-redesign at 805dedf. No staged changes. Preserved the uncommitted redesign, inspected Git diff, docs, code, processes and schemas. No AGENTS.md existed. Created AGENTS.md with the permanent ten-point policy. The new assignment supersedes the earlier hosted service setup and pending Cloudinary checks. cts_map contained 35,353 reports, cts_test 14 accounts and 4 reports. Both had seven completed migrations, no unfinished runs and zero images. Existing .env.local points at the separate localhost:5432 development DB. It is untouched. Paused only the identified review server and worker. Saved pg_dump archives in ignored tmp/zero-cts_map.dump and tmp/zero-cts_test.dump. pg_restore into new cts_recovery succeeded.

Next implement local PostgreSQL photos and migration, remove credentialed tile and worker code, extend cached state and address search, add policy inventory, test clean Compose, restore, smoke, sync and browser workflows, update docs and restart the local review processes. Use previous review DB environment from Stage 2. Do not run synthetic tests against existing databases.

### Local photo storage and migrations

Added prisma/migrations/20261226060000_photos, Photo in schema.prisma, src/lib/photos.mjs, GET /api/photos/[id] and scripts/photos.mjs. Replaced provider code in uploads, report APIs, serialization, validation, Details, privacy and worker cleanup. Original ReportImage and Upload metadata retained. Storage is bytea, restricted to published reports, quota checked under a database lock. Legacy files require an operator-supplied original. All seven tests in tests/road.test.mjs passed including Sharp conversion and streamed size enforcement. Generated Prisma, applied all eight migrations to new cts_keyless_test and seeded it, applied migration eight to restored cts_recovery then cts_map and cts_test. Compared nine tables by counts and full row digests before/after and against the map restore. No differences. Baselines in ignored tmp/*-baseline.json. Existing .env files unchanged.

Next remove hosted tile/token code, add state and cached street search, update Compose and verify browser uploads, persistence, cleanup and policy.

### Keyless map, location, worker and fresh setup

Replaced the tile layer in Map.js with directly requested OSM standard tiles or optional same-origin tiles. Updated Workspace attribution, About, CSS and Search. Added state and abbreviation matching and a bounded, coalescing 15-minute Census cache in api/search with per-client and global throttling. scripts/fetch.mjs no longer uses publisher tokens. scripts/import.mjs honors long Retry-After delays via run metadata and records interrupted jobs under lock. scripts/sync.mjs supports --worker --once. SF live incremental dry run returned 72 matches, 35 reported and 37 closed. All eight sources healthy in the restore, Houston and Philadelphia remain blocked. Replaced fixed passwords in docker-compose.yml and .env.example with fresh setup via scripts/setup.mjs, disabled Next telemetry and added package scripts. Fresh Docker project cts-keyless planned with isolated tmp/clean/.env.local and ports 3150/55439.

Next check Docker build and DB regression output, implement scripts/policy.mjs before npm test, finish browser and photo persistence checks, document and restart review.

### Clean deployment, regression and policy

Added scripts/policy.mjs to pretest. The reviewed package tree contains 452 locked entries. Negative checks cover external credentials, network calls, hosts and configuration. npm audit reported zero vulnerabilities. Lint, eight unit tests, test:db (through 10k records, lifecycle, outage, advisory lock and reopening), production build and clean Docker build with npm ci passed. Docker Compose cts-keyless applied eight migrations on a new named volume. Worker imported 793 SF records without a website open, 166 reported and 627 closed. Immediate second tick skipped. tmp/keyless-check.cjs on 3150 verified upload, quota and matching WebP digest plus pre-restart account sign-in after restarting app, db and worker. Extended scripts/local-smoke-test.js passed on 3148 including photo ownership, access, deletion and profile. 3149 returned live Census sample and local city, state, abbreviation, ZIP results.

Next verify the photo-bearing archive and cleanup on a separate copy. tests/browser.mjs intercepts standard tiles locally for policy compliance. First run passed desktop, axe and seven layouts then hit a search timing issue following mobile panel close. Rerun with focus restoration synchronized, update docs and restart the eight-source worker. Temporary servers 3148 (cts_keyless_test), 3149 (cts_map) and clean Compose 3150 are running.

### Browser and recovery verification

After waiting for keyboard focus restoration, Playwright passed at seven widths and axe reported zero violations in five views. Confirmed GPS and pin correction, search, forced tile failure/retry, draft retention through auth, invalid image recovery, successful photo decoding, edit and deletion. Public OSM traffic intercepted with local raster fixtures. No live standard tile delivery asserted. Confirmed counts and photo digests after pg_dump and pg_restore into verified_restore (11 images and 794 reports). Corrected a test assertion for pg count string values. Verified expiration left one attached image and no pending files on that copy. Restored a local file for a synthetic legacy reference and checked that the old URL survived. Added persistent cleanup regression to tests/database.mjs. Hardened .dockerignore, setup placeholder, policy tests, Prisma wrapper and Dockerfile telemetry settings.

Next inspect final Docker and database test results, finish README, docs/DEPENDENCIES.md, docs/SOURCES.md and docs/QA.md, rerun final checks then stop synthetic servers without removing volumes and restore the review worker.

### Handoff documentation and final regression

Updated README.md and docs/SOURCES.md, added docs/DEPENDENCIES.md with the service inventory, cost matrix, environments and hosting options. Updated docs/QA.md with keyless tests and historical screenshot caveats. Final Docker rebuild and recreation preserved login and photo bytes. The second fresh setup generated matching internal DB credentials. Prisma status and validation, database regression including cleanup, npm test and lint passed. Verified a pre-upgrade moderator credential on restored cts_preupgrade_copy. Browser rerun with clean Compose for writes also passed, five axe screens and seven widths. Checked active state lookup, cached Census repeat and all eight healthy feeds. Restarted the review worker using tmp/worker.pid and tmp/keyless-worker*.log.

Next stop only temporary 3148 and cts-keyless containers without deleting volumes. Check Git, docs, tests, review URL and worker process once more. Keep 3149 and the review worker running.

### Local handoff complete

Branch feature/road-surface-redesign remains at 805dedf with all redesign and infrastructure edits local, unstaged and uncommitted. No push, merge, deployment or paid registration. Normal git diff --check passed, local documentation links resolved and policy passed again. Both ignored project env files contained DATABASE_URL only and were left intact. Stopped only the temporary 3148 server and cts-keyless Compose test stack, retaining volumes, backups and test data. Confirmed the 3149 review server and eight-source worker are running. Home, report, about, privacy and map API returned 200. The national viewport returned 4,043 currently active results at handoff. The active count changes with time. No existing records were discarded.

Next review http://localhost:3149 in an ordinary interactive browser for live tile delivery and appearance. See README for restart steps and docs/QA.md for the remaining manual checks. After a full schedule interval inspect npm run health using the cts_map environment. Do not enable Houston or Philadelphia without the checks in docs/SOURCES.md. Public hosting and TLS remain future owner decisions. No further implementation blocker for local review.

## Security, performance and cleanup milestone — baseline

Read the new attachment (sections 1–35), project instructions, prior progress and four operator documents. Inspected uncommitted work, 60 tracked changes, untracked redesign, no staged changes, HEAD 805dedf on feature/road-surface-redesign. Matched nine table digests in cts_map and cts_test to prior baseline. Eight healthy feeds, 35,353 imported rows, 14 test users and four test reports. Backed up both databases using pg_dump -Fc to ignored tmp/security-*.dump, restored cts_map into new cts_harden_test and checked all eight migrations. Started isolated localhost:3148 with that copy. Existing 3149 and worker running. Reviewed security and performance guidance including OWASP ASVS, API Top 10, Next data security and CSP, Web Vitals, Census and OSM policy. Existing bcrypt, CSRF, hashed sessions, SQL parameters, rate buckets and Sharp safeguards are retained. Read limits, body bounds, CSP, data minimization, session races, feed size restrictions and initial map work need attention.

Next collect reproducible pre-change metrics on the isolated copy with local tile fixtures. Benchmark and security fixtures must stay on loopback _test databases. Preserve all prior data.

### Baseline measured

Added tests/measure.mjs and scripts/secrets.mjs. Ran node tests/measure.mjs before on a production clone at 3148. Results in tmp/before.json and tmp/before-*.json. National SQL median 59.48 ms, city 10.01 ms, 100k 230 ms. National plan materializes wide rows and spills 506 temp blocks. City uses existing latitude index. Map API 93.8 ms median, search 6.4 ms, 238,679 encoded JS bytes. Server CPU 2.516 s and RSS 100749312 to 168058880 bytes. See later comparison for all metrics. Local secret scan covered the working tree, build and 276 history blobs. Historical default DB settings also found in separate ignored .env.local, which is untouched. No production credentials authorized. Old API example placeholders classified without displaying values.

Next implement request/security boundaries, auth races and account data isolation, persistent limits and worker protections. Rerun identical benchmarks against a restored copy.

### Security implementation

Added src/lib/config.mjs, src/instrumentation.js, src/proxy.js and src/lib/network.mjs. Updated Next headers, layout, auth, security, Prisma, validation, API routes and draft ownership. Public startup requires dedicated role and HTTPS, session creation serializes with password changes, strict request and read guards cover APIs. Added owner-conditional report mutations and observation replay protection. Bounded JSON, Sharp work and storage, provider responses, redirects and worker cleanup. Changed scripts/import.mjs, fetch.mjs, sync.mjs, sources.mjs, cleanup.mjs, policy and smoke test. npm run audit:policy and node scripts/secrets.mjs passed after checking example placeholders. npm test had 7/8 passing pending adjustment for the intentional 1600px display derivative replacing 2400px for new files. Historical DB defaults require rotation if reused. New security controls still need built-server tests.

Next implement missing fixtures, profile and optimize viewport materialization, client loading, search and navigation. Check cts_security_test creation output. Before rebuilding stop only PID-matched local processes using tmp/3148.pid, tmp/3149.pid and tmp/worker.pid. Restart 3149 and worker at handoff.

### Query and navigation optimizations

Refactored src/lib/viewport.mjs for narrow grid and page materialization, primary-key lookup of visible cards only and timestamp-based eligibility. Existing latitude and longitude indexes used for city queries. Kept migration history unchanged. The first updated test:db passed (10k rows, lifecycle, failure, reopening) and npm test passed 11/11 with new geometry, destination and deployment tests. npm audit zero, lint and redacted scan passed at this point. Added geography.mjs and lazy report UI, memoized visible pin layout, first viewport without 200ms delay, online refresh, retained map on failed refresh, history integration, internal links and client-side publish. Added local postal prefix index, eliminated repeated profile counts. Modified Workspace, Details, ReportForm, Map, Common, auth/profile and support pages, search, tests and map API. Paused PID-matched review processes to build. Restoring cts_harden_after_test from identical pre-change dump for performance comparison.

Next inspect tmp/hard-build.log and test node tests/measure.mjs after on 3148 with cts_harden_after_test. Then use cts_security_test for local smoke and security integration, restart cts_map at 3149 for E2E with local tile fixtures. Finish cleanup, standards, documentation and final regression.

### Built-server checks and initial comparison

node tests/measure.mjs after on cts_harden_after_test generated tmp/after.json and plans. Median SQL from 59.48 to 19.12 ms nationally, city 10.01 to 2.79 ms. Map HTTP 93.8 to 61 ms median. JS 238,679 to 200,115 bytes. Observed added costs on some writes and page loads. Node CPU 3.109 s, RSS 76394496 to 170356736. 11 unit groups, npm audit and database lifecycle passed. Created tests/security.mjs. New security checks passed on cts_security_test, including concurrent 20 allowed and 4 rate limited, process restart and expiry. smoke:local passed. Expanded tests/browser.mjs passed all seven widths and five axe views, history, offline recovery, filters, GPS, photo/draft, profile and personal history. Eight publisher dry runs on a restored copy passed. Lint caught a missing Link import on personal history, now fixed in source.

Next finish code and standards cleanup, go through final clean builds, integration, screenshot and integrity checks. Current servers 3148 (cts_security_test) and 3149 (cts_map) running, old worker paused. Restart updated worker after final checks.

### Cleanup and standards

Consolidated streamed JSON and photo intake with size and deadline enforcement in src/lib/body.mjs. Removed redundant profile queries and unused leaderboard query schema. Preserved compatibility routes, all applied migrations, backup files and active packages. No unused direct dependency was established. Strengthened session draft/account checks, internal links, client CSRF origin, hidden photo and deletion tests, image optimizer configuration, .gitignore and .dockerignore. Compose worker constrained to one CPU and 768 MiB. Extended AGENTS.md and package verification scripts with static SQL, HTML, API guard, dependency and secret checks. Inspected desktop, mobile detail and mobile report screenshots from tmp/keyless. npm run verify passed lint and 12 unit tests so far. Created cts_security_final_test and cts_harden_final_test for final checks. First has eight migrations and test:db passed, second restored from original pre-change map dump.

Next collect tmp/security-verify.log and tmp/security-docker.log, then validate the final security, restart, smoke, browser and benchmark suites. Document inventories and remaining deployment gaps, verify data digests and restart review services.

### Final integration checks

npm run verify passed the production build, lint, policy, 12 unit groups and redacted secret checks. Clean Docker Compose build --pull --no-cache installed the lockfile and built with Node 22.24.0. Recreated containers preserved the isolated account and photo, worker health reported SF OK. Stopped the disposable cts-keyless stack without removing data. tests/security.mjs, process restart with --resume and smoke:local passed on cts_security_final_test. One browser run timed out during the image build. Standalone npm run e2e passed all seven sizes, five axe views, recovery and user workflows. Added docs/SECURITY.md with endpoint inventory, assessment and operating limits.

Next collect node tests/measure.mjs final on cts_harden_final_test, compare original digests, resume the independent eight-source worker, stop only the temporary 3148 server and finish docs and hygiene checks.

### Final benchmark and data preservation

node tests/measure.mjs final passed on the separate restored cts_harden_final_test. National SQL 18.432 ms, city 2.619 ms, 100k 134.476 ms, median map HTTP 64 ms. The root national plan's total temporary blocks written went from 507 to zero. Initial JS 200,277 bytes. Web process 2.891 CPU seconds, RSS 73,056,256 to 168,157,184 bytes. Slower first desktop start and some protected operations. Preserved raw results and plans in ignored tmp. Stopped the matched 3148 process. Both original databases matched all nine baseline table counts and digests again. Started the eight-source worker (tmp/worker.pid), npm run health reported eight OK and none stale. 3149 remains the local review server.

Next finish docs/PERFORMANCE.md, docs/QA.md, provider and README updates and final verification of links, scans, git and live loopback services.

### Performance evidence

Added docs/PERFORMANCE.md with cold and warm browser paths, API medians and tails, images, plans, CPU and memory, caveats and reproducible fixtures. Local 3149 returned 200 for /, /about, /report, /privacy and the national map with 4,043 active results. Worker idle sample 43.3 MiB, zero measured CPU over ten seconds.

Next update operator documentation and finish final git, link, secret and policy checks.

### Local handoff

Updated README.md, docs/DEPENDENCIES.md, docs/SOURCES.md and docs/QA.md with current limits, dry runs, deployment constraints, test evidence and reproducible isolated procedures. docs/SECURITY.md has the endpoint inventory and severity assessment. docs/PERFORMANCE.md contains before and after results. Relative documentation links resolved. git diff --check passed. npm run audit:policy passed for 452 locked entries. npm run audit:secrets found zero selected credential patterns in the workspace and build. It identified five historical blobs containing default settings. See the rotation procedure. Existing private config and backups retained.

Local work is ready for review on feature/road-surface-redesign at HEAD 805dedf. Existing and new edits remain unstaged. No push, merge or deployment. Review server http://localhost:3149 and independent worker use cts_map in cts-redesign-test. PID files in ignored tmp identify the processes. Check process identities before stopping anything. No open migration, interrupted test or pending source change is known. A running worker can legitimately change later counts.

Next open http://localhost:3149 interactively to check real street labels, attribution, pan and marker visibility under the provider policy. Automated tests must continue using tile fixtures. If processes are stopped use README's reopen steps. Before any separately authorized public launch rotate reused development credentials, verify isolation and TLS at the host, review OS and database updates, test edge budgets, restore procedures, sustained performance, accessibility and remaining authentication gaps. Houston and Philadelphia remain blocked. No live public deployment has been tested or authorized.

## 2026-12-26 independent publication review

### Baseline and history gate

Fetched the verified origin. Both HEAD on feature/road-surface-redesign and origin/main are 805dedf. The second advertised branch is profile-page. No advertised tags or remote feature branch. Retained stale theme-makeover tracking ref. Started with 67 tracked changes and 55 untracked files, nothing staged. No running Node services or Docker engine initially. Existing local configuration, ignored recovery files and databases are private. Preserve the working directory and use a separate synthetic checkout for verification. No reset, stash or migration of existing data.

Blocked before staging. Personal workstation paths in deleted documentation are reachable through both advertised branches. Non-noreply metadata and historical defaults require owner review. Rotate reused development credentials in coordination with the actual installation. Do not rewrite any history without separate authorization. No push or deployment. Next improve local prevention and runtime defenses, run disposable checks and record limitations.

### Application, infrastructure and data review

Reviewed all API handlers, authorization, serialization, schema and migrations, source adapters, worker, browser and configuration boundaries. Updated auth, security, reports, photo errors, startup checks, operational scripts, test credentials, ignore rules and Docker build. Clean npm ci, audit (zero advisories), policy, lint and 12 unit tests passed. Prisma engine retrieval required network access. Clean-copy production build and 268-file canary check passed. Local image built. Disposable database migrations, test:db, synthetic dump/restore and worker maintenance passed. Corrected a harness assumption about generated IDs. Next finish browser, HTTP, benchmark and image checks, add release scans and update docs. Same base, unstaged, no publication.

### Publication safeguards and regression testing

Replaced the extension-only scan with count-only Git object, index, path, template and build checks. Added optional hooks and repository tests. Test gates detected disposable staged-only, encoded, forbidden-file and unsafe-template fixtures. Verified the existing remote main tip has no reported push workflows or combined statuses. External deployment and billing integrations are unverified. Do not publish.

Clean-build HTTP checks, admin smoke, throttling after restart, failure of the throttle store, migration upgrade with synthetic legacy references and worker maintenance passed. Isolated the benchmark from browser quotas. A dense fixture uncovered a partially covered map target. Updated Map.js placement and filtering. Next finish the repeated browser and image checks, run final verify and strict release checks, and publish the sanitized findings locally. Working tree still unstaged.

### Repeated verification

Final dense fixture passed test:security including restart, smoke:local, database lifecycle, synthetic upgrade, backup round trip, maintenance worker, e2e and measure. Seven widths and five axe states passed after accounting for map controls. npm run verify passed 13 tests. No canary matches in 275 clean build files or 17,815 final image files. Updated QA, performance, dependency and source notes, root SECURITY.md, README, AGENTS and API contracts. Preserved six historical screenshots locally and excluded them from publication. Next confirm strict release and index status and document the publication hold. No push or production access.

### Final gate on 2026-12-26

RELEASE BLOCKED. Read docs/SECURITY-AUDIT.md before resuming. npm run verify:release passed its ordinary verification and npm audit stages and exited 1 on the strict Git check. The unchanged 78-file index and simulated pre-push ancestry check each failed independently. Working tree and build pattern checks had no hits. Checked local documentation links and Git whitespace. Final remote recheck still shows main at 805dedf and profile-page at 8ad3080. No feature ref on GitHub. Local feature/road-surface-redesign at 805dedf, 50 modified, 18 deleted, 55 untracked. Index unchanged. No staging, commit, push, PR, history rewrite, deployment or production data change.

Stopped disposable web and database fixtures and removed temporary copies. The local test image remains. Existing installations were not started. Hooks are available for explicit installation, not enabled automatically.

Next coordinate credential rotation and historical privacy remediation with the owner. Resolve registration privacy and verify external automation and billing. Do not infer permission to rewrite history. Then fetch, review all local changes and metadata, stage only cleared inputs with executable hooks, run audit:staged and verify:release, and retest the exact candidate on clean fixtures. Publish only after the full gate passes.

## Follow-up release work on 2026-12-26

Reconfirmed branch, 805dedf and remote heads. Activated core.hooksPath after checking for existing hooks. GitHub read-only API checks show a public repository with no webhooks, workflows, environments or previous deployments. Pages disabled. Actions enabled. App access and billing could not be verified by API. No external publication. Encrypted pre-change recovery files outside the repository under the Windows user's private local application data. Restored the stopped original development volume into an isolated volume. Rehearsed a credential change and checked all five application tables. No original database writes yet.

### Local remediation

The original stopped development role was rotated under isolation. The new login succeeded, the historical one was rejected and all five application table fingerprints matched the restored backup. Replaced the two inactive legacy containers with rotated settings and loopback-only ports, retaining the verified volume without running migrations. Protected recovery is in the current Windows user's Local App Data under CleanTheStreets/Recovery/release-805dedf-26. It includes the old cold volume, private settings before and after rotation and a Git bundle. Files require Windows DPAPI CurrentUser under the original user. Never distribute these files. Separate review and synthetic installations were untouched.

Registration now uses uniform 202 responses and separate sign-in. Updated client, smoke, security, browser and measurement flows. Activated hooks and set the repository-specific GitHub noreply address after confirming the account. See docs/SECURITY-AUDIT.md for coordinated history cleanup. Pending owner decisions concern remote rewriting, external reuse and app or billing settings. Next stage reviewed files and run the index, release and exact-tree checks.

### Follow-up verification and continuation

The owner confirmed no external credential reuse or consumers, approved only a coordinated lease-protected rewrite of main and profile-page, and confirmed collaborators paused. Deployment and spending triggers remain unconfirmed by the owner. GitHub refused the personal installation inventory and did not return billing usage or summary data. No ordinary push, rewrite, merge or deployment is safe yet.

A private offline candidate in the protected recovery directory contains both rehearsed histories, an index of the screened application, and no remote. Local Git plumbing preserved all 62 commits and validated the graph, path inventory and migration contents. Git fsck and strict scans passed there. Seven GitHub PR refs also need attention for cached history. Do not push the original local refs. Current hooks rejected the old index and old ancestry while the reviewed index passed.

Installed the clean staged tree, built it, migrated an isolated database and verified registration parity, credential preservation, session expiry and rotation, throttling and restart, smoke, Chromium, draft retention, accessibility and container startup configuration. Temporary database fixtures were removed. Main workspace remains on feature/road-surface-redesign at 805dedf with only reviewed files staged. The existing roads migration retains its original trailing blank line. No application commit or PR exists.

Next verify deployment triggers and spending with the owner, recheck the collaborator freeze, fetch and compare both full original tips against the private mapping, then follow the two-branch plan in docs/SECURITY-AUDIT.md. Stop on any changes, missing integration evidence or failing check. Recheck sanitized history and the staged tree before any ref update. After cleanup verify the exact feature commit from a fresh checkout before publication. Never reintroduce the former history from this checkout.

### Resumed verification of the offline release

Resumed the interrupted step. Refreshed origin and verified both tips against the protected mapping. The isolated candidate now has feature/road-surface-redesign checked out at the sanitized main tip with no remote. Synchronized four documentation files and verified identical index trees. Both installed hooks passed locally, including a simulated pre-push against sanitized ancestry. npm run audit:staged and npm run verify:release passed on the offline candidate. No application changes since focused integration testing.

Publication remains blocked. GitHub still denied app inventory and returned no billing summary. Zero hooks, workflows, deployments and environments were visible and Pages was disabled. Verify spending, installed apps, external hosting triggers and continued collaborator freeze before proceeding. The original checkout retains unsafe history and must never be pushed. No release commit, shared ref update, PR or deployment. Recheck final tree, clean commit and refs at release time.


### Release authorization and branch retirement

The owner verified deployment and cost settings, confirmed the freeze and requested retirement of profile-page. Both remote tips matched the approved mapping. Verified encrypted original backup coverage and restored the sanitized profile work from a separate private bundle. Preserve the old theme and migration there. The redesign retains the account and password flows. Local hooks require a verified archive, matching lease and ancestry scan for retirement. Publish only the sanitized main history and feature branch. Never merge or deploy during this release. Prior holds above are historical.
