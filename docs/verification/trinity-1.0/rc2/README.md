# Trinity 1.0 RC2 · 25 December 2026

The [verification record](verified-release.json) identifies the inputs,
archive sizes, SHA-256 digests and Studio restart results. Follow the
[production build instructions](../../../../tools/production/README.md)
at tooling revision `23673cf`. The builder pins Studio `9bf6ead`, native
`7d41c01` and browser `bd0f584`. Later packaging and evidence commits
stay outside the application inputs.

## Checks repeated

- Two independent clean source trees produced byte-identical minified
  Trinity and Babel archives on Apple Silicon with Node 22.23.4 and
  Python 3.9.6. The existing SWI 11.0.4 source companion matched its
  reviewed digest. All 345 Trinity and 98 Babel payloads matched their
  manifests. The standalone Babel actor load check caught a missing
  text_config.pl during assembly. Both final builds include it and pass.
- A disposable Linux arm64 ACTOR container passed installation, file
  verification, startup, restart and clean shutdown. Studio, Discovery Hub
  and admin pages returned HTTP 200. Unauthenticated admin requests returned
  403. Authenticated administration remains outside this smoke check.
  Chrome ran WASM queries before and after restart. Babel loaded separately.
- The extracted runtime and minified UI passed Studio preferences, editor
  preferences and language checks. The [R6 comparison](../r6/recheck/README.md)
  reproduced the comparison, boundary and predicate CSVs byte for byte.
  All 335 cases agreed across three paths in each language, all 42 boundary
  checks passed and all 226 library checks passed.

## Verify the archives

From this directory, set ARCHIVES to the directory containing all three archives.

```sh
work=$(mktemp -d)
cp ../f5/verify.py verified-release.json "$work/"
python3 "$work/verify.py" "$ARCHIVES"
python3 "$work/verify.py" "$ARCHIVES" babel-1.0.tar.gz
```

## Decision

RC2 is assembled for review. Review affected R2–R4 and F1–F5 evidence
before release. The private profile approval retains its original scope.
The scheduled F2 run uses native 991332c and cannot establish RC2 endurance.
No release tag, publication or deployment was performed.
