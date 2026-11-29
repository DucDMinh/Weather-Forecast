# Build from the repo root:  docker build -f crates/api/Dockerfile .
# The whole workspace (crates/*) is copied because Cargo needs every member to resolve.

FROM rust:1-bookworm AS build
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY crates ./crates
RUN cargo build --release --locked -p weather-api

FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --home-dir /app app
WORKDIR /app
COPY --from=build /src/target/release/weather-api /usr/local/bin/weather-api

ENV BIND_ADDR=0.0.0.0 \
    PORT=8080 \
    WEATHER_PROVIDER=fixture \
    GEONAMES_PATH=/app/data/cities15000.txt

USER app
EXPOSE 8080
CMD ["weather-api"]
