#!/bin/bash
# Run in benchmarks/babel. Keep the v6 application unchanged.
set -euo pipefail
d=../../.trinity/babel-dev/fifo
mkdir -p "$d"
cp ../../../swi-prolog-node/prolog/web_prolog/actors.pl "$d/"
for name in pc registry together; do
    docker run --rm --entrypoint cat trinity-babel-together:6 "/party/$name.pl" > "$d/$name.pl"
done
image=$(docker build -q --build-arg BASE=trinity-babel-together:6 -f ../../Deployment/Dockerfile.babel-together "$d")
docker run --rm -i --entrypoint swipl "$image" -q -s /dev/stdin -g main -t halt < lco.pl > fifo-lco.txt
docker run --rm -i --entrypoint swipl "$image" -q -s /dev/stdin -g main -t halt < mailbox.pl > fifo-mailbox.txt
node run.cjs "$image" soak > fifo-soak.jsonl
node run.cjs "$image" > fifo-ramp.jsonl
