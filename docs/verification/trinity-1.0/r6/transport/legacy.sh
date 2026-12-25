#!/bin/sh
set -eu
cd "$(dirname "$0")"
test "$(shasum -a 256 "$1" | cut -d' ' -f1)" = 8f7027e7d5c067ce4f9a3100e85621fad10a882de7c7c9a8030241986f061a42
sh ../launch.sh "$1"
trap 'docker rm -f trinity-r6-eval >/dev/null' EXIT
docker cp codec.pl trinity-r6-eval:/tmp/
docker cp legacy.pl trinity-r6-eval:/tmp/
sleep 2
docker exec trinity-r6-eval swipl -p library=/opt/trinity/native/prolog -q -f none -s /tmp/legacy.pl
