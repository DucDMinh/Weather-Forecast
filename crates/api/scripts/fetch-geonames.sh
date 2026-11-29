#!/bin/sh
# Downloads GeoNames cities15000 (CC-BY 4.0, https://www.geonames.org/) and extracts
# cities15000.txt into DATA_DIR (default: crates/api/data, git-ignored — decisions #3).
# Usage: sh crates/api/scripts/fetch-geonames.sh [DATA_DIR]
# Requires: curl, unzip.
set -eu

GEONAMES_URL="https://download.geonames.org/export/dump/cities15000.zip"
DATA_DIR="${1:-$(dirname "$0")/../data}"

mkdir -p "$DATA_DIR"
ZIP_FILE="$(mktemp)"
trap 'rm -f "$ZIP_FILE"' EXIT

curl -fsSL --retry 3 "$GEONAMES_URL" -o "$ZIP_FILE"
unzip -o -q "$ZIP_FILE" cities15000.txt -d "$DATA_DIR"
echo "GeoNames data ready: $DATA_DIR/cities15000.txt"
