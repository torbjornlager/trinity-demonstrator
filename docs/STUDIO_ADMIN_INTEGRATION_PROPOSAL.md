# Secure Admin access from Studio — proposal

Status: implemented on the Studio Admin feature branch and qualified with isolated
fixtures. Production activation and real GitHub qualification are pending dedicated
provider qualification. The existing N7 app and hostname are now selected. See [implementation and rollout](STUDIO_ADMIN_ACCESS.md).
The findings below describe the pre-integration deployment.
Tokens UI work is complete separately; see [the Tokens guide](ADMIN_TOKENS_STUDIO.md).

## Findings in the existing project

| Existing piece | Evidence | Meaning for the integration |
| --- | --- | --- |
| Demonstrator shield | `web/demonstrator.html`, `nodeIsAdmin`, `probeAdminAccess`, `adminPageUrl` | The shield-shaped SVG links to Admin after a successful `/admin/config` probe. It does not implement GitHub OAuth. |
| Studio menu | `web/vendor/studio/js/components/node-menu.js`, `adminLink` | An Admin console item already exists and is gated by `nodeIsAdmin`. |
| Studio permission probe | `web/vendor/studio/js/node.js`, `probeAdmin`; `web/studio.html`, `announceNode` | The public Studio currently invokes this probe only when `host.localWebHub` is configured. Adding a tab alone would not establish public authenticated access. |
| Existing sign-in links | `web/vendor/trinity-host.js`; `docs/CDN_REMOTE_AUTH.md` | Configured login/logout paths resolve against the selected service. Studio has sign-in/out and reconnect controls; it does not obtain provider credentials. |
| Historical GitHub gate | `Deployment/Caddyfile` N5 block; `Deployment/compose.yaml`, `oauth2_n5`; `Deployment/.env.n5-sso.example` | Caddy used `forward_auth` to oauth2-proxy, an explicit GitHub account allowlist, and a verified identity mapped to the native principal policy. |
| Current public N5 model | `Deployment/Caddyfile.trealla-n5-public`; `docs/WP_NET_ADDRESS_PLAN.md` | Public admission replaced that route. The documentation records the OAuth sidecar as unused. |
| Current startup owner configuration | `Deployment/start_node.pl`, `owner_option` | `WP_OWNER` currently adds an owner only for PRIVATE startup mode. It is not a ready-made way to add owner administration to public OPEN nodes. |

Read-only checks of the running `deployment-caddy-1` configuration found no
`forward_auth oauth2_n5` or `/oauth2/*` handler. Unauthenticated public GETs to
`/admin`, `/admin/config` and `/oauth2/sign_in` returned 404 on N3 and N5.
This verifies those paths, not a completed GitHub sign-in: no OAuth credentials
were read, no login session was created, and no gateway settings were changed.
The N7 configuration also contains an OAuth pattern, but it belongs to its
separate deployment and is not the Admin service for N1–N4.

## Recommended user flow

Add a shield-marked **Admin** navigation entry to Studio for explicitly
configured, supported server nodes. It opens a dedicated Admin workspace in
a separate browser tab using `noopener`. The proposed origin is
`https://admin.elfenbenstornet.se`; publishing it is a later deployment step.

The navigation entry is also the sign-in entry. Clicking it carries only a
fixed node ID and a validated return path. The destination performs GitHub
sign-in when needed, then shows Admin only after authorization. This avoids
needing public Studio to read another origin's privileged session. Keep
browser-only SWI-WASM and unsupported remote nodes out of this node registry.
The existing local Prolog Web launcher/admin behavior remains separate.

A dedicated origin keeps Admin cookies and privileged page content separate
from Studio's execution/example content. The new workspace should identify
its target prominently, such as **Admin · N3**, show the verified account and
Sign out, and retain the current Studio styling. The first release opens the
workspace directly; embedding it inside the public Studio document is not
part of this proposal.

```mermaid
sequenceDiagram
    participant S as Studio
    participant B as Admin browser tab
    participant A as Admin gateway
    participant O as OAuth2 Proxy
    participant G as GitHub
    participant N as Approved native node
    S->>B: Open approved Admin URL with noopener
    B->>A: Request Admin for configured node ID
    A->>O: Check session and owner allowlist
    O->>G: Authorization-code flow when sign-in is needed
    G-->>O: Callback
    O-->>A: Verified identity
    A->>A: Check node permission and request protection
    A->>N: Fixed upstream route with verified principal
    N->>N: Require native admin capability
    N-->>A: Admin response
    A-->>B: Authenticated Admin workspace
```

## Routing and required application work

A central Admin origin needs deliberate node routing. Today's `admin.html`,
its raw metrics links, and Runtime polling use root-relative `/admin/*` URLs.
Serving that page under `/nodes/n3/` without changing the URL handling would
address the wrong service.

| Proposed route | Responsibility |
| --- | --- |
| `/oauth2/*` | Maintained, pinned oauth2-proxy GitHub flow and session endpoints. |
| `/session` | Same-origin, no-store account/node-permission metadata for Admin itself. No provider or node bearer credential returned. |
| `/nodes/<id>/admin` | Protected Admin shell configured for one approved node. |
| `/nodes/<id>/admin/*` | Authenticated and authorized gateway to that node's fixed `/admin/*` upstream. |
| `/assets/admin/*` | Versioned Admin UI assets served on the dedicated origin. |

Implement a small Admin gateway using established authentication/session/CSRF
middleware and a server-owned node registry. No user-supplied upstream URLs.
Refactor Admin's API/asset base handling, all direct metrics fetches/downloads,
and return links to consume its trusted configuration. Public Studio should
receive only an approved Admin destination, never an upstream credential.
Keep public node `/admin*` routes closed and public execution routing unchanged.

## Authentication and authorization requirements

- Reuse the established OAuth proxy pattern with a maintained, tested, pinned
  release. The repository's historical v7.6.0 image is a trace to investigate,
  not the version recommendation for a new deployment.
- Register the dedicated Admin callback and configure secrets outside Git.
  Reuse the software pattern, not N5's old callback, cookies or credentials.
  Use the library's authorization-code flow with validated state and S256 PKCE;
  verify provider support and minimal identity scopes during qualification.
  [GitHub's authorization guidance](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)
  describes these controls. [OAuth2 Proxy configuration](https://oauth2-proxy.github.io/oauth2-proxy/configuration/overview/)
  exposes PKCE and session-cookie options.
- Require an explicit owner account allowlist, then node-specific native
  `admin` authorization. Login must not grant administration to every GitHub
  user. Deliberately map the provider identity to a configured native principal;
  the earlier deployment used an owner login plus email mapping. Document how
  account/email changes are handled. [Provider configuration](https://oauth2-proxy.github.io/oauth2-proxy/configuration/providers/github/)
  supports account restrictions.
- Add persistent startup admin-principal configuration for the selected public
  nodes. Do not switch all public execution into PRIVATE mode just to expose
  Admin. Verify native authorization using the forwarded owner identity and
  a non-loopback public Host value; the OPEN-mode local-admin exception is
  for local operation and must not become the public authentication mechanism.
- Strip caller identity/capability/forwarded headers at the edge. Forward only
  the identity verified by the gateway; retain the node's admin checks. Keep
  native ports private or loopback-bound. Do not forward browser session
  cookies or provider access tokens to the Prolog node.
- Use host-only Secure/HttpOnly session cookies with an explicit SameSite
  policy, bounded sessions and supported logout/invalidation. Keep provider
  credentials in the trusted service/session store. No OAuth or admin bearer
  token in Studio local/session storage. Qualify server-side session storage
  and owner-access removal with the selected proxy version.
- Protect every state-changing Admin request with established CSRF middleware
  and exact Origin validation. Scope CORS to deny cross-origin Admin reads and
  writes; do not import the public wildcard CORS snippet. OAuth callback state
  and cookie SameSite settings do not replace application CSRF protection.
  This is particularly relevant to sibling `*.elfenbenstornet.se` origins.
  [OWASP's CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
  covers these distinctions.
- Redirect top-level pages into login, while API calls return JSON 401/403.
  Validate return paths against the fixed Admin origin/node registry. Fail
  closed if authentication or authorization services are unavailable.
- On logout or authorization loss, clear privileged client models and one-time
  secrets and stop sampling. Ordinary network failures can retain drafts.
  Do not automatically replay mutations after reauthentication.
- Use no-store responses for private data and issuance, appropriate CSP and
  framing policy, and audit verified account, node, action and public token ID.
  Omit secrets, OAuth callback codes, cookies and response bodies from logs.

## Proposed implementation sequence

1. Agree the Admin hostname and owner identity mapping; configure the new
   provider callback and deployment secrets through the existing private process.
2. Build an isolated OAuth/gateway/native fixture with the fixed node registry,
   persistent owner configuration and request protections. Use established
   libraries; do not implement a new OAuth/session protocol.
3. Add Admin API/asset base configuration and the shared authentication-loss
   handling. Preserve the existing local Admin URLs and operator workflow.
4. Add the configured Studio shield/Admin navigation entry, target label and
   safe return-to-Studio link. Keep browser-node behavior unchanged.
5. Qualify login, account restrictions, sessions and Admin operations with the
   real provider, then review the result before changing DNS/gateway exposure.
6. Deploy a single node as a canary, compare runtime settings/policies and
   engine provenance, then extend to the approved node registry.

Acceptance must include anonymous page/API denial, allowed-owner success,
non-admin denial, authorization removal, session expiry/logout, CSRF/origin
checks, header sanitization, node isolation, unavailable-auth behavior,
API JSON failures without mutation replay, secret handling, keyboard/mobile
navigation, and unchanged public Studio execution. No public login or Admin
integration has been implemented in this Tokens branch.
