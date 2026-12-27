# Dependency inventory and operating costs

Reviewed for the December 25, 2026 local handoff. [Policy](../AGENTS.md) · [Municipal licenses and mappings](SOURCES.md) · [Verification](QA.md) · [Setup and backup](../README.md)

No active integration needs a provider account, external token, API key, card, trial or paid plan. Charges for the reviewed local setup are **$0 in third-party service fees**. Operators still supply hardware, power, connectivity and backups. Public resources can change or stop working. Failure must never trigger paid fallback.

## Network and service inventory

| Service | Purpose | Cost | Key required | Usage restrictions | Replacement | Final status |
|---|---|---|---|---|---|---|
| [Stadia Maps](https://docs.stadiamaps.com/authentication/) and OpenMapTiles attribution | Former basemap | No spend | Deployment needs account configuration even with domain auth | Local exemption insufficient for hosted use | OSM standard or owner tiles | Removed |
| [Cloudinary](https://cloudinary.com/documentation/upload_images) | Upload, delivery and deletion | No spend | Account and signing credentials | External assets need authorized originals | Sharp and PostgreSQL | Removed, legacy references retained |
| [OpenStreetMap standard tiles](https://operations.osmfoundation.org/policies/tiles/) | Browser raster map at tile.openstreetmap.org | $0 | No | Interactive viewing, visible [attribution](https://www.openstreetmap.org/copyright), HTTP cache and Referer, no bulk or offline downloads | Own renderer at /tiles | Enabled for modest use |
| [GeoNames US postal file](https://download.geonames.org/export/zip/US.zip) | ZIP, city, state and abbreviation lookup | $0 | No | Adapted 41,490-row directory, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit on /about | Bundled places.json | Local only |
| [Census geocoder](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html) | Single US numbered street match at geocoding.geo.census.gov | $0 | No | Approximate, submit only, no SLA | Manual pin, ZIP, city or GPS | Enabled |
| [Public Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | Geocoder considered | No spend | No | Public service has a 1 request/second ceiling and forbids autocomplete | Local lookup plus Census | Unused |
| Browser geolocation | User-initiated GPS | $0 | No application key | Permission and secure context. OS or browser may use its own location provider | Pin or keyboard | Optional |
| [Socrata](https://dev.socrata.com/docs/app-tokens.html) | Read public datasets and api.us.socrata.com LA catalog | $0 | No | Anonymous requests share IP throttling. Respect 429 and Retry-After | Serial reads with backoff | Optional token and header removed |
| San Diego | Get It Done CSV, seshat.datasd.org and data.sandiego.gov | $0 | No | [PDDL](https://data.sandiego.gov/datasets/get-it-done-potholes/) | Stream snapshot | Enabled |
| San Francisco | 311, data.sf.gov | $0 | No | [PDDL](https://data.sf.gov/api/views/vw6y-z8j6.json) | Anonymous read | Enabled |
| Austin 311 | Pavement requests, data.austintexas.gov | $0 | No | [Public domain](https://data.austintexas.gov/api/views/xwdj-i9he.json) | Anonymous read | Enabled |
| Austin Waymo via Waze | Possible detections, data.austintexas.gov | $0 | No | [City release](https://data.austintexas.gov/api/views/u4bn-tiau.json) only, no vendor API | Anonymous read | Enabled |
| Chicago | 311, data.cityofchicago.org | $0 | No | [City terms](https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html), notice on /about | Anonymous read | Enabled |
| New York City | 311, data.cityofnewyork.us | $0 | No | [Open Data terms](https://opendata.cityofnewyork.us/overview/#termsofuse) | Anonymous read | Enabled |
| Los Angeles | Annual 311, data.lacity.org | $0 | No | [CC0 metadata](https://data.lacity.org/api/views/2cy6-i7zn.json), verify each year | Catalog discovery | Enabled |
| Seattle SDOT | Work orders, services.arcgis.com and www.arcgis.com | $0 | No | Verify [open data membership](https://www.arcgis.com/sharing/rest/content/items/d78fa65ba9514c808098da1eaf874ef4/groups?f=json) and [city policy](https://www.seattle.gov/documents/Departments/Tech/OpenData/COS_OpenDataPolicy.pdf) | Public feature queries | Enabled |
| Houston | D365 annual extracts, my311.houstontx.gov and hfdapp.houstontx.gov | $0 | No public download key seen | [Reuse permission unresolved](https://my311.houstontx.gov/servicerequestdata.html) | Community reports | Blocked |
| Philadelphia | opendataphilly.org and phl.carto.com | $0 | No public read key seen | [Terms](https://metadata.phila.gov/#help/help-faqs/what-are-the-terms-of-use/) need review, publication too old | Community reports | Blocked |
| [PostgreSQL](https://www.postgresql.org/about/licence/), Prisma and pg | Persistence, throttling and scheduling locks | $0 | Internal role only | Private database, backups and disk required | Local service | Enabled |
| npm registry, Prisma engine downloads, Debian apt, Docker image registry | Packages, binaries, CA certificates, node:22-bookworm-slim and postgres:15 | $0 for this build | No | Public downloads subject to availability and pull limits. Use reviewed local caches or native installation | Locked npm dependencies | Build only |
| Playwright Chromium downloads and npm advisory registry | Browser and dependency verification | $0 | No | Test tools need an installed browser and advisory network for npm audit | Local fixtures for OSM | Development only |
| [Next telemetry](https://nextjs.org/telemetry), [Prisma checkpoint](https://www.prisma.io/docs/orm/v6/tools/prisma-cli) | Tool usage reporting | $0 | No | No hosted analytics required | Local logs | Disabled in project configuration and container builds |

Enabled means reviewed for explicit opt-in. A new database begins with no feeds. Only data requests listed above, the configured PostgreSQL connection and same-origin app requests are necessary at runtime. Source, license, www.openstreetmap.org, www.geonames.org and creativecommons.org links open on user action. The SVG namespace www.w3.org is an identifier. Profile URL text is stored without a server-side fetch. The browser supplies system fonts. No CDN fonts, remotely embedded icons, external login, hosted job scheduler, hosted log collector or tracking scripts.

### Local packages and change control

- Next, React, React DOM, Leaflet, React Leaflet and Lucide render the interface. Tailwind and PostCSS build local styles. us-atlas and topojson-client provide generalized Census boundaries. The ZIP file adaptation is separate from boundary data.
- Prisma Client and CLI, pg, bcryptjs, Zod, dotenv, csv-parse, Luxon and Sharp cover database access, authentication, input validation, local settings, ingestion, dates and image processing. Node crypto generates session identifiers. Sessions are stored as hashes. Internal CSRF and database secrets are necessary.
- Playwright, axe, ESLint, its Next and compatibility packages and Prettier support development. The lockfile pins transitive resolution. Keep package notices and licenses with redistributed artifacts.
- Run npm run audit:policy or npm test. scripts/policy.mjs checks package declarations, registry, lock tree digest, known external credential patterns, environment names, URL hosts and new network calls, including build and test code. It also checks API guards, unsafe SQL and raw HTML patterns. See [security controls and secret scanning](SECURITY.md). It excludes private env files, generated artifacts, documentation and itself. Negative fixtures run every time. Review the actual diff, licenses, runtime behavior, build downloads and current terms before editing an allowlist or accepting a new digest. Update this inventory and [source register](SOURCES.md) together. Run npm audit separately. Static checks cannot establish service pricing, discover every dynamically composed host or guarantee legal compliance.

### Request behavior and limits

Leaflet loads the canonical tile URL directly on demand. Browser caching and origin referrers remain enabled. Keep visible credit and do not add cache busting, automated tile tests, prefetch jobs, offline downloads, proxies to obscure use or fallback hosts to evade limits. When tiles fail, retry manually or use the list. Before sustained traffic, build with NEXT_PUBLIC_SELF_HOSTED_TILES=true and serve your own XYZ raster tiles at /tiles/{z}/{x}/{y}.png on the same origin, with suitable rights and attribution. This switch does not install a tile service. Generate tiles from licensed extracts, never by copying OSM's public tile cache. [Switch2OSM](https://switch2osm.org/serving-tiles/) covers import, rendering and updates. Start with a regional extract and benchmark disk, RAM and CPU separately. A planet renderer can require terabyte-scale fast storage and tens of GB of RAM.

Street requests are submitted explicitly to Census with Public_AR_Current. An app process coalesces identical requests and caches up to 256 results for 15 minutes. Errors are evicted. PostgreSQL limits searches to 20 per client per minute. New Census lookups also have limits of 10 per client and 25 globally per minute, an eight-second timeout and a 512 KiB response cap. These are project safeguards. Avoid logging queries. City and state centers average postal coordinates. Check the selected point before reporting.

The worker polls every 15 minutes. Daily municipal and six-hour vehicle intervals are minima. Requests have bounded retries, exponential delays and source locks. Long publisher pauses on actual imports are saved in SyncRun. Health includes successful synchronization and publication age. See [source register](SOURCES.md) for stale cutoffs, repair evidence, provenance, annual rollover and missing-row treatment. A generic closed request stays closed with repair unconfirmed. Missing rows never imply a repair.

### Storage and recovery

Only authenticated users with CSRF protection can upload, up to 10 attempts per account per hour and 60 globally per minute. Two concurrent processing jobs per app process are permitted. Limit each raw and encoded file to 5 MiB, 36 million source pixels, 12,000 pixels per axis and at most five per submission. Check signatures, decode single images with Sharp, auto-orient, resize to 1,600 pixels on the long side at most, strip metadata and re-encode WebP with an eight-second Sharp timeout. No user filename enters a storage path. Pending UUIDs are owner-bound and expire in two hours. Only attached photos of visible reports can be read. The response is private, no-store and nosniff. Database checks enforce size, bounds and the pending or attached state. A report transaction claims each photo once. Deleting a report removes its linked image bytes. Backups may retain earlier versions.

A database lock protects a 10-pending-photo limit, 50 MiB per owner and 1 GiB total photo payload. The app refuses excess storage. Expired pending rows are cleaned on uploads and worker ticks or via npm run sync -- --cleanup. Reserve extra space for reports, indexes, transactional logs, old versions and backups. Monitor disk independently. The quota cannot reserve free disk or limit unrelated writes. See the [backup and offline legacy recovery commands](../README.md). No legacy image references were present on the two reviewed databases.

### Environment inventory

| Variables | Purpose |
|---|---|
| DATABASE_URL, POSTGRES_PASSWORD | Private local DB connection and Compose initialization. Use a unique URL-safe password. Never send either to the browser. |
| POSTGRES_USER, POSTGRES_DB | Local Compose role and database settings. |
| APP_ORIGIN, APP_PORT, DB_PORT, COMPOSE_PROJECT_NAME | Canonical origin, loopback ports and stack namespace. Match APP_ORIGIN to the actual browser port. |
| RATE_LIMIT_PERCENT | Optional server budget percentage from 1 to 100. Defaults to 100. Never raise past the reviewed maxima. |
| NODE_ENV, COOKIE_SECURE, TRUST_PROXY | Production forces Secure cookies. Trust X-Real-IP only if an exclusive trusted proxy replaces it. |
| SOURCES, HOURS_&lt;KEY&gt; | Opt-in source keys and optional longer per-feed intervals in the worker process. Pass interval overrides explicitly to container environments. |
| ACTIVE_DAYS, VEHICLE_DAYS | Default active windows of 90 and 7 days. |
| NEXT_PUBLIC_NEARBY_METERS, NEXT_PUBLIC_NEARBY_DAYS | Build-time nearby report checks, 45 meters and 90 days. |
| NEXT_PUBLIC_SELF_HOSTED_TILES | Build-time switch for locally rendered same-origin tiles. |
| NEXT_TELEMETRY_DISABLED, CHECKPOINT_DISABLE, NPM_CONFIG_UPDATE_NOTIFIER | Disable framework telemetry, Prisma checkpoint and container runtime npm update notices. |
| LOCAL_ADMIN_PASSWORD, APP_URL, MAP_URL | Isolated test seed password and loopback test endpoints. No default admin credentials. |

Next supplies NEXT_RUNTIME internally. Public startup requirements and proxy trust are documented in the [security review](SECURITY.md). Rebuild on reviewed security updates, check system packages and base images separately, and test current PostgreSQL minor releases on a restore before upgrading an existing volume.

## Hosting decisions

1. **Local development** uses Node and PostgreSQL on an existing machine. Compose is optional. Prefer native software or Linux Docker Engine if [Docker Desktop license restrictions](https://docs.docker.com/subscription/desktop-license/) apply. A sleeping PC pauses synchronization.
2. **Existing always-on hardware** can run the application, PostgreSQL, persistent backups and one supervised worker. Build locally, run migrations once with a separate role and assign least-privilege runtime roles. Keep PostgreSQL private. Restrict body size, concurrency and logs at the reverse proxy. Use a trusted existing TLS endpoint for public access. Maintain security updates, backup rotation and restore drills. Monitor storage, network transfer, worker uptime, CPU and source health. Electricity, ISP rules, inbound reachability and upload bandwidth constrain this option.
3. **Free public infrastructure** is feasible only where an owner or sponsoring organization already supplies suitable compute, persistent storage, outbound internet, public routing, a hostname and trusted TLS under compatible terms. No qualifying unlimited provider is assumed. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) serves static sites. [Render free services](https://render.com/docs/free) have account and runtime limits. Neither supplies this compliant architecture. [Let's Encrypt](https://letsencrypt.org/docs/faq/) offers free certificates but introduces ACME registration, outside the account-free baseline here. A self-signed certificate needs local trust and is unsuitable for general public visitors. No infrastructure was registered, purchased or deployed.

| Component | Service | Current cost | Potential future cost | External key required |
|---|---|---|---|---|
| Application and auth | Node, Next, local sessions | $0 | Host, maintenance and electricity | No |
| Map | Leaflet and OSM standard | $0 | Owner renderer, disk and bandwidth at scale | No |
| Search | Local directory and Census | $0 | Local geocoder compute if public access changes | No |
| Reports and photos | PostgreSQL and Sharp | $0 | More storage, CPU and protected backups | No |
| Data and scheduling | Eight public feeds and local worker | $0 | Always-on compute and transfer | No |
| HTTPS and public access | Localhost only today | $0 | Existing trusted termination or owner-approved infrastructure | No for local use |
| Total third-party service charges | Current installation | **$0** | No automatic conversion or billing. Public capacity remains unpriced. | **No** |

## Publication review on 2026-12-26

Treat DATABASE_URL and the Compose initialization password as required private settings for their respective processes. The test moderator password is strictly local and private. Only the three NEXT_PUBLIC settings are intended for browser substitution. Origin, runtime flags, proxy trust, rate budgets, source schedule, ports and age windows are server configuration. Test endpoints and development tooling switches are local controls. Session and CSRF material is generated internally. No shared signing key is required.

No packages or runtime destinations were added by this review. The local scanner uses Git, Node and the existing dotenv dependency. npm audit sends dependency metadata to the npm registry. Release review uses the authorized origin and repository metadata. Never send source, database records, local secrets or raw findings to scan services. Fresh builds may retrieve Prisma engines, package archives, OS packages and container bases. The production image prunes development dependencies. Compose remains a local recipe using a shared database owner. Separate migrations, application credentials and worker credentials before hosting.

Browser tile requests disclose the client IP, origin and visible tile coordinates. Numbered street searches disclose the search text to Census via the server. Municipal requests use source fields, timestamps, public IDs and paging information from the worker. No account credentials are required upstream. Block public tile traffic in automation. Recheck [tile policy](https://operations.osmfoundation.org/policies/tiles/) and [postal data terms](https://download.geonames.org/export/zip/readme.txt) when updating assets.
