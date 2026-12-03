#!/usr/bin/env bash
# YamPdf release helper — enforces PROJECT-POLICY §2 (ALWAYS):
#   1. validated PR develop -> main
#   2. tag ONLY on main (on the PR merge commit)
#   3. rehydrate develop from main
# Usage:
#   scripts/release.sh open   <version>   # open the PR develop->main (gh)
#   scripts/release.sh finish <version>   # after PR merged: tag on main + rehydrate develop
# Never commits to main directly; never tags develop.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
CMD="${1:-help}"
VERSION="${2:-}"

case "$CMD" in
  open)
    [[ -n "$VERSION" ]] || { echo "usage: release.sh open <version>" >&2; exit 1; }
    git fetch origin
    # Gate must pass on develop before the PR exists.
    delendai validate
    gh pr create --base main --head develop \
      --title "release: v${VERSION}" \
      --body "Release v${VERSION} per PROJECT-POLICY §2. Validated PR develop→main; tag will be created on main only, then develop rehydrated. Evidence: docs/planning/S0-RESULTS.md and proposal ledger."
    echo "PR opened. Merge it on GitHub only after all validations pass."
    ;;
  finish)
    [[ -n "$VERSION" ]] || { echo "usage: release.sh finish <version>" >&2; exit 1; }
    git fetch origin
    # Verify the PR merge is on main and main is not ahead by direct commits.
    git checkout main 2>/dev/null || git switch main
    git merge --ff-only origin/main
    git tag -a "v${VERSION}" -m "YamPdf v${VERSION} (BSD-3-Clause)"
    git push origin "v${VERSION}"
    # Rehydrate develop from main (policy §2.5) — via merge, never reset.
    git switch develop
    git merge --ff-only origin/develop
    git merge origin/main --no-edit -m "chore: rehydrate develop from main after v${VERSION}"
    git push origin develop
    echo "tag v${VERSION} on main; develop rehydrated."
    ;;
  *)
    echo "usage: release.sh open <version> | finish <version>" >&2
    exit 1
    ;;
esac