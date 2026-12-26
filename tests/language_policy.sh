#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
native=${1:-../swi-prolog-node}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
env -i HOME="$tmp" PATH="$PATH" swipl -q -f none -s "$native/load.pl" \
    -l Deployment/start_node.pl -l tests/language_policy.pl \
    -g 'once(check_language_policy),halt' -t 'halt(1)'
