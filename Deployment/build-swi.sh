#!/bin/sh
# Build the same verified stable release in CI and in the isolated image stage.
set -eu
export LANG=C.UTF-8 LC_ALL=C.UTF-8
prefix=${1:?installation prefix required}
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
patch_dir="$script_dir/swi-patches"
version=11.0.3
sha256=de04ad52e80d89a3eae1ad205ec0af7561d9058bad1148bc0e17929add1a2707
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/source"
curl --fail --location --retry 3 "https://www.swi-prolog.org/download/stable/src/swipl-$version.tar.gz" -o "$work/source.tar.gz"
echo "$sha256  $work/source.tar.gz" | sha256sum --check --strict
tar -xzf "$work/source.tar.gz" -C "$work/source" --strip-components=1
# Keep the stable release plus reviewed upstream fixes identical in CI and
# production. Vendored bytes are verified before any patch is applied.
(cd "$patch_dir" && sha256sum --check --strict series.sha256)
while read -r digest name; do
    test -n "$digest" && test -n "$name"
    patch --batch --forward --fuzz=0 -d "$work/source" -p1 < "$patch_dir/$name"
done < "$patch_dir/series.sha256"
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
"$prefix/bin/swipl" -f none -q -g "current_prolog_flag(version_data,swi(11,0,3,_)),use_module(library(pcre)),use_module(library(sgml)),use_module(library(http/http_open)),use_module(library(ssl)),use_module(library(crypto)),halt"
