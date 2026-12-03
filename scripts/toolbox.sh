#!/usr/bin/env bash
# YamPdf toolbox helper — the ONE project Docker image (PROJECT-POLICY §3).
# Usage: toolbox.sh build | run <cmd...> | shell
# NOTE: always the WSL-native /usr/bin/docker — the Windows Docker Desktop
# CLI on PATH talks to a different daemon that cannot see this image.
set -euo pipefail

DOCKER=/usr/bin/docker
IMAGE=yampdf-toolbox
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

case "${1:-help}" in
  build)
    "$DOCKER" build -t "$IMAGE" "$ROOT/docker/toolbox"
    ;;
  run)
    shift
    "$DOCKER" run --rm \
      --user "$(id -u):$(id -g)" \
      -v "$ROOT":/work -w /work \
      --shm-size=512m \
      "$IMAGE" "$@"
    ;;
  shell)
    "$DOCKER" run --rm -it \
      --user "$(id -u):$(id -g)" \
      -v "$ROOT":/work -w /work \
      --shm-size=512m \
      "$IMAGE" bash
    ;;
  *)
    echo "usage: $0 build | run <cmd...> | shell" >&2
    exit 1
    ;;
esac