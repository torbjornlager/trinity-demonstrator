set -eu
docker create --network none --name trinity-r6-eval -e WP_AUTH=open -e WP_ACK_PUBLIC=yes -e WP_PROFILE=actor -e WP_SANDBOX=blacklist -e WP_PORT=36646 -e WP_DRAIN_GRACE_SECONDS=1 --entrypoint sh trinity-swi:11.0.4 -c 'cd /opt && tar xzf /app.tar.gz && cd trinity && exec swipl -q -f none -s Deployment/start_node.pl'
docker cp "$1" trinity-r6-eval:/app.tar.gz
docker start trinity-r6-eval
