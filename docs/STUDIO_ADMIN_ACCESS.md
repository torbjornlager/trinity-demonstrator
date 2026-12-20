# Studio Admin access

The optional Studio shield opens a dedicated Admin workspace in a separate tab.
The gateway checks the GitHub identity through OAuth2 Proxy, matches an explicit
owner and node allowlist, and requires native Admin authorization on every API
request. Client identity headers, capabilities and upstream URLs are not accepted.
The existing local Admin page continues to work without the gateway.

## Implementation

`Deployment/admin_gateway` uses Django session and CSRF middleware. An exact Origin
check additionally protects writes. Sessions and credentials stay on the Admin
origin; Studio receives only an explicit HTTPS workspace URL. The fixed registry
qualifies each target's advertised identity before operations. Logout is a protected
POST; expired or denied sessions clear the workspace without replaying writes.
Visible workspaces also recheck access on focus and periodically. Audit records omit
request bodies, OAuth credentials and issued token secrets.

`Deployment/compose.admin-access.json` defines the isolated gateway, OAuth2 Proxy
and Redis services. Images and Python dependencies are pinned. The opt-in Caddy
vhost scrubs identity headers and callback/cookie logs. Public native `/admin*`
routes remain closed. No default Studio build gains an Admin link.

## Qualification

Run `python3 tools/test-admin-access.py` for isolated HTTP integration checks.
Set `ADMIN_RUN_BROWSER=1` and install Playwright to include the browser workflow.
The fixture uses a fake provider and real native owner/no-owner nodes; it does not
qualify GitHub login. The fixture tests forged claims, denied nodes, wrong upstream
identity, CSRF/Origin rejection, valid write/restore, provider failure, session loss,
asset boundaries and protected logout. Browser checks cover Config, Runtime,
Principals, Tokens issuance/revocation, mobile layout and cross-tab logout.

CI uses `ADMIN_NATIVE_ROOT` with the shared pinned native build; the local default
uses the existing native release image. `tests/wasm/studio_admin_entry.cjs` checks
the optional Studio entry and browser-only mode exclusion. Static packaging tests
check the explicit destination and rejection of unsafe configuration.

## Controlled activation

1. Reuse the existing **Prolog Trinity N7** GitHub OAuth app with callback
   `https://n7.elfenbenstornet.se/oauth2/callback`. Put its client ID and secret in
   the private `.trinity/admin-access-stage/credentials.json`, alongside the exact
   owner login/email. Do not commit credentials. The existing N7 hostname and tunnel ingress are reused; no DNS change is needed.
2. Render the N3 canary with:
   `python3 tools/prepare-admin-access.py --credentials .trinity/admin-access-stage/credentials.json --output .trinity/admin-access-stage/rendered --nodes n3`.
   This validates a private Compose model and a captured live Caddy candidate; it
   does not deploy. Preserve the generated secrets across restarts. Keep private
   files and backups restricted to the operator.
3. Capture current native image, environment and runtime principal policies.
   Build the gateway from the reviewed checkout with its Dockerfile. Build native
   UI/startup changes over the shared patched engine image. Add `WP_ADMIN_OWNERS`
   for the selected owner while preserving existing grants. When restoring runtime
   policies, merge the intended owner grant: restoring an old empty policy would
   remove startup ownership. Do not change public execution admission.
4. Start the private Compose stack, verify readiness, then attach Caddy to
   `trinity_admin_identity`. Validate and reload the captured candidate only after
   reviewing its diff. Internal service ports must never be published to the host.
5. Qualify real GitHub login, wrong-account denial, native owner denial, expiry,
   CSRF, logout, target switching and token secret handling. Check unauthenticated
   public node `/admin*` remains closed. Publish the N3 Studio bundle with
   `--admin-url https://n7.elfenbenstornet.se/nodes/n3/admin` only after this gate.
6. Extend the explicit registry/owner startup settings and qualified Studio bundles
   to N1, N2 and N4. N5–N7 are outside this rollout.

Rollback restores the captured Caddy configuration and previous Studio/native
images and policies. Detach Caddy from the identity network if this rollout added
that attachment, and stop the Admin stack. Retain protected session/secret volumes
for investigation, or invalidate them deliberately before a later retry.

The N7 Eclipse runtime is retired. Admin is deployed at
`https://n7.elfenbenstornet.se`, reusing the existing N7 GitHub app and both
HTTPS ingress paths. Studio on N1–N4 now opens the matching protected workspace.
The gateway registry and native startup owner grants cover N1–N4. The separate
local admin service also serves the released UI. N0, N5 and N6 are unchanged.

Real GitHub login, owner access, Runtime charts, Tokens metadata, protected
logout and a fresh callback after logout have been qualified. Isolated tests
cover wrong-account/email denial, CSRF, provider failure, token lifecycle and
cross-tab logout. See [the release record](ADMIN_INTEGRATION_RELEASE_2026_12_20.md).

`Deployment/admin_owners.pl` supplies the explicit owner options to the generic
launcher and custom N1–N4 launchers. Existing runtime settings and policies are
preserved, with the intended owner grants merged into each node's policy.
For subsequent releases, capture and adapt the current private Compose model;
the initial preparation tool deliberately refuses to overwrite active N7 routes.

## GitHub provider scopes

OAuth2 Proxy 7.15.6 enriches sessions with organization/team membership before
checking the login allowlist. Its standard `user:email read:org` scopes are
required even for a username-only allowlist. Overriding this with
`read:user user:email` caused GitHub to return 403 during enrichment and the
callback to return 500. The live canary now requests the provider defaults;
GitHub may ask the owner to approve organization-read access. No repository
permission is requested. See the [pinned provider implementation](https://github.com/oauth2-proxy/oauth2-proxy/blob/v7.15.6/providers/github.go).

The owner email must match GitHub’s verified **primary** email, which can differ
from the public profile email. The optional private `owner_principal` field
preserves an existing native principal while `owner_email` identifies the verified
GitHub account. Both login and email checks remain mandatory. Authorization
diagnostics record match booleans only, without cookies, credentials or email values.
