#!/usr/bin/env bash
# Run Dart Sass from the ONE project toolbox image, behaving like a local
# `sass` binary (args passed through, CSS on stdout). Host paths under the
# repo are translated to /work inside the container.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
args=()
for a in "$@"; do
  case "$a" in
    "$ROOT"/*) args+=("/work/${a#"$ROOT"/}") ;;
    *) args+=("$a") ;;
  esac
done
exec /usr/bin/docker run --rm -v "$ROOT":/work -w /work yampdf-toolbox sass "${args[@]}"