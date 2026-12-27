# Security review and endpoint inventory

Original review on December 25, 2026. See the [December 26 release decision](SECURITY-AUDIT.md). This records the controls in the working tree and identified gaps. It is not a certification. Evidence comes from local code inspection, [verification results](QA.md), automated fixtures, PostgreSQL restores and the production-mode loopback app.

## Boundaries

- Browser state, draft fields, cookies, IDs, upload bytes and provider data are untrusted. Authorize on every request. Session identity is server-derived. The tab retains drafts for up to an hour, binds signed-in drafts to the account and clears them at logout. Anonymous drafts can be claimed during sign-in. Keep shared browsers private.
- HTTPS terminates at a future trusted proxy. Only set TRUST_PROXY=true if the app is unreachable by any other path and the proxy overwrites X-Real-IP with one validated client IP. Otherwise all users share a conservative client bucket. Never derive identity from arbitrary forwarding chains. Hashed throttle keys are pseudonymous. The local service uses loopback only.
- The server reads private PostgreSQL through Prisma. The worker uses one pg connection and per-source advisory locks. No web endpoint runs migrations, sync, seed, restore, cleanup or arbitrary commands. Operators control process and database access. Local Compose role sharing is for development only.
- The browser requests map tiles and optionally device location. Census receives explicitly submitted numbered addresses. A local prefix index serves cities and states, and a local table serves ZIPs. The server and worker only contact reviewed HTTPS origins, with URL validation and redirects disabled. Treat responses as untrusted even if the host is recognized. See the [provider register](DEPENDENCIES.md).
- There are no application Server Actions. Next route handlers and page rendering are separate boundaries. Auth, Prisma and request security are server-only modules. Personal data stays behind session checks. Report DTOs exclude user IDs, email, raw input, file bytes, token hashes and private profile data. Owner and admin action flags reflect only the current viewer. Report text, exact coordinates and attached photos are intentionally public.

## Endpoint inventory

All rates below are defaults. RATE_LIMIT_PERCENT accepts integers from 1 through 100 and scales each bucket down, rounded down with a floor of one. Use identical values on every instance. All API paths below start with /api. A client limit is per trusted IP or the shared fallback. R means 120 reads per minute per client across the default read bucket. API query length is capped at 2,048 characters and duplicate parameters are refused. Mutation routes require same-origin checks, a matching CSRF cookie and header, and no query parameters. JSON routes require application/json, at most 16 KiB actual bytes and a 10-second body deadline. Anonymous authentication routes use CSRF too. All API responses carry no-store directives. Next also supplies method negotiation and HEAD for GET routes.

| Endpoint | Method | Authentication | Authorization | Input validation | Rate limit | Resource limits | Sensitive data exposure |
|---|---|---|---|---|---|---|---|
| /auth/csrf | GET | Public | Client cookie | 64 hex | 120/min client | One token | CSRF token readable by same origin |
| /auth/session | GET | Optional | Own session | Hashed cookie and expiry | R | One session | Own profile or null |
| /auth/signup | POST | Public | Always regular user | Normalized email, display name, new password | 6/hour client and 5/10 min email | bcrypt 12 | Uniform 202 and sign-in instructions. No profile or session cookie |
| /auth/signin | POST | Public | Existing permitted account | Normalized email, 8–72 bytes subject to character minimum | 30/15 min client, 5 failures or in-flight attempts/15 min email | bcrypt check including unknown accounts | Generic 401, own session on success |
| /auth/signout | POST | Optional | Only presented token | CSRF, cookie | 30/min client | One session | Clears client cookies and invalidates session |
| /profile | GET | Required | Self | Session only | R | Grouped status totals | Own account details |
| /profile | PATCH | Required | Self | Name 2–60, bio 280, location 120, HTTPS avatar URL text | 20/hour user | One profile, grouped counts | Self only |
| /profile/password | PATCH | Required | Self and current password | New password differs, bounded input | 5/hour user | Conditional password update, rotate current session and revoke all others | Success flag |
| /me/reports | GET | Required | Self | Limit 1–250 | R | 250 rows, image references | Own history |
| /reports | GET | Optional | Public visible reports or self with mine | Strict category, status, mine, pagination | R | 100/page, page ≤10,000 | Sanitized reports |
| /reports | POST | Required | Self, owned unexpired pending photos | US point, five categories, text bounds, optional submission UUID | 10/hour user | 5 photos, 500 description and 200 address characters | Public report |
| /reports/[id] | GET | Optional | Visible reports, hidden or disabled only for admin | Positive 32-bit ID | R | 10 events and 10 observations | Report and source. Hide and restore events and hidden flag are admin-only |
| /reports/[id] | PATCH | Required | Community owner or admin. Only admin can set status or hide. Imported records permit only admin hide/restore | Strict mutable fields | 30/15 min user, admin also 20/hour | One conditional update and event | Report DTO |
| /reports/[id] | DELETE | Required | Community owner or admin only | Positive ID | 15/15 min user | Linked image deletion in transaction | Success flag |
| /reports/[id]/observations | POST | Required | Visible report | Two allowed observation types | 30/hour user | One current vote per user/report, repeat suppression | No actor returned |
| /map | GET | Public | Visible community and enabled sources | Strict bounds, dateline wrap, category, status, source, zoom 1–20 | 60/min client | 30 list rows, adaptive grid, page ≤10,000, SQL timeout 4s | Public pins, coverage and counts |
| /search | GET | Public | Explicit submissions | One query, 2–150 characters | 20/min client. Census misses also 10/min client, 25/min global | 8 matches, 8s, 512 KiB, 256-entry 15-minute process cache | Street query goes to Census and may enter URL logs |
| /uploads and /uploads/signature | POST | Required | Authenticated owner | Decoded single JPEG, PNG or WebP | 10/hour user, 60/min global | Raw and output ≤5 MiB, 30s input, 2 jobs/process | Pending UUID only, compatibility alias returns no signing key |
| /photos/[id] | GET | Public | Only attached visible reports with enabled provenance | UUID | 90/min client | One WebP, ≤5 MiB | Public image, same-origin and nosniff |
| /leaderboard | GET | Public | Retired compatibility endpoint | Ignores optional legacy period | R | Constant empty array | None |

| Page or asset | Method | Access and validation | Limits and exposure |
|---|---|---|---|
| /, /map, /issue/[id] | GET | Public map. Shared view parameters checked by UI and API. ID validated at API | Shell only, data and bounds governed by API |
| /report, /report/success | GET | Draft UI public, authenticated API submission. Success redirects with numeric ID | No mutation by navigation |
| /signin, /signup | GET | Public. Local return-path allowlist with decoding and control checks | No login by navigation |
| /profile, /me/reports | GET | Public shell. Personal data requires session API | Private response data never rendered from URL IDs |
| /about, /privacy, /help | GET | Public. About reads at most 50 enabled source descriptors | No account data |
| /leaderboard | GET | Retired redirect to map | No user ranking |
| /favicon.ico, /icon.svg, /_next/static/* | GET | Public build assets | Cacheable immutable chunks where applicable. Image optimizer disabled. /tiles is only an optional operator-provided service |

Page requests have a query length guard and per-request script nonce. There is no in-app IP quota on HTML, static content, invalid paths or transport connections. Limit these at the edge. Protect private page and RSC responses from intermediary caching. CSP uses strict-dynamic with nonced scripts, denies frames, plugins and base tags, and restricts image hosts. Leaflet needs inline styles. Development permits local tooling. HSTS is effective on HTTPS only.

## Findings and decisions

| Severity | Finding and response | Residual status |
|---|---|---|
| High | Public reads lacked endpoint budgets. JSON parsing and remote responses lacked byte caps. Added PostgreSQL counters, deadlines, result bounds and concurrency limits. | Application safeguards verified locally. Proxy and infrastructure capacity remain open. |
| High | Login could finish with a previously verified password during a concurrent password change. The session transaction now locks and rechecks the account. Signout no longer swallows database failure. | Reviewed transaction ordering. Logout, password revocation and expiry exercised. |
| High | Historical development defaults and test identities could be copied into a hosted setup. Public startup validates origin, test configuration and database role. Test identities are blocked outside explicit loopback mode. | Existing local configuration needs operator rotation before reuse. Public provisioning unverified. |
| Medium | Sensitive data could enter security logs. Limited security events to method, event type and timestamp. Added redacted secret scans, private cache policy and server-only boundaries. | Check reverse proxy and platform logs separately. |
| Medium | Signed-in draft isolation, simultaneous claims, repeated observations, and administrative mutations needed stronger guards. Bound drafts to owners, serialized writes and separated source evidence. | Shared-device storage and account switching still require user care. |
| Medium | Public uploads and import resources needed limits. Bounded streams, decoding, concurrency and trusted destinations. | Real image content can include personal information. Moderation and retention procedures still required. |
| Medium | Missing script policy and production transport safeguards. Added per-request CSP nonces, HSTS and startup validation. | Inline styles remain enabled. No real TLS or external proxy validation. |
| Medium | Registration previously revealed address availability. The response now matches for new and existing addresses. | Separate sign-in required. No verified email flow or MFA. Indirect inference through later authentication remains possible. |
| Low | Automatic browser caching and long-running availability can differ by device or provider. | Test actual devices, screen readers, proxy cache behavior and sustained traffic before launch. |

No confirmed critical finding remains from this local review. The rating covers reviewed functionality only.

### Verification target

Use [OWASP ASVS 5](https://asvs.owasp.org/), [OWASP API Top 10](https://api-security.owasp.org/editions/2023/en/0x11-t10/) and [Next data security](https://nextjs.org/docs/app/guides/data-security). This is a targeted Level 2 review. Unlisted requirements remain unassessed.

| ASVS area | Applicability and local result | Evidence or gap |
|---|---|---|
| V1–V2 encoding and validation, V4 APIs | Applicable, selected checks passed | Strict Zod objects, React text escaping, parameterized raw SQL, fixed normalized import keys, bounded payload tests |
| V3 browser | Applicable, partial | [Next nonce CSP](https://nextjs.org/docs/app/guides/content-security-policy), CSRF, origin, clickjacking and redirect checks. Inline styling exception and live hosting remain |
| V5 file handling | Applicable, selected checks passed | Signature, pixel and dimension limits, ownership, hidden and pending denial, quota and backup evidence |
| V6 authentication | Applicable, partial | [6.2.1–3 and 6.2.6–8](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md) covered by password validation, change, masking and browser form review. 6.2.4 and 6.2.5 unmet, no comprehensive common-password list and current composition rules. 6.2.9 limited by [bcrypt byte ceiling](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). No MFA. |
| V7–V8 session and authorization | Applicable, selected checks passed | 256-bit random fresh session token, SHA-256 digest, 30-day absolute expiration, Secure HttpOnly SameSite=Lax, current-password verification, conditional report writes. No separate inactivity timeout. |
| V9–V10 self-contained tokens and OAuth | Not applicable | Opaque local sessions only |
| V11–V12 cryptography and transport | Applicable, partial | Established library operations. Public certificate, PostgreSQL transport and privileged host controls unverified |
| V13–V16 configuration, privacy, architecture, logging | Applicable, partial | Startup validation, secret and policy scans, response projection and reduced log fields. Operator retention and production alerting open |
| V17 WebRTC | Not applicable | No real-time media subsystem |

### Operations and incident handling

Use separate runtime and migration roles with restricted grants. Public mode requires a canonical HTTPS APP_ORIGIN, a non-default PostgreSQL role, a private strong password of at least 24 decoded characters and at least eight distinct characters, a database outside _dev and _test, and no LOCAL_ADMIN_PASSWORD. Never expose a process configured for loopback. Use private DB transport with verified TLS off host. Only locally trusted operators may use CLI tools. Keep worker credentials separate. Set body, request, connection, TLS and bandwidth budgets at the proxy. Bind backend ports privately. Disable sensitive logging and test restoration and disk alerts. Database counters do not prevent distributed denial of service.

Session tokens are generated internally. Do not copy test users to a public deployment. The historical scan recognized five blobs containing default DB credentials, and the independent development configuration uses a legacy default. Treat any reuse as exposed. Inventory affected roles, rotate via an interactive privileged connection, update private application and worker settings, restart them, terminate obsolete connections and review access. Revoke affected sessions if account data may have been accessed. Preserve history and backups. Do not print a connection URL in logs. Scans check selected patterns and local configuration values, and cannot prove absence of secrets.

Counters use atomic PostgreSQL upserts with a fixed expiry. Successful sign-ins release their temporary account reservation. Failed attempts expire automatically. Six registrations allow several legitimate users on one network. Ten report attempts accommodate retries and nearby distinct issues. Review shared-network rejection rates before tuning. The worker purges expired counters and sessions in bounded batches, and requests occasionally reclaim expired counters. Repeated identical submissions are coalesced or receive a conflict for review, never a permanent ban. Moderators should inspect location, timing, duplicate links and official evidence before hiding a report. Record the action, avoid altering municipal facts, and restore mistakes. Local status observations cannot mark an official ticket repaired.

New images are decoded at up to 36 MP and 12,000 pixels per axis, reoriented and re-encoded as metadata-free WebP up to 1,600 pixels. An eight-second Sharp processing timeout supplements byte and worker limits. Existing derivatives remain readable. The original filename is ignored. No user-controlled file paths or external fetches. Pending uploads expire after two hours. Ten pending photos per owner, 50 MiB per owner and 1 GiB total are enforced under a database lock. See [capacity notes](DEPENDENCIES.md).

Worker HTTP requests reject redirects and unapproved origins. Response limits are 16 MiB for JSON and 512 MiB for streamed CSV with a 64 KB record budget. Source operations have an eight-minute abort signal, statement and lock deadlines, and sequential paging. Compose restricts the worker to one CPU and 768 MiB. The app defaults to eight Prisma connections, a four-second pool wait, five-second connect and twelve-second socket timeouts. Budget connections across all replicas.

## December 26 response and error contract

All 17 route files are covered above, including the upload alias. GET and derived HEAD handlers use URL and cookie inputs only. No body is parsed for signout or deletion. Apply transport-level size and duration limits to all methods at the proxy, including ignored bodies. Unsupported methods use framework negotiation. JSON validation, authentication, authorization, resource visibility, conflicts, payload size, media type and rate budgets generally produce 400, 401, 403, 404, 409, 413, 415 and 429 respectively. Upload validation combines decode and size failures into 400. Database or upstream failures return generic errors. Throttle-store read failures return 503. Quota exhaustion returns 507. Error JSON has a public message, while missing media may be empty. No access control depends on a client flag.

- The authenticated session returns the viewer's ID, email, display name, avatar URL, bio, location, role and timestamps. The profile adds membership and report totals, status counts and fixed rate. The public leaderboard returns an empty list.
- Reports expose road damage, public text, location, dates, status, severity, municipal identifiers, evidence, source attribution, age, public image URLs, restoration count and viewer permissions. Detail adds at most ten observation types and dates and ten events with action, timestamp and evidence. Hide and restore actions and the visibility flag are restricted to moderators. Event actors, photo owners, account identifiers and raw municipal inputs are excluded.
- Map cards include report identity, display category and status, coordinates, dates, street, city, state, source, age and freshness. Groups contain centroid and count. Coverage describes enabled publishers and freshness. Search returns display name, coordinates and zoom. Media responses contain normalized bytes. The upload response contains the pending ID only. Successful observation, deletion, password change and signout responses indicate success.
- New session tokens and CSRF cookies replace current cookies on password change. The previous bearer token and all other sessions become invalid in the same transaction. An expired or revoked session causes rollback. Use the exact configured origin, including scheme, hostname and port, even on loopback.
- Keep security logs access-controlled and short-lived. Suppress request URLs, headers, SQL, bind parameters, bodies and environment data at infrastructure boundaries. Expire operational logs on a documented schedule and remove expired session and upload data using the worker. Investigate repeated 429, 5xx, storage and freshness events using aggregate counters. No host retention policy was verified.
