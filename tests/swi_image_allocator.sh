#!/bin/sh
# Usage: tests/swi_image_allocator.sh IMAGE built from Deployment/Dockerfile
# glibc reads its arena limit before application startup. Exercise the
# image's own default without passing it through docker run.
set -eu
image=${1:?supply the SWI node image to test}
docker run --rm --network none --entrypoint swipl "$image" -q -f none -g "
    use_module(library(mallocinfo)),
    use_module(library(thread)),
    getenv('MALLOC_ARENA_MAX', '4'),
    concurrent_forall(between(1,32,_),
                      (numlist(1,10000,_),sleep(0.02)), [threads(8)]),
    malloc_info(Info),
    get_dict(heaps,Info,Heaps),
    length(Heaps,N),
    format('glibc arenas after concurrent allocations: ~d~n',[N]),
    between(1,4,N)" -t halt
