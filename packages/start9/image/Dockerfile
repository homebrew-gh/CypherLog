# Context is the CypherLog repo root (see startos/manifest dockerBuild.workdir).
FROM node:22-bookworm-slim AS web
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx vite build

FROM rust:1-bookworm AS server
WORKDIR /src/server
COPY server/Cargo.toml server/Cargo.lock ./
COPY server/src ./src
RUN cargo build --release --locked

FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates tzdata \
 && rm -rf /var/lib/apt/lists/*
COPY --from=server /src/server/target/release/cypherlog /usr/local/bin/cypherlog
COPY packages/start9/image/entrypoint.sh /usr/local/bin/cypherlog-run
RUN chmod 755 /usr/local/bin/cypherlog /usr/local/bin/cypherlog-run
COPY --from=web /src/dist /srv/dist
RUN chmod -R a+rX /srv/dist
ENV CYPHERLOG_DATA=/data/server \
    CYPHERLOG_LISTEN=0.0.0.0:3000 \
    CYPHERLOG_WEB_ROOT=/srv/dist
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/cypherlog-run"]
CMD ["serve"]
