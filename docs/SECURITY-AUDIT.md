# CleanTheStreets security and publication review

## Release follow-up

The owner verified spending and deployment settings and reconfirmed the collaborator freeze. The approved plan now replaces the obsolete profile branch with a private recovery archive. Its only unique commit was compared with the redesign. Profile editing, password changes, revocation, report history and sign-out are retained. The older theme and contribution interface and its separate migration remain recoverable from the archive. A test restore passed object verification. Historical findings below describe the pre-release repository. Prior clones and cached pull request references may retain old data. Coordinate replacement with contributors.

## Original audit baseline

Local changes are uncommitted. No files were staged, no GitHub branch or pull request was created and no deployment occurred. The feature branch starts at 805dedf, the same revision as main. This is an engineering review of selected controls. Production infrastructure, formal certification and a clean committed candidate are outside the verified results.

## Scope and boundaries

Reviewed the Next.js app and 17 route handlers including the compatibility alias, Prisma and PostgreSQL schema and migrations, image processing, eight feed adapters and scheduling, dependency lock, Docker configuration, development scripts, existing tests, documentation and Git objects. See the [endpoint inventory](SECURITY.md), [QA record](QA.md), [performance samples](PERFORMANCE.md), [dependencies](DEPENDENCIES.md) and [source register](SOURCES.md).

Visitors, bots and authenticated or compromised accounts supply untrusted requests and images. A session identifies the viewer. Server checks and conditional database writes constrain account, report, moderation and photo operations. Staff privileges come from the database. The worker is a separate operator process. Publishers supply untrusted data. Deployment operators, proxy behavior, database roles, backups, developer tools and release metadata form additional trust boundaries.

Guidance included applicable Level 2 areas of [OWASP ASVS](https://asvs.owasp.org/), the [web](https://owasp.org/Top10/2025/) and [API](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) risk lists, [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [Next.js data security](https://nextjs.org/docs/app/guides/data-security), [Prisma query safety](https://www.prisma.io/docs/orm/prisma-client/using-raw-sql/raw-queries), [PostgreSQL privileges](https://www.postgresql.org/docs/15/ddl-priv.html) and [Docker build practices](https://docs.docker.com/build/building/best-practices/).

## Findings

The table counts distinct findings in this review. Historical scanner hits and unverified infrastructure controls are tracked separately.

| Severity | Finding | Disposition |
|---|---|---|
| High | A legacy development database default in published history is still present in local configuration. Whether any running role accepts it was not tested. | Open. Treat reuse as exposed. Rotate affected roles and verify retirement before release. No evidence of production compromise was established. |
| Medium | Deleted documentation retains personal workstation paths in shared ancestry. Commit contact metadata also requires privacy review. | Open. Publication blocked pending coordinated owner remediation. |
| Medium | Registration success can disclose account availability. | Open. Generic errors and throttling reduce exposure. A verified private enrollment design and privacy decision remain necessary. |
| Medium | Current bearer token survived password changes. | Fixed. Rotate it atomically, reject expired sessions and invalidate other sessions. HTTP tests verified old token rejection. |
| Medium | Restored public details included moderation transitions. | Fixed. Filter moderation history and visibility flag, constrain detail retrieval and test after restore. |
| Medium | Operational diagnostics could retain request or upstream exception details. | Fixed in the reviewed paths. Reduced connection and seed output, replaced persisted worker error text with categories and handled photo errors. Audit infrastructure logs separately. |
| Medium | Local production-mode startup bypassed credential checks and writes accepted alternate local origins. | Fixed. Validate deployment configuration, require exact origin, restrict local DB hostnames and reject test administrator settings at production startup. |
| Medium | The previous scanner missed index-only material, metadata and files outside selected extensions. | Fixed for these gaps. Separate strict release and index checks, tested with disposable files. Pattern matching still has limits. |
| Low | Image and build context admitted unnecessary development material. | Fixed. Build inputs restricted, development dependencies pruned and runner inspected. Local Compose privileges still require replacement for hosting. |
| Low | Dense marker targets could be partially covered by controls. | Fixed in the tested views. Respect screen anchors and control bounds. Keep the full list available. |

No critical finding was confirmed. Totals are one high open, seven medium with five resolved and two open, and two low resolved.

## Repository evidence

- Verified fetch and push URLs without displaying credentials. Fetched origin, compared local refs and checked remote tips. GitHub advertised main and profile-page, no tags and no feature branch. A stale tracking ref was retained. All 62 reachable local commits, including both remote branches, and 321 distinct blobs were inspected by a local Git and Node scanner. Path variants and commit objects produced 385 scan entries. No shallow history. No Gitleaks executable was available.
- Strict history review flagged five default configuration blobs, three historical smoke fixtures, an old environment template, two documents with private paths and contact indicators including author metadata. Categories overlap. The path-bearing documents are ancestors of both advertised branches. No new live third-party credential was confirmed. Do not infer that all contact addresses are private user records. Review the configured non-noreply author identity before committing.
- The current index equals the old base and fails the staged scan. Its credential indicators include default configuration matches and a historical test fixture. The workspace check is separate. No matching credentials, forbidden artifacts or personal paths were detected in the revised workspace or matching credentials in generated application bundles. Scans cannot establish the absence of all secrets or personal data. No user database, private media or operational log was identified in release inputs. Six legacy map captures remain ignored and require separate clearance. The approved large JSON asset is an attributed postal directory.
- Ignored configuration and four existing backup files were left alone. A limited ACL review found inherited permissions without broad grants to common general-user groups on the checked dumps and secret files. Verify effective access, encryption, cloud replication and retention independently. No production data or preserved developer database was opened.
- No tracked or candidate GitHub Actions workflow was found. GitHub reported no push runs or combined statuses for the current main tip. App integrations, webhooks, deployment and billing consequences remain unverified. No paid or hosted CI was introduced.

## Local verification

| Result | Evidence |
|---|---|
| Passed | Clean npm ci, Prisma generation, lint, 13 unit and repository tests, policy covering 452 locked packages, production build and ordinary npm run verify. npm audit returned zero known advisories. Reviewed registry origins and install scripts. No new packages. |
| Passed | Disposable PostgreSQL initialization, eight migrations, synthetic legacy upgrade, synthetic backup restore, worker maintenance and health, import and status fixtures, advisory locking, cleanup, clustering and pagination. |
| Passed | Production-mode HTTP and smoke tests with visitors, ordinary accounts and a seeded moderator. Checked cookies, CSP and framing, ownership, anonymous access, profile restrictions, upload validation, photo visibility, session changes, throttling, restart persistence and unavailable rate storage. |
| Passed | Chromium, five axe states and seven viewport sizes with intercepted tiles. Local synthetic benchmarks covered up to 100k records. See the performance report for variability. |
| Passed | Zero matches for generated canaries across 275 clean output files and selected HTTP responses. Docker build and offline inspection of 17,815 final image files passed, including non-root execution, runtime dependencies and exclusion canaries. |
| Failed | Strict release scan, unchanged index scan and simulated pre-push ancestry gate. These are publication blockers. |
| Unverified | No approved exact commit to check out. No stand-alone static type checker configured. No OS advisory scanner, production network inspection, existing-installation restore in this review, independent live validation of each city's current terms or rows, real device or screen reader test, multi-day worker observation or sustained load study. |
| Inapplicable | No account deletion, password recovery or application Server Actions were found. No hosted checks were triggered. |

## Required decisions and recovery

1. Keep publication on hold. The owner must inventory default reuse, rotate affected database credentials via a trusted administrative channel, update private consumers, retire old connections and confirm the old value fails. Investigate past access and revoke sessions where warranted. Preserve backups.
2. Coordinate the treatment of shared historical personal data and contact metadata with contributors and the repository administrator. Follow [GitHub remediation guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). No deletion, force push or history rewrite has been authorized. Review registration privacy and external deployment and cost triggers.
3. Review the complete working tree, including untracked migrations and checks. Stage only approved content once the hold is resolved. Verify the index, rerun the strict gate, repeat clean installation, migration and local integration tests on the exact candidate, then inspect the committed ancestry and verify the destination anew.
4. Before hosting, validate HTTPS and secure cookie behavior, origin and proxy isolation, firewall and TLS, least privilege, secrets and backup encryption, restoration, monitoring and incident response, worker reliability, publisher terms, accessibility and capacity. Local results cannot establish production readiness.

## Follow-up review on 2026-12-26

The original review above is a baseline. The follow-up confirmed that the original development installation accepted the historical credential on an isolated restore. A protected cold backup was restored before live local work. GitHub returned zero repository hooks, workflow definitions, deployment history and environments. Pages was disabled. Actions was enabled. Personal installation and billing visibility remain separate checks.

### Rotation and privacy remediation

The local development role has been rotated offline after restoring a Windows user-encrypted cold backup outside the repository. The original accepted the new credential and rejected the old one using mandatory SCRAM authentication. Before and after comparisons covered all five application tables in this older installation and matched the restore. No migrations ran against the preserved volume. Recreated only the two inactive legacy containers with the same database volume and loopback ports. Existing review and test stacks use different settings and were left alone. No outside credentials were altered. The owner confirmed there are no external consumers or reuse.

Registration now returns a uniform 202 body, no user fields and no session cookie for valid new and repeated submissions. Both perform bcrypt work at cost 12 and share a 500 ms minimum processing target. A unique index suppresses duplicate creation. The user signs in separately and retains a safe return destination. The floor absorbs ordinary variance. Load can exceed it. Without verified ownership, a later sign-in attempt may still reveal whether a supplied credential works. Existing client and email limits, validation and CSRF remain. No external mail provider was added.

### Coordinated history cleanup plan

Rotation removes the need for a rewrite solely to invalidate the database password. Published workstation paths and personal contact metadata remain readable on both branches. An ordinary commit, mailmap, or new feature ref cannot remove them from public ancestry. A coordinated rewrite is necessary to meet this project's historical privacy requirement. Read [GitHub's guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) before proceeding.

1. Freeze pushes and coordinate with all collaborators. Recheck outstanding PRs, forks, references, integrations, billing and protection rules. Initial checks showed no open PRs or visible forks. Record both current tips again and stop on unexpected movement. Preserve the encrypted pre-change bundle and a separate copy of reviewed staged work. Keep the original checkout intact.
2. In an isolated full mirror, rehearse filtering the two retired personal-path documents, obsolete credential literals, legacy test constants and private contact references across all relevant history. Map author and committer addresses to verified noreply identities with contributor agreement. Check messages, retired files, tag objects and signing implications. Preserve source, migration contents, legitimate attribution and branch relationships. Commit IDs change and old signatures cannot carry over.
3. Compare trees, mappings, ancestry and migration digests. Review each privacy indicator, including historic templates. Run strict object scans in an isolated full checkout, rebuild and repeat candidate checks. Keep superseded private refs out of the publishing checkout. Never bypass a finding or publish a recovery ref.
4. Only with specific owner authorization for the coordinated rewrite and verified release safety, update the two named refs against their recorded tips with explicit leases. Stop on mismatch or protection failure. Never mirror-push, disable protections or merge. Verify published refs and re-clone. Coordinate clone replacement, cached references and any qualifying GitHub Support cleanup. Rotation cannot retract prior copies.
5. Reapply the reviewed application changes on the cleaned base, verify the exact tree and commit, and repeat the normal feature-branch and PR gate. Separate approval covers the two lease-protected updates subject to a collaborator freeze, rehearsal and release safety. It does not authorize deployment.

### Follow-up evidence and current gate

The owner confirmed no external password reuse and authorized a specific two-ref rewrite under a collaborator freeze. The owner could not verify deployment and spending consequences. The following work stayed local.

| Check | Outcome |
|---|---|
| Original development role | Resolved locally. Mandatory SCRAM check, matching table fingerprints, updated private consumer settings and protected recovery. |
| Registration response | Resolved for direct registration. Four synthetic fresh and duplicate comparisons returned uniform acceptance, no session and no account disclosure. The first measured pair took 527 and 529 ms. Three additional pairs were 554/530, 513/512 and 519/518 ms. Small local samples cannot demonstrate timing equivalence in production. Existing credentials and profile survived repeat registration. |
| Regression | Clean installation and production build from the staged tree. No canary in 268 build files. Fresh database initialization, HTTP security, restart persistence, smoke, browser and draft-return checks passed. Five axe states and seven layout widths passed using intercepted tiles. |
| Git safeguards | Activated both hooks locally and selected the verified GitHub noreply address. The active pre-commit check rejected the original index and accepted the revised one. The pre-push hook blocked simulated unsanitized ancestry. |
| Offline history | Used local Git object plumbing in a protected repository with no remote. Remapped contact identities, stripped invalidated signatures and sanitized historical paths, credentials, test literals and obsolete configuration. Preserved both branch graphs across 62 commits. Verified Git object integrity and compared 2,654 historical path entries and modes. All 64 migration entries matched. Only 31 blobs across 13 paths changed. No original commit ID was reachable from the rehearsed tips. Full history and index scans passed there. |
| Shared history | Still open. Both GitHub heads and the original local ancestry retain the historical material. Seven read-only pull request refs were observed. Coordinate residual references, caches and old clones with GitHub and contributors. No remote updates attempted. |
| Outstanding safety checks | Repository metadata was available with administrative read access. The personal app installation endpoint denied access and billing usage and summary endpoints returned unavailable. No affirmative cost or deployment assurance can be derived from empty repository hooks or workflow history. |

The exact release commit remains uncreated. The reviewed change set retains the existing migration bytes, including one whitespace warning for a final blank line in the roads migration. Do not change applied migration checksums to suppress that warning.

Before either protected ref update, verify installed [GitHub Apps](https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps), [spending budgets](https://docs.github.com/en/billing/how-tos/set-up-budgets), [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) and any external deployment dashboards for pushes, rewritten heads and PR events. Reconfirm the freeze and exact original tips. Reassess the plan on any change. After authorized cleanup, publish only the reviewed feature branch from the sanitized base, check its actual commit in a fresh checkout and open a PR without merging.

### Resumed offline verification

The combined release command passed on the sanitized checkout with lint, 452-package policy review, all 13 tests, production build, zero npm advisories and clean scans covering 115 index files, 208 build files and 384 historical scan entries. The active hooks accepted the sanitized index and simulated ancestry. Both published branch tips still matched the original mapping. The live repository retains the old history. A fresh check returned HTTP 403 for installation inventory and 404 for the billing summary. Deployment and cost assurance remains unresolved. No exact release commit exists.
