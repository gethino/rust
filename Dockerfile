# syntax=docker/dockerfile:1

FROM node:24-slim AS assets
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY tsconfig.json vite.config.ts ./
COPY resources ./resources
RUN npm run build

FROM rust:1-slim-bookworm AS builder
RUN apt-get update && apt-get install -y --no-install-recommends pkg-config libssl-dev ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY Cargo.toml Cargo.lock build.rs ./
COPY src ./src
COPY database ./database
COPY resources ./resources
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/app/target \
    CARGO_BUILD_BUILD_DIR=/app/target cargo build --release \
    && cp target/release/laravel-rust-skeleton /laravel

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl tini libssl3 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --create-home --uid 10001 app
WORKDIR /app
COPY --from=builder /laravel /app/laravel
COPY --from=assets /app/public/build ./public/build
COPY public/favicon.ico public/favicon.svg public/site.webmanifest ./public/
COPY public/icons ./public/icons
COPY public/landing ./public/landing
COPY resources/views ./resources/views
COPY docker/entrypoint.sh /app/entrypoint.sh
RUN mkdir -p storage && chown -R app:app /app && chmod +x /app/entrypoint.sh
USER app

ENV APP_ENV=production APP_DEBUG=false SERVER_HOST=0.0.0.0 SERVER_PORT=8000
EXPOSE 8000
VOLUME /app/storage
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD curl -fsS http://127.0.0.1:8000/up || exit 1
ENTRYPOINT ["/usr/bin/tini", "--", "/app/entrypoint.sh"]
