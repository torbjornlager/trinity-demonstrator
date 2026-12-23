#!/bin/bash
# From benchmarks/babel, build the local actor runtime with the exact v6 Babel files.
set -euo pipefail
d=../../.trinity/babel-dev/expanded
mkdir -p "$d"
cp ../../../swi-prolog-node/prolog/web_prolog/actors.pl "$d/"
for name in pc registry together; do
    docker run --rm --entrypoint cat trinity-babel-together:6 "/party/$name.pl" > "$d/$name.pl"
done
image=$(docker build -q --build-arg BASE=trinity-babel-together:6 -f ../../Deployment/Dockerfile.babel-together "$d")
docker run --rm -i --entrypoint swipl "$image" -q -s /dev/stdin -g main -t halt < lco.pl > expanded-lco.txt
node run.cjs "$image" hold > expanded-hold.jsonl
node run.cjs "$image" > expanded-run1.jsonl
node run.cjs "$image" > expanded-run2.jsonl
node run.cjs "$image" hold > expanded-repeat.jsonl
node compare-receive.cjs > receive-comparison.html
