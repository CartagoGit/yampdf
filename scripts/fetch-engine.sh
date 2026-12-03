#!/usr/bin/env bash
# Fetch the pinned Chrome-for-Testing headless-shell engine into .cache/yampdf/engine.
# Policy: verified provenance + SHA-256 before use (docs/planning/05-runtime-security.md).
# NEVER use the host's desktop Chrome under WSL: it pops keyring/password dialogs.
# Headless shell has no UI. Bump the pin deliberately and record in S0-RESULTS.md.
set -euo pipefail

VERSION="${YAMPDF_CFT_VERSION:-158.0.8127.107}"
SHA256="${YAMPDF_CFT_SHA256:-a471489f6d63a8bf235009d2a74f4465e9adff3c79eb8620602775a284b999af}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$ROOT/.cache/yampdf/engine"
URL="https://storage.googleapis.com/chrome-for-testing-public/${VERSION}/linux64/chrome-headless-shell-linux64.zip"

mkdir -p "$DEST"
if [[ -x "$DEST/chrome-headless-shell-linux64/chrome-headless-shell" ]]; then
  echo "engine already present: $("$DEST/chrome-headless-shell-linux64/chrome-headless-shell" --version)"
  exit 0
fi

echo "downloading $URL"
curl -fsSL -o "$DEST/chs.zip" "$URL"
echo "${SHA256}  $DEST/chs.zip" | sha256sum -c -
unzip -q -o "$DEST/chs.zip" -d "$DEST"
rm "$DEST/chs.zip"
"$DEST/chrome-headless-shell-linux64/chrome-headless-shell" --version