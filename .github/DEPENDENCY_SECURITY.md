# Dependency security

Maintainer: SignalSafeSoftware repository owners. Review this baseline monthly and
when workflows, package managers, default branches or publishing methods change.

## Protection baseline

- Dependabot alerts, dependency graph and automatic security updates are enabled.
- `.github/dependabot.yml` schedules version updates for the repository's owned
  manifests and workflows. Keep documented compatibility ignores; a major upgrade
  requires its normal coordinated migration.
- Every pull request runs `Dependency review`: GitHub dependency review (new high/critical vulnerabilities in runtime, development and unknown scopes).
- The default branch (`main`) uses the `Dependency protection`
  repository ruleset: pull requests, resolved conversations and required checks;
  deletion and force pushes are blocked. No routine bypass is configured.
- Independent review is required where the project's contribution instructions
  require it. The ruleset does not require an unavailable second maintainer's
  approval in this single-maintainer organization.

## Required check contexts

- `Checks (Node 22)`
- `Checks (Node 24)`
- `Dependency review`
- `Packed runtime (Node 19)`
- `Packed runtime (Node 19.0.0)`
- `Packed runtime (Node 20)`
- `Packed runtime (Node 21)`
- `Packed runtime (Node 22)`
- `Packed runtime (Node 23)`
- `Packed runtime (Node 24)`
- `Smoke package (Node 22)`
- `Smoke package (Node 24)`
- `SonarCloud scan`
- `Tests (Node 22)`
- `Tests (Node 24)`

These names match GitHub Actions check contexts. After a workflow/job rename,
update the ruleset in repository Settings → Rules before relying on the new name.
Keep required workflows eligible for every pull request to the protected branch;
workflow-level path filters can otherwise leave required checks pending forever.

## Handling dependency updates

Inspect the release notes and dependency diff. Merge only after the required and
applicable checks pass. Major versions, peer/runtime changes and documented
compatibility exceptions require review and relevant integration verification;
no blanket Dependabot auto-merge is configured. Vulnerability alerts can exist
before a patch is available; enabling protection does not resolve that backlog.
Do not dismiss an alert merely to obtain a passing check.

## npm publishing

Publishing uses the configured GitHub Actions trusted publisher and short-lived
OIDC credentials. A successful tagged OIDC publication was verified during the
November 2026 migration. npm publishing jobs do not read `NPM_TOKEN` or
`NODE_AUTH_TOKEN` secrets. Keep registry-install credentials separate from
publishing and never restore a permanent publish token as a fallback.

## Complete frozen dependency inventory

The existing required `Checks (Node 22)` and `Checks (Node 24)` contexts run
`npm run audit:dependencies` using npm 11.21.2. Yarn remains the installation and
resolution authority. The audit builds a disposable npm advisory inventory from
every unique package/version in the committed Yarn lock, including development
tools, aliases and optional binaries for other platforms. The virtual inventory
is not an installed dependency topology or another application lockfile.
Informational and higher advisories fail the check. Empty/malformed input,
untrusted or mismatched tarball identities, registry/process failures and
interrupted scans also fail verification. The separately pinned Madge 8.0.0
cycle-check tool requires review of its own resolved lock.

The required `SonarCloud scan` analyzes owned runtime and production build tools,
the shipped authoring example and workflows. Test support, type tests, Vitest
configuration and packed/runtime consumer harnesses are classified as tests.
Fresh lcov includes production build tools; the existing 100% line, statement,
branch and function requirements remain enforced for `src/**`. The scanner
waits for the configured quality gate and retains the existing fork guard.
The obsolete reporting step that queried `main` for every PR was removed;
final branch/PR findings and hotspots still require explicit review.

## December 2026 remediation and contextual risks

The development dependency jsdom moves from 31.0.1 to the supported exact parent
31.2.0, selecting Undici 8.14.1 instead of 8.13.1. This includes Undici's
[security fixes](https://github.com/nodejs/undici/releases/tag/v8.14.1).
These test tools require Node 22.22.2 or newer on the Node 22 CI cohort and
24.15.0 or newer on Node 24. The package's published Node 19+ runtime contract
is unchanged and is verified separately using installed production artifacts.

Picomatch 4.0.7 remains in Vite/Vitest development tooling. The active
[CVE-2026-138148](https://github.com/advisories/GHSA-xf29-59h2-f9gj)
concerns glob exclusions used as resource-access controls; no fixed release is
identified. Installed Vite 8.3.8 really does compile `server.fs.deny` with
Picomatch into `fsDenyGlob`, which `isFileLoadingAllowed` consults. This must not
be classified as safe merely because the dependency is a development tool.
This repository has no Vite application/gallery configuration or development
server command. Its normal build uses TypeScript and the ESM import fixer;
Vitest uses checked-in discovery/coverage globs. Runtime package source does not
import Vite or Picomatch, and the installed production graph is verified
separately. Review any actual gallery or host development-server exposure in
its owning repository; this evidence does not establish those hosts are safe.

The separate [CVE-2026-112366](https://github.com/advisories/GHSA-fc5q-39xc-vjpf)
was withdrawn. Keep that status separate from the active exclusion issue.
No platform disposition or user risk acceptance is implied by this document.
An npm audit with zero advisories does not settle these separate Sonar findings.

The supplied baseline code inventory contains zero code issues; its hotspot
endpoint returned HTTP 404 and remains unknown. Fresh configured Sonar code,
hotspot and dependency analysis of the final revision remains a completion
requirement. No license allow/deny policy or malicious-package service is
configured here. Registry license metadata is inventory evidence, not legal
clearance or complete malicious-package detection.
