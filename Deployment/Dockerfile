# syntax=docker/dockerfile:1@sha256:4edf897a3ffa55b89f906fc8cc78afdb3f1834cc9c7083565e611a8a7d5fe99e
# Build from the repository root. For a private native dependency, pass
# --secret id=github_token,src=/path/to/read-token (never a build argument).
FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e AS base
FROM base AS swi-build
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential patch pkg-config libutf8proc-dev cmake ninja-build curl ca-certificates libgmp-dev libpcre2-dev \
    libssl-dev zlib1g-dev libedit-dev libarchive-dev libyaml-dev uuid-dev
COPY Deployment/build-swi.sh /tmp/build-swi.sh
COPY Deployment/swi-patches /tmp/swi-patches
RUN sh /tmp/build-swi.sh /opt/swipl

FROM base AS swi-runtime
COPY --from=swi-build /opt/swipl /opt/swipl
ENV PATH="/opt/swipl/bin:${PATH}" LANG=C.UTF-8
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    libgmp10 libutf8proc2 libpcre2-8-0 libssl3 zlib1g libedit2 libarchive13 libyaml-0-2 libuuid1 \
    && rm -rf /var/lib/apt/lists/* \
    && ln -s /opt/swipl/bin/swipl /usr/local/bin/swipl \
    && /usr/local/bin/swipl --version

FROM swi-runtime
RUN apt-get update && apt-get install -y --no-install-recommends python3 git \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd -r webprolog \
    && useradd -r -g webprolog -d /app -s /usr/sbin/nologin webprolog
WORKDIR /app
COPY . /app/
RUN --mount=type=secret,id=github_token \
    python3 tools/fetch_swi.py --destination /opt/swi-prolog-node --token-file /run/secrets/github_token \
    && git config --system --add safe.directory /opt/swi-prolog-node \
    && python3 tools/fetch_browser.py --destination /opt/swi-wasm-node --token-file /run/secrets/github_token \
    && python3 tools/setup_swi.py --native-root /opt/swi-prolog-node --browser-root /opt/swi-wasm-node \
    && WP_CHECK=1 swipl -f none -q -s Deployment/start_node.pl \
    && mkdir -p /var/log/webprolog \
    && chown -R webprolog:webprolog /app/.trinity /var/log/webprolog
USER webprolog
# Bound glibc arena retention across short-lived actor and session threads.
ENV HOME=/tmp MALLOC_ARENA_MAX=4

CMD ["swipl", "-q", "-s", "/app/load.pl"]
