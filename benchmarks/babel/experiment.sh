#!/bin/bash
# Disposable variants for the v6 benchmark. Run from benchmarks/babel.
set -euo pipefail
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
base=trinity-babel-together:6
for f in actors pc registry together; do
    docker run --rm --entrypoint cat "$base" "/party/$f.pl" > "$d/$f.pl"
done
case "${1:-}" in
    outside) patch -s -d "$d" -p3 < outside-receive.patch ;;
    dispatch|both) python3 dispatch.py "$d" ;;
    records) ;;
    *) echo "Use outside, dispatch, records or both" >&2; exit 1 ;;
esac
case "$1" in
    records|both) python3 records.py "$d" ;;
esac
image=$(docker build -q --build-arg BASE="$base" -f ../../Deployment/Dockerfile.babel-together "$d")
node run.cjs "$image" hold
