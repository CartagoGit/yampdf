# Changelog

All notable changes to YamPdf. Format: Keep a Changelog; versioning: SemVer.
Releases follow PROJECT-POLICY §2: validated PR `develop`→`main`, tag on `main`
only, then `develop` rehydrated.

## [0.1.0] - 2026-12-03

First minor: project foundation + S0 spike evidence (pre-alpha; NOT a usable
library yet — no packages published).

### Added
- Root README with canonical branding (`assets/branding/`) and honest pre-alpha status.
- Binding project policy: English-only repo (translations excepted), `develop`
  integration branch, release mechanism (PR→main→tag→rehydrate), ONE cumulative
  Docker toolbox image, multi-language/multi-theme UX with brand palette.
- delendai adoption (f00001): canonical proposals layout, skills, agent bootstrap
  as single source of truth with thin pointers.
- Planning docs translated to English; Spanish originals kept as `docs/planning/es/`.
- Local validation gate (`bun run validate`) + CI workflow (`.github/workflows/validate.yml`).
- S0 spike (`spike/`): pinned chrome-headless-shell 158.0.8127.107 (SHA-256 verified),
  real 100×50 mm Grid/SCSS label + multi-page A4 invoice, independent dimensional
  verification (≤0.2 mm tolerance), qpdf mixed-size merge without browser,
  batch benchmarks 1/100/1000 with RSS and cleanup assertions, private-worker
  consumption smokes from Node, Bun, Python and PHP (toolbox).
- Docker toolbox image: PHP 8.2+FFI, qpdf 11.3, Dart Sass 1.83.4, Node 22, Python 3.11.
- ADR-S0-001 (engine/transport decisions) and `docs/planning/S0-RESULTS.md` evidence log.
- Release helper `scripts/release.sh` enforcing the branch/tag/rehydrate policy.

### Decided
- License: **BSD 3-Clause** (owner-provided `LICENSE`).

### Fixed
- Never launch host desktop Chrome under WSL (keyring dialogs); headless-shell only.
- Docker scripts pin `/usr/bin/docker` (native WSL daemon) and run containers
  as the invoking user (no root-owned artifacts).
- Untracked `.cache/` runtime artifacts committed before `.gitignore` existed.