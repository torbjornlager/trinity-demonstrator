#!/bin/sh
# Build the same verified stable release in CI and in the isolated image stage.
set -eu
export LANG=C.UTF-8 LC_ALL=C.UTF-8
prefix=${1:?installation prefix required}
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
patch_dir="$script_dir/swi-patches"
version=11.0.4
sha256=d25db049f58846c5c3faed19501c0c004d13c568ac5b6e1798357efac6690bb6
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/source"
curl --fail --location --retry 3 "https://www.swi-prolog.org/download/stable/src/swipl-$version.tar.gz" -o "$work/source.tar.gz"
echo "$sha256  $work/source.tar.gz" | sha256sum --check --strict
tar -xzf "$work/source.tar.gz" -C "$work/source" --strip-components=1
# 11.0.4 incorporates the three fixes previously applied to 11.0.3.
test ! -s "$patch_dir/series.sha256"
cmake -S "$work/source" -B "$work/build" -G Ninja \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$prefix" \
  -DINSTALL_DOCUMENTATION=OFF -DSWIPL_PACKAGES_GUI=OFF -DSWIPL_PACKAGES_JAVA=OFF
cmake --build "$work/build" --parallel "${SWI_BUILD_JOBS:-2}"
ctest --test-dir "$work/build" --output-on-failure --timeout 180 \
    -R '^swipl:(GC|thread|thread_wait|db|engines)$'
cmake --install "$work/build"
mkdir -p "$prefix/share/trinity-swi"
cp "$patch_dir/series.sha256" "$prefix/share/trinity-swi/series.sha256"
printf 'SWI-Prolog %s\nsource_sha256 %s\n' "$version" "$sha256" > "$prefix/share/trinity-swi/source.txt"
(cd "$prefix" && find lib -type f -name 'libswipl.so*' -exec sha256sum {} \;) > "$prefix/share/trinity-swi/libraries.sha256"
test -s "$prefix/share/trinity-swi/libraries.sha256"
"$prefix/bin/swipl" -f none -q -g "current_prolog_flag(version_data,swi(11,0,4,_)),use_module(library(pcre)),use_module(library(sgml)),use_module(library(http/http_open)),use_module(library(ssl)),use_module(library(crypto)),halt"
