# Development rules

## Shared simulator UI

Use one default PhoneMe UI across scenario and device hosts. simulator-react owns shared screens/primitives, simulator-device owns composition, and simulator-theme-bootstrap owns shared styling/tokens. Hosts supply data, callbacks, permissions and feature forms; do not create parallel skins or copy package screens. Preserve accessible states, custom slots, scenario actions and telemetry. Do not add re-exports or compatibility aliases. Verify packed artifacts in both DeliveryPlus and PhoneMe plus the device gallery before claiming parity. Local prerelease artifacts are not a published release.

Keep page banners flush to the screen edges and put insets on content only. Composer actions must have one explicit owner, independent of primary-menu state. Verify both scenario and device-app Home paths, selected-row contrast under custom appearance, and child-control clipping at 200% text; a non-overflowing outer shell can still clip its children.

SMS reply textareas are flush to the screen sides and the navigation below them; keep padding inside the textarea, not around its composer. In Call Details, related history rows are informational (no row button, focus target, or selected highlight); the main history list still navigates. The simulator mailbox omits PhoneMe's Imported email source; the separate Imports and backups archive remains available. SMS send restrictions stay accessible through the disabled action's description and title without adding footer prose.

Shared device pages use `simulator-app-page`, never a host's generic `screen-content` class. Put the header outside content wrappers and apply the shared content inset exactly once. Check the visible card/list edges, including nested Photos, Vault, mailbox and contact forms; measuring only the outer wrapper misses doubled margins. The gallery must exercise device-app routes as well as scenario routes. After replacing local package artifacts, restart its Vite dependency cache with `--force` before measuring. Compare header edges to the inner screen, excluding the bezel.

## Module ownership

Read `docs/module-organization.md`. Group device apps by feature, common controls under `ui`, host contexts under `contract`, and diagnostics under `developer-tools`. Internal modules import their declaring owners. Use explicit public owner modules; do not add barrels or compatibility shims. Run `yarn check:modules` and migrate consumers when moving public modules. Builds must remove stale generated modules.

## Public module contract

Import from the declaring module through explicit package subpaths. There is no root barrel. Core owns domain contracts and built-in app/screen constants; React owns reusable behavior and presentation; device owns composition. Do not add re-exports, alias wrappers, or forwarding-only modules. Browser page IDs remain case-sensitive author data. Run `yarn check:modules`, strict typechecks, lint, tests, build, and `yarn smoke:package` for package boundary changes. Every package typecheck includes tests. Update both host imports and artifact pins together.

Local integration tarballs must be allowlisted and recorded with SHA-256 in `vendor/npm/manifest.json`; run `yarn check:artifacts` before building. Never publish file-based dependencies: `yarn check:release` must pass before publication. These audit prereleases are local and unpublished.

## Canonical input and presentation contracts

Follow docs/MIGRATION.md. Do not restore the synthetic template conversion, label-derived call kinds, old phone-shell CSS selectors, Bootstrap tone aliases, or old serialized field readers. Migrations belong in offline tooling, outside runtime code. Update package owner imports, both hosts, tests and theme together. Preserve distinct telemetry/navigation and editable-value/datasource behavior.

Shared device Settings uses `simulator-device/apps/SimulatorDeviceSettings`. Appearance tokens/presets come from `simulator-theme-bootstrap/appearance`; regional and device-backup forms come from `simulator-react/apps/settings`. Hosts own saved preferences, country options and persistence; use typed adapters and slots for genuine provider/server features. Keep Twilio, microphone, server-history, blocking, contact-merge and simulated-device-data controls outside the portable demo. PhoneMe explicitly adds DeviceBackup, blocked numbers and contact merging through the settings children slot; never mount them by default. Verify backup confirmations/password preservation, preference Apply/Reset, one Back menu, single card inset and child bounds at 200% text.

Use `views/contacts/ContactDetailPanel` for read-only contact details in scenario and host routes. Supply image, capability/action, notice and metadata slots rather than creating host contact-card markup or CSS. Preserve all labeled phone/email/postal values, focus restoration, list-return navigation and action telemetry. Additional metadata is additive; hosts that render the same postal addresses explicitly pass showPostalAddresses=false. Preserve standalone local navigation outside the detail content scroller.

Saved call-history rows open the shared `PhoneHistoryDetail` from the default simulator. Keep selection in the session reducer so shell Back first returns to history and restores row focus; explicit BackToPrimary still opens Home. Related calls match the complete normalized number, with unknown numbers isolated by entry ID. Preserve authored timestamp text, incoming/voicemail actions and host navigation interception; do not turn related detail rows into actions.

Call-history banners use `simulator-react/views/phone/PhoneHistoryHeader`. Its shared locale keys own Call History and Call Details. Both scenario screens and PhoneMe adapters use this component; do not recreate host headers or duplicate their title strings.

<!-- shared-sonar-policy:start -->

## Required Sonar and dependency verification

Before completing package code, configuration or dependency changes, read and
follow the
[shared Sonar code and dependency audit](.codex/skills/sonar-code-audit/SKILL.md).
This is a required completion and merge check, even when CI and the quality
gate pass.

Use fresh evidence for the final revision and inspect code issues, security
hotspots and the separate dependency-risk inventory, including new advisories
against unchanged dependencies. Cover owned languages/manifests and
direct/transitive production/development dependencies. Reconcile repository and
provider inventories. Require zero unresolved actionable findings/risks and 100%
overall/new coverage for eligible owned authored executable code, including
scripts/examples and nested languages. Enforce raw uncovered counts and complete
inventories in CI; a runtime-only report or rounded badge is insufficient. Fix
all in-scope findings or record an evidence-backed, properly reviewed false-positive
or safe disposition; Accepted genuine risk remains incomplete. Explicitly report remaining
risks and unavailable verification. Preserve stronger existing gates and run the
owning package's required checks. A skill instruction or passing gate does not
establish that the actual findings were reviewed.

Enforce the shared OIDC publication policy in required CI and every eligible
publication path. Reject token fallbacks and unexpected/wildcard/obsolete trusted
publishers. Publishing requires a complete reviewed registry inventory no older
than seven days; recorded evidence is not a live registry query. Keep archived
and RuleAtlas repositories excluded and preserve stronger package requirements.
<!-- shared-sonar-policy:end -->

## Generated code

When preparing a commit, reviewing generated files or changing generation or artifact tracking, follow [Generated code hygiene](.codex/skills/generated-code-hygiene/SKILL.md).
