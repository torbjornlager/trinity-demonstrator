# Discovery Hub administration

Open **Discovery Hub** in Studio and choose **Admin** on the globe. This opens N0 management in a new tab. The Admin button in Studio’s main toolbar still opens the hosting node.

N0 has two tabs at `/nodes/n0/admin` on the existing Admin gateway. The Register tab lists curated nodes and opt-in registrations. A probe requests a fresh observation. Only the registry actor can remove an opted-in entry. Removing a registration leaves the node eligible to opt in again. The deployment seed still owns curated entries, URLs and internal probe targets.

The Development sites tab manages Prolog and other logic programming sites. Each site has a stable ID. A successful edit publishes a new catalog revision. Concurrent edits using an older revision receive HTTP 409. A failed request never triggers an automatic retry. Check the current list before retrying an uncertain write.

## Try it locally

Run from the demonstrator checkout with the pinned SWI library set up and Docker Desktop running. The scripts use local images only. The defaults are `trinity-local:n14-utc` and `trinity-local:admin-gateway-utc`. Override them with `ADMIN_NATIVE_IMAGE` and `ADMIN_GATEWAY_IMAGE` for compatible SWI and Django images. The tests also need Playwright and Chrome.

```sh
bash tools/test-discovery-admin.sh
bash tools/test-discovery-admin.sh preview
```

Open [local Admin](http://127.0.0.1:18870/nodes/n0/admin) or [the local globe](http://127.0.0.1:18870/discovery-hub). Set `PORT` to change the loopback port. The preview shuts down after two hours or when stopped in the terminal. The test uses disposable storage. The preview retains site changes in its own Docker volume, `trinity-n0-local-preview-sites`. Its sample register resets each time.

The fixture uses isolated N0 and N3 nodes, a simulated opt-in peer and a synthetic editor. It has no HostUp credentials or production data. Docker exposes no host ports. A loopback-only process relays requests to the test gateway inside the isolated network. Keep the fixture local. Its simulated authentication is intended only for the test environment.

## Configuration for a future rollout

* Enable the catalog only on the public-scope hub. Set `WP_DISCOVERY_SITES_FILE` to an absolute, writable path on persistent storage, for example `/var/lib/web-prolog/development-sites.json`. Set `WP_ADMIN_OWNERS` to the explicitly authorized native principal. One running N0 process owns the file.
* The first start seeds a missing file from `examples/services/development-sites.json`. Subsequent starts load the saved document. Invalid data fails startup. Back up the state file before replacing a container. Restore it with the writer stopped. The local-web launcher and token-based local controls are independent.
* Add `n0` only for intended owners in the N7 gateway configuration. Preserve the existing first node and other grants. The upstream is `http://n0:3060`. The return link and advertised origin use the N0 Discovery Hub. The gateway still checks native identity and owner authorization and reuses the Studio Admin session, sign-out and CSRF controls. N0 exposes only the register and site operations in the workspace.
* Expose the public GET route `/discovery/sites` through the public edge. Keep native management routes private. The Hub revalidates the catalog every ten seconds while visible and on return to the tab. Offline or older hubs retain the bundled sites. Once a complete live revision arrives the client retains it through failed polls. The public Admin link appears only after a catalog is available on the configured Trinity hub.
* Before rolling out, rehearse the real GitHub login, production file permissions, backups and restoration on the intended hosts. Roll back by removing the N0 grant, restoring the previous images and restoring the matching catalog backup. Preserve N1–N4 access and N7 identity state.
