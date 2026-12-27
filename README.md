# CleanTheStreets

A public US road damage map with community reports, municipal service requests and possible vehicle detections. Reports created here are published here. The site does not file a city ticket or provide safety guidance for navigation.

[Security and endpoint limits](docs/SECURITY.md) · [Performance measurements](docs/PERFORMANCE.md) · [Implementation progress](PROGRESS.md) · [Sources, queries and licensing](docs/SOURCES.md) · [Local sync results](docs/RUNS.md) · [QA and owner checklist](docs/QA.md)

## Publication status

Read the [audit and release record](docs/SECURITY-AUDIT.md) and [reporting and Git checks](SECURITY.md). Run npm run verify:release and the isolated checks before publishing. Fresh clones require explicit hook installation.

## Cost and dependency policy

CleanTheStreets runs without external keys, tokens, paid services, third-party accounts, billing registration, subscriptions, trials or promotional credits. Prefer open source, owner-operated infrastructure and public data with verified reuse rights. Respect usage limits and preserve existing data and features. Protect internal credentials. Document and review new network dependencies and licensing before use. An exception requires explicit owner approval. See [AGENTS.md](AGENTS.md) and [inventory, costs and hosting](docs/DEPENDENCIES.md). Run npm run verify for lint, policy, unit tests, production build and the local secret scan. Run npm audit separately. See [isolated integration tests](docs/QA.md) before using the write-test commands.

## Windows and VS Code

Use Node 22 (tested with 22.16), npm 10 and PostgreSQL 15. Docker Engine with Compose is optional. On Windows, use Linux containers if your Docker installation is licensed for your use. Native PostgreSQL also works. Commands below use PowerShell and assume a **fresh checkout**. For an existing database read the upgrade notes first. Exported variables take priority over .env.local, then .env. Use the Prisma wrapper to load local settings.

```powershell
$env:CHECKPOINT_DISABLE="1"
npm.cmd run setup:local
npm.cmd ci
npm.cmd run db:up
npm.cmd run db:test
npm.cmd run prisma:generate
npm.cmd run prisma -- migrate deploy
npm.cmd run dev
```

Visit http://localhost:3000. The development database is PostgreSQL 15 on loopback port 5432. Setup generates a random password in private .env.local and refuses to overwrite existing settings. Never commit that file. With native PostgreSQL create a database and owner yourself, set DATABASE_URL and skip db:up. With Compose keep POSTGRES_PASSWORD in sync with DATABASE_URL. Changing the environment alone cannot rotate a role in an existing volume. Confirm DATABASE_URL and take a backup before any upgrade. No seed is needed. For port changes, set APP_ORIGIN to the exact browser origin, with no trailing slash. Production builds use npm run build then npm start. Secure cookies require HTTPS outside localhost.

Public startup requires a canonical HTTPS origin, a dedicated database with a restricted role and a strong private credential. Never expose the loopback configuration. Keep TRUST_PROXY disabled unless the exclusive edge proxy replaces X-Real-IP. All clients share one fallback quota otherwise. Follow the [security and rotation instructions](docs/SECURITY.md) before reusing older local settings. The original development role was rotated locally. Check every other installation independently. Changing an environment file alone leaves the old password active.

### Reopen an existing installation

Check the identity and loopback binding of the original database before starting it. Use its private configuration and verify a restore before running migrations. Keep test credentials out of the server environment. Production-mode startup, including loopback, now requires a canonical APP_ORIGIN and a unique database password of at least 24 decoded characters with at least eight different characters. Generate it randomly. Rotate obsolete defaults on the actual role first. Local connections must use localhost, 127.0.0.1 or the Compose db service. Run npm start -- -H localhost -p 3149 with APP_ORIGIN set to http://localhost:3149 for a local review. Use the same hostname in your browser. Start the worker separately only after checking that another copy is not running.

### Initial import and scheduling

Only select approved keys. For example, to test and enable all eight reviewed releases against a local database, use the following in the same environment as the app.

```powershell
$env:SOURCES="sd,sf,austin,waymo,chi,nyc,la,sea"
npm.cmd run sync -- --dry-run
npm.cmd run sync -- --full
npm.cmd run health
npm.cmd run sync -- nyc,sf
npm.cmd run worker
```

Dry runs perform network reads and validation without persisting rows. A successful non-dry import enables that source in this database. The manual command with no flags uses incremental updates when available. Use --full to force reconciliation. Remove a key from the worker environment and run e.g. npm run sync -- chi --disable to hide the feed without deleting history. Never run test fixtures in the public database.

The worker runs independently of the browser. It checks every 15 minutes, processes municipal feeds daily, and checks Austin detections every six hours. Use HOURS_SF or HOURS_WAYMO etc. for longer intervals only and review tolerance settings at the same time. Hourly retry follows a failed job, subject to longer publisher backoff. Use npm run worker -- --once for a single scheduled check. Advisory locks serialize per source. The checkpoint, changed events and report rows commit together. Source failure leaves the previous watermark intact. A successful synchronization plus up to 60 seconds of foreground refresh is the target for removing verified repairs. Monitor npm run health, SyncRun errors, missing counts, publication lag, terminated jobs and the worker process. A scheduler that is stopped cannot update the map.

### Local containers and self-hosting

For a new checkout run npm run setup:local first. Configure SOURCES in .env.local for imports. Leave it blank for community reports and upload cleanup. With Compose v2 use

```powershell
docker compose --env-file .env.local up -d --build db app
docker compose --env-file .env.local --profile sync up -d --pull never worker
docker compose --env-file .env.local logs --tail 40 worker
docker compose --env-file .env.local exec -T worker npm run health
docker compose --env-file .env.local --profile sync stop
```

The worker shares the app image. Recreate it after rebuilding. The local containers run migrations on startup and use the persistent pgdata volume. Never remove the volume as a troubleshooting step. For public operation run migrations once using a separate role, give app and worker restricted credentials, use an always-on host with HTTPS, and review [capacity, terms and operational limits](docs/DEPENDENCIES.md). Keep the Chicago notice and map attribution visible.

### Photos

JPEG, PNG and WebP uploads go to the authenticated app. The database stores optimized WebP bytes. View pending legacy IDs with npm run photos. Where an authorized local original is available, run e.g. npm run photos -- 123 "C:\photos\road.jpg" with its ReportImage ID. Verify the result on the report. The importer preserves the historical URL, rejects already restored IDs and never downloads from the old provider. Original files outside your control cannot be recovered from URL metadata alone.

## Migrations and existing accounts

Keep existing .env and .env.local private. The new Compose file needs POSTGRES_PASSWORD matching the existing local role. For a previous default password, first back up, then rotate using the interactive psql password command (\password postgres) on the running database. Use a random URL-safe value and update BOTH local settings before reconnecting. Keep custom DATABASE_URL values when using an independent database. Remove obsolete external credentials from operator-managed configuration after reviewing any legacy files. The application ignores them.

Use [pg_dump and pg_restore](https://www.postgresql.org/docs/current/backup-dump.html) from a secured machine, with connection settings supplied by PostgreSQL service configuration or a private password file. For example, with a verified local source named cleanthestreets_dev and a new unused restore name, run

```powershell
pg_dump -Fc -d cleanthestreets_dev -f before-upgrade.dump
pg_restore --list before-upgrade.dump
createdb cts_restore_check
pg_restore --exit-on-error -d cts_restore_check before-upgrade.dump
```

Protect and encrypt archives separately from the machine. These contain photos, account data and sessions. Check users, reports, photos and the migration ledger on the restore. Rehearse npm run prisma -- migrate deploy on that copy, verify the selected DATABASE_URL again, then apply it to the intended database. Pause writes and workers for rollback. Repoint the previous application to a separately restored pre-upgrade database, after reconciling newer writes. Do not reset the database, edit applied migrations or drop enum values in place.

The two road migrations extend Report and retain IDs, owners, images and dates. New enum values and nullable severity precede the archive update. Only exact descriptive matches for historical damaged_road and other are mapped to approved keys. Original values remain recorded. Ambiguous reports, debris and signage remain accessible via personal history and direct links. The eighth migration adds Photo with a cascading link to ReportImage. Report access remains available even if an older photo awaits restoration. Sessions, bio, location, display name and avatar URL settings remain. Password changes verify the old password and invalidate other sessions. The profile branch was reviewed without merging its theme or XP work. If a database has already used the divergent profile branch, compare its migration ledger and passwordUpdatedAt column in a staging copy before applying migrations designed for main.

Earlier startup scripts could seed known accounts. On a protected copy first identify affected IDs using the following read-only query.

```sql
SELECT id,email,role,"createdAt" FROM "User" WHERE lower(email) IN ('test@test.com','admin@test.com');
SELECT id,"userId","createdAt" FROM "Report" WHERE description='Seeded pothole';
```

Confirm ownership and review activity. Restrict access while remediating. For verified test identities use a controlled administrative transaction to revoke all Session rows for those user IDs, remove admin privilege, and replace password hashes with bcrypt hashes of unique random inaccessible values. Rotate legitimate accounts through verified recovery. Review seed content separately, keeping genuine reports intact. Never rerun the old seed or enable the local admin seed on a public database.

## Product and API map

- / and /map render Workspace. Map and Results share a bounded /api/map response. Pass south, north, west, east, zoom, optional category, status, source and page. Longitude wrap is supported. Status defaults to active. Use all for history. The query returns filtered total, unfiltered available, coverage, up to 30 list entries ordered by createdAt and ID, and geographical groups over the entire scope. Markers too close to target individually are grouped again on screen. Coordinates, zoom and filters can be shared via Copy map link. Precise GPS is not automatically added to URLs.
- /issue/[id] and selected pins use Details. Source records are read-only except for local admin hide/restore. Observation evidence is per user per report, separate from official status. A Still here observation can refresh relevance. The app keeps distinct reports, including conflicts, and records parent IDs supplied by publishers.
- /report and the map share ReportForm. The five categories and status symbols live in src/lib/road.mjs. No automatic geolocation. US Atlas boundaries have a narrow coastal margin. They are approximate, not jurisdiction validation. Report photos are authenticated, re-encoded with Sharp and stored in PostgreSQL. The old signature path is an alias for the same raw upload endpoint. A successful upload returns an owned temporary ID. Only server metadata is accepted. A per-user submission UUID and a transaction guard retries. Draft data expire in one hour. Files persist in memory across client-side auth, but reloads may require reselecting files.
- Registration returns the same sign-in instructions for new and existing email addresses. Sign in separately. A repeat registration leaves the existing password unchanged.
- /profile, /me/reports, /signin, /signup, /help, /privacy and /about cover account and support tasks. The leaderboard URL redirects to the map and the compatibility API returns an empty array. No points, badges or ranking. Personal reports exclude imports. The legacy paginated report endpoint is retained for history. Public responses omit email, user IDs, image metadata and raw feed payloads.
- Styling uses the proposed light palette, system sans, semantic CSS tokens, Tailwind utilities, and Lucide icons. In-progress uses darker ochre #805908 for contrast. Drop shadows separate map controls from roads. Status symbols and text supplement color. Mobile pages reserve safe areas and support reduced motion.
