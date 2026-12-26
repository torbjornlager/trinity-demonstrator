# Trinity 1.0 distribution review · 26 December 2026

**[Published as v1.0.0](https://github.com/torbjornlager/trinity-demonstrator/releases/tag/v1.0.0) · F5 passed.** [Release notes and installation](RELEASE.md) ·
[Release record](verified-release.json) · [SHA-256 digests](SHA256SUMS)

## Published files

| Asset | Bytes | Contents |
| --- | ---: | --- |
| trinity-1.0.tar.gz | 7,693,366 | Application, manifest, manual and notices |
| trinity-wasm-11.0.4-source.tar.gz | 24,391,126 | Matching browser sources, engine inputs and build instructions |
| SHA256SUMS | 185 | Digests of both archives |

Keep the two archives together at the same download location. Do not
substitute the RC5 checksums or the builder's separate demo checksum file.
The delivery excludes Babel, Observer and experimental relink outputs.

## What changed after RC5

Two independent clean builds from Studio 9513e4d, native 7d41c01 and
browser 40fde19 produced identical application archives. Of 345 files,
344 matched RC5 byte for byte. Only START.md lost the RC5 designation.
The manifest reflects its new hash. All 84 native files still match
the [eight-hour run](../f2/README.md). The [RC5 workflow checks](../rc5/README.md)
apply to the unchanged application. No full benchmark, language matrix
or endurance rerun was needed for this documentation change.

All files passed manifest verification on the host and in a new isolated
arm64 installation. Chrome opened Studio, Discovery Hub and Admin.
Protected admin requests returned 403 without credentials. Chrome and
WebKit opened the manual via Help. The browser returned 42 before restart
and 54 afterwards with SWI-Prolog 11.0.4. Both shutdowns drained cleanly.
ISOBASE, ISOTOPE and ACTOR each denied anonymous execution.

## Source and notices

The RC5 companion carried an earlier browser export. The final companion
uses 40fde19. All 83 exported files match that checkout, excluding the
generated engine as documented. The two repacks matched byte for byte.
All 95 internal checksums passed. The three original source archives,
preload archive, notices, build script and engine recipe match the earlier
reviewed inputs. The [build procedure](../f5/COMPANION.md) was repeated
from the final archive. The reference build matched the shipped engine
byte for byte. The fresh build ran without the preload. Relinking with
an edited ISUB changed the empty-string result from 1 to 0.875. All
three builds returned 42. See the [relink results](relink-results.json).

The application and node licence files and attribution files match the
pinned sources. All supplemental notice hashes passed. The bundle check
verified globe.gl, its 37 source packages, combined credits and ELK.
The [notice index](../f5/notices/README.md) includes the EPL source link,
the CLP(Q,R) exception and the ISUB licence location. Retain the source
companion and all notices. The [inventory](../f5/NOTICE-REVIEW.md)
records the historical attribution limitations for Caret, sprintf.js,
Snowball and Mersenne Twister. This engineering review preserves those
qualifications. The project owner [approved distribution and publication](approval.json)
on 26 December 2026.

## Draft verification · 26 December 2026

The [draft record](staging.json) identifies the packaging commit f13b109,
proposed tag v1.0.0, GitHub asset URLs and downloaded digests. The saved
release notes matched the prepared text with links pinned to that commit.
All three downloads matched the local files and the independent record.
All 345 application entries and 95 source checksums passed.

A new isolated arm64 installation from the GitHub download passed the
Studio query, Discovery Hub, Admin and protected-route checks. Chrome
and WebKit opened Help. SWI-WASM 11.0.4 returned 42 before restart
and 54 afterwards. Both shutdowns drained and the final exit code was 0.

## Public verification · 26 December 2026

The [publication record](publication.json) gives the public URLs, digests,
tag target and installation results. Approval was recorded in 0e00587
before publication. The release tag points to the reviewed packaging
commit f13b109. All three downloads returned HTTP 200 without credentials
and matched the approved files byte for byte. All 345 application files
and 95 source checksums verified.

A fresh isolated installation from the public archive passed Studio,
Discovery Hub, Admin and protected-route checks. Both Chrome and WebKit
opened the manual from Help. Browser queries returned 42 before restart
and 54 afterwards. Both shutdowns drained and the container exited cleanly.

## Repeat the download checks

Use the [packaging instructions](../../../../tools/production/README.md)
to reproduce the delivery. From this directory run the following against
a fresh directory containing only the three downloaded assets.

~~~sh
python3 verify.py "$DOWNLOADS"
(cd "$DOWNLOADS" && shasum -a 256 -c SHA256SUMS)
~~~
