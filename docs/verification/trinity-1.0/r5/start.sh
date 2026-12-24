#!/bin/sh
set -eu
docker create --name trinity-r5 -p 127.0.0.1:36501:36501 \
  -e WP_PORT=36501 -e WP_PUBLIC_URL=http://localhost:36501 \
  -e WP_LOCAL_WEB_HUB=http://localhost:36501 -e WP_DRAIN_GRACE_SECONDS=1 \
  --entrypoint sh trinity-swi:11.0.4 -c '
    set -e
    cd /opt
    if [ ! -d trinity ]; then
      sha256sum /candidate.tar.gz
      tar xzf /candidate.tar.gz
    fi
    cd trinity
    exec swipl -q -f none -s Deployment/start_node.pl'
docker cp "$1" trinity-r5:/candidate.tar.gz
docker start trinity-r5
