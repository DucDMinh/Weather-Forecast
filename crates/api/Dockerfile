# Build from the repo root:  docker build -f crates/api/Dockerfile .
# The whole workspace (crates/*) is copied because Cargo needs every member to resolve.

FROM rust:1-bookworm AS build
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY crates ./crates
RUN cargo build --release --locked -p weather-api

# GeoNames cities15000 is not committed (decisions #3): fetched at image build time.
FROM debian:bookworm-slim AS geonames
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl unzip \
    && rm -rf /var/lib/apt/lists/*
COPY crates/api/scripts/fetch-geonames.sh /tmp/fetch-geonames.sh
# `sed` strips CR in case the script was checked out with CRLF (core.autocrlf on Windows).
RUN sed -i 's/\r$//' /tmp/fetch-geonames.sh && sh /tmp/fetch-geonames.sh /data

FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --home-dir /app app
WORKDIR /app
COPY --from=build /src/target/release/weather-api /usr/local/bin/weather-api
COPY --from=geonames /data/cities15000.txt /app/data/cities15000.txt

ENV BIND_ADDR=0.0.0.0 \
    PORT=8080 \
    WEATHER_PROVIDER=fixture \
    GEONAMES_PATH=/app/data/cities15000.txt

USER app
EXPOSE 8080
CMD ["weather-api"]
