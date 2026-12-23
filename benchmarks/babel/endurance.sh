#!/bin/bash
# Run from benchmarks/babel with the original FIFO image cached locally.
set -euo pipefail
base=$(node -p "JSON.parse(require('fs').readFileSync('fifo-soak.jsonl','utf8').split('\\n')[0]).image")
docker tag "$base" babel-fifo-15m-base
image=$(printf 'FROM babel-fifo-15m-base\nCOPY stack_sampler.pl /party/\n' | docker build -q -f - .)
node run.cjs "$image" endurance > fifo-15m.jsonl 2>fifo-15m-stacks.log
node endurance-report.cjs
