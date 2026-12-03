#!/usr/bin/env bash
# YamPdf toolbox helper — the ONE project Docker image (PROJECT-POLICY §3).
# Usage: toolbox.sh build | run <cmd...> | shell
set -euo pipefail

IMAGE=yampdf-toolbox
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

case "${1:-help}" in
  build)
    docker build -t "$IMAGE" "$ROOT/docker/toolbox"
    ;;
  run)
    shift
    docker run --rm \
      -v "$ROOT":/work -w /work \
      --shm-size=512m \
      "$IMAGE" "$@"
    ;;
  shell)
    docker run --rm -it \
      -v "$ROOT":/work -w /work \
      --shm-size=512m \
      "$IMAGE" bash
    ;;
  *)
    echo "usage: $0 build | run <cmd...> | shell" >&2
    exit 1
    ;;
esac