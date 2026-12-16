# Included mocked Pages

The shared browser owns navigation for both scenario and device-app hosts.
Messages and email make an authored HTTP(S) URL actionable only when it resolves
to a Page included in the simulator. Activating it opens Internet and selects that
Page; it never opens an external browser tab. Standalone message/mail components
without a `MockPageLinkContext` retain plain text.

Matching normalizes the URL origin and ignores fragments. Page IDs, paths and
query values stay case-sensitive. Credential-bearing URLs, non-HTTP(S) schemes
and unrelated addresses do not resolve. Trailing sentence punctuation is removed
only when needed to match an included authored address.

`SimulatorWithSession` supplies the context for scenario routes.
`SimulatorDeviceApps` supplies it for device-app routes. A host composing these
screens directly may use the public `contract/MockPageLinks` context with its
included Pages and existing simulator action dispatcher.

## Immutable content resolution

For a retained Page, the authored HTML content can contain a compact reference:
`page:page_key@` followed by its 64-character lowercase SHA-256 version.
Supply `BrowserPageContentContext` from `apps/browser/BrowserPageContent` to load
that exact key/version through the host's authenticated content store. The
resolver receives an `AbortSignal`; it must honor cancellation and verify the
retained bytes before returning them. The package does not fetch arbitrary URLs
or resolve a reference against a mutable catalog entry.

A resolver may return HTML or a `BrowserPageComponent` whose `render(navigate)`
callback provides a package-owned interactive Page renderer. Local actions route
through `navigate`; the browser keeps its existing sandbox and navigation history.
A missing resolver, invalid reference or failed lookup produces the shared
unavailable state instead of silently displaying another Page.

## Browser Home

Use `browser.defaultPageId` to select the simulator's starting Internet Page.
The shared browser Home action returns to that included Page. A mocked search
Page is ordinary authored content: hosts include and select it, while its links
remain within the same authored Page set. Creating a new default must not remove
the other included Pages or rewrite retained test snapshots.

Scenario browser history remains owned by the simulator session. `BrowserSimulatorView`
passes the retained browser stack and Back callback into the shared workbench; the
registry records workbench navigation through `BROWSER_SCREEN`, independently of
click telemetry. Returning from another app reconstructs the Back toolbar from that
retained stack. Forward navigation stays in the mounted workbench and records its
destination through the same session callback. Standalone and device workbenches
without a supplied stack retain their local history behavior.
Temporary search results and unavailable URLs are local browser entries. Their Back
button returns through local history without consuming the authored session stack;
ordinary host rerenders preserve that local return path.
