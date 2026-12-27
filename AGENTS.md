# CleanTheStreets project instructions

## Cost and Dependency Policy

CleanTheStreets is a zero-cost, external API key-free project. This policy applies to every future developer and AI agent working in this repository.

1. Prioritize open-source software, self-hosted infrastructure and freely accessible data.
2. Avoid paid services, external API keys and third-party access tokens, even on free tiers.
3. Avoid subscriptions, mandatory external accounts, trials and expiring credits.
4. Do not use services requiring billing registration, a credit card or automatic paid conversion.
5. Verify current official licenses, attribution and usage policies before adding dependencies.
6. Preserve functionality and existing data when replacing a service.
7. Document every new external network dependency in docs/DEPENDENCIES.md and update the reviewed inventory in scripts/policy.mjs. Review build, test and runtime traffic.
8. Never circumvent restrictions, quotas or access controls. Do not download public map tiles in automated tests, bulk or offline jobs.
9. Protect internal database, authentication, session and transport secrets. Do not commit or log them. These internal credentials remain necessary.
10. Obtain explicit project owner approval before introducing any exception to this architecture.

Run npm run audit:policy and npm test alongside lint and the relevant integration checks. Use isolated databases for synthetic tests and additive migrations with verified backups for existing installations. Keep PROGRESS.md current during infrastructure work.

## Security, performance and preservation

These rules apply to developers and agents across the repository.

- Default to private access. Require authentication, resource authorization, ownership or explicit role checks on the server and constrain the database mutation itself. Use least-privilege roles. Protect writes with CSRF and an exact trusted origin.
- Strictly validate route, query, body, session, upload and upstream input. Use parameterized SQL and explicit public response fields. Keep private data out of shared caches, HTML, client modules, errors and logs.
- Bound every public query, stream, external response, cache, retry loop, upload, expensive operation and background job. Enforce persistent rate limits, safe image decoding, visibility, storage budgets, cleanup and provider allowlists. Never activate a public job trigger.
- Keep the map responsive and accessible. Fetch bounded groups and list pages, retain viewport and filter state, support keyboard navigation and respect reduced motion. Profile SQL and client work before adding indexes, caches, dependencies or rendering complexity.
- Preserve existing user data, all five approved categories, source attribution, identifiers, closure semantics and repair evidence. A closed ticket alone cannot establish repair. Rehearse migrations on verified restores.
- Run npm run verify, npm audit and applicable local security, integration, worker, browser, accessibility and performance checks. Use isolated loopback fixtures for security and load tests. Never automate requests for public tiles. Keep the endpoint inventory, evidence, limitations and next actions current in docs and PROGRESS.md.
- Avoid unsupported claims about performance, security, service availability or compliance. Never deploy, merge, push or modify production data without explicit authorization.

## Mandatory release and privacy checks

- Never hardcode credentials, commit real environment files, or publish account details, backups, uploads, dumps, traces or private logs. Generate unique local test credentials. Do not print hashes, tokens, URLs with credentials, exception bodies, user input or personal paths.
- Review licenses, registry sources, install scripts, permissions and network traffic before installing dependencies. Keep the zero-cost, keyless policy. Preserve migration history and rehearse upgrades on a verified restore.
- Enforce server-side identity, least privilege, strict validation, CSRF, bounded requests, rate limits and explicit public projections. Include negative ownership, session and privacy regression tests with every affected change.
- Before each commit review the complete index and run npm run audit:staged. Before every push fetch current refs, inspect authorship and run npm run verify:release plus applicable disposable security, browser, worker, migration and load suites. Scan the actual outgoing commits. Follow SECURITY.md. Never bypass hooks, failing checks, branch protections or a publication hold.
- Report failures, skipped checks, outstanding production controls and deployment or billing uncertainty accurately. Stop publication on sensitive history and coordinate rotation and cleanup privately with the owner. Never rewrite history or deploy without explicit authorization.
