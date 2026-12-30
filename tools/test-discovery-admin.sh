#!/bin/bash
# Local-only integration test or temporary preview. No host ports on Docker,
# no external network, no production identity, volumes or node configuration.
set -euo pipefail
cd "$(dirname "$0")/.."
mode=${1:-test}
case "$mode" in test|preview) ;; *) echo "Use test or preview" >&2; exit 2;; esac
export DISCOVERY_FIXTURE_ORIGIN="http://127.0.0.1:${PORT:-18870}"
native=$(python3 tools/setup_swi.py --validate | python3 -c 'import json,sys; print(json.load(sys.stdin)["native_root"]+"/prolog")')
fixtures=tests/fixtures/discovery_admin
lab=$(mktemp -d "$PWD/.trinity/n0-admin.XXXXXXXX")
net="n0-admin-${lab##*.}"
docker network create --internal "$net" >/dev/null
cleanup() {
  set +e
  if [[ -n "${relay:-}" ]]; then kill "$relay" 2>/dev/null; wait "$relay" 2>/dev/null; fi
  for id in "${gw:-}" "${n3:-}" "${n0:-}"; do
    if [[ -n "$id" ]]; then docker rm -f "$id" >/dev/null; fi
  done
  if [[ "$mode" == test && -n "${volume:-}" ]]; then docker volume rm "$volume" >/dev/null; fi
  docker network rm "$net" >/dev/null
  python3 -c 'import shutil,sys;shutil.rmtree(sys.argv[1])' "$lab"
}
trap cleanup EXIT
if [[ "$mode" == preview ]]; then
  # Only the preview catalog survives a restart. Tests always use fresh state.
  volume=trinity-n0-local-preview-sites
  docker volume create --label trinity.fixture=local-preview "$volume" >/dev/null
  [[ $(docker volume inspect -f '{{index .Labels "trinity.fixture"}}' "$volume") == local-preview ]]
  [[ -z $(docker ps --filter "volume=$volume" -q) ]] || { echo "Preview already running" >&2; exit 1; }
else
  volume=$(docker volume create --label trinity.lab="$net")
fi
mkdir "$lab/fixture"
cp examples/services/{discovery_directory.pl,discovery_hub.pl,discovery_admin.pl,development-sites.json} \
   Deployment/{admin_owners.pl,browser_activity.pl} "$fixtures"/{n0,n3}.pl "$lab/fixture/"
start_node() {
  local name=$1 id
  local mount=(--tmpfs /var/tmp)
  if [[ "$name" == n0 ]]; then mount=(--mount "type=volume,source=$volume,target=/var/tmp"); fi
  id=$(docker create --pull=never --network "$net" --network-alias "$name" --tmpfs /tmp \
     "${mount[@]}" -e WP_ACTIVITY_DIR=/var/tmp -e HOME=/tmp -e WP_ADMIN_OWNERS=editor@example.test \
     "${ADMIN_NATIVE_IMAGE:-trinity-local:n14-utc}" swipl -q -f none -p library=/runtime "/fixture/$name.pl")
  printf -v "$name" '%s' "$id"
  docker cp "$native" "$id:/runtime"
  docker cp "$lab/fixture" "$id:/fixture"
  docker start "$id" >/dev/null
  if [[ "$name" == n0 ]]; then
    for n in {1..50}; do
      if docker logs "$id" 2>&1 | grep -q '^listed('; then return; fi
      sleep .2
    done
    docker logs "$id" >&2; exit 1
  fi
}
gateway() {
  local file=$1
  shift
  gw=$(docker create --pull=never --network "$net" --tmpfs /tmp -e PYTHONDONTWRITEBYTECODE=1 \
    -e ADMIN_SESSION_DB=/tmp/test.sqlite3 -e ADMIN_GATEWAY_TESTING=1 \
    -e "FIXTURE_ORIGIN=${FIXTURE_ORIGIN:-http://n7.example.test}" \
    "${ADMIN_GATEWAY_IMAGE:-trinity-local:admin-gateway-utc}" python "/app/$file.py" "$@")
  docker cp Deployment/admin_gateway/. "$gw:/app/Deployment/admin_gateway/"
  for f in web/admin-discovery.html web/admin.html web/discovery-hub.html web/vendor/studio/js/admin-{discovery,access}.js web/vendor/studio/css/admin-discovery.css; do
    docker cp "$f" "$gw:/app/$f"
  done
  docker cp "$fixtures/fixture_settings.py" "$gw:/app/"
  docker cp "$fixtures/$file.py" "$gw:/app/"
  if [[ "$file" == checks ]]; then
    docker start -a "$gw"
    docker rm "$gw" >/dev/null; gw=''
  else
    docker start "$gw" >/dev/null
  fi
}
start_node n0
if [[ "$mode" == test ]]; then
  gateway checks initial
  docker stop -t 1 "$n0" >/dev/null
  docker rm "$n0" >/dev/null; n0=''
  start_node n0
  gateway checks restart
fi
start_node n3
FIXTURE_ORIGIN="$DISCOVERY_FIXTURE_ORIGIN" gateway serve
echo "$gw" > "$lab/gateway"
python3 "$fixtures/loopback.py" "$lab" "${PORT:-18870}" &
relay=$!
for n in {1..50}; do
  if curl --noproxy '*' -sf --max-time 2 "$DISCOVERY_FIXTURE_ORIGIN/healthz" >/dev/null; then break; fi
  sleep .25
done
kill -0 "$relay"
curl --noproxy '*' -fsS --max-time 3 "$DISCOVERY_FIXTURE_ORIGIN/healthz"
if [[ "$mode" == test ]]; then
  # Check the first browser load before the embedded globe test starts Studio.
  node tests/wasm/browser_load_activity.cjs
  node tests/wasm/discovery_admin.cjs
else
  echo " Local preview at $DISCOVERY_FIXTURE_ORIGIN/nodes/n0/admin"
  echo "To stop early, touch $lab/stop"
  while [[ ! -e "$lab/stop" && "$SECONDS" -lt 7200 ]]; do sleep 2; done
fi
