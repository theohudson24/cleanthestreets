# Security and reporting

Read the [publication decision](docs/SECURITY-AUDIT.md), [endpoint inventory](docs/SECURITY.md) and [isolated test procedure](docs/QA.md) before releasing.

## Report privately

Use GitHub's private vulnerability reporting option under Security if enabled. Otherwise request a private channel from the repository owner through an existing trusted contact method. Avoid posting incident details in public issues or pull requests. Provide the affected version, impact, timing and minimal sanitized evidence. Do not send credentials, database records, raw logs or personal data. Use authorized loopback fixtures only.

For suspected disclosure stop publication, limit access, preserve evidence privately, revoke affected credentials, check access logs and revoke sessions as appropriate. Coordinate any repository cleanup with the owner and affected contributors. Deleting current files alone leaves older revisions reachable. See [GitHub's sensitive data guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

## Local development

Use the README setup in a fresh checkout. Keep live secrets, backups and private media outside source and build contexts, on encrypted storage with restricted access. Check cloud sync settings separately. Use unique database roles for migrations, web traffic and workers. Never seed hosted accounts. Keep test credentials out of the production process.

After inspecting .githooks, check for existing hooks and core.hooksPath. Integrate with existing checks if present. Otherwise run the following from the repository root in each new clone.

```sh
git config --local core.hooksPath .githooks
npm run audit:staged
```

On POSIX ensure both hook files are executable. When first staging these scripts use Git's executable bit. Hooks are optional to install and local to each clone. The required checks also run as standalone commands. The pre-commit hook reads the actual index. The pre-push hook reads Git's proposed object IDs from stdin and checks their complete ancestry plus the workspace and index. It fails closed on incomplete scans, shallow clones and unapproved deletions. A retired branch requires explicit repository-local retire.<branch>.lease and retire.<branch>.bundle settings, a verified single-branch recovery bundle matching the local branch, and a full scan of that ancestry. Never retire main. Use an explicit remote lease and remove the settings immediately after retirement. Use a full checkout, review unexpected matches privately and never bypass a block.

## Before publication

1. Verify destination, latest refs, authorship, actions, webhooks, installed apps, billing and deployment settings. Use a verified privacy-preserving commit address. Review each new, deleted and binary file explicitly. Keep unverified media local.
2. Run npm run audit:staged and review the staged diff. Run npm run verify:release. The ordinary verify command reports historical privacy indicators separately. Only audit:release applies the strict gate across all local refs, HEAD and the index. It includes old local branches and cached remote refs. The template is pinned after newline normalization. Review every change and update its digest only for a verified safe template.
3. Repeat the database, worker, security, smoke, browser, performance and container checks in [QA](docs/QA.md) on a clean copy of the exact candidate. Check the commit IDs again before publishing. Automated checks cannot establish that every string or photograph is safe.
4. Enable native secret scanning, push protection, Dependabot alerts, private reporting and branch protection wherever included without cost. Do not change visibility or activate billing to enable them. No hosted workflow is required by this project.
