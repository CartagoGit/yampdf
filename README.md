# YamPdf

![YamPdf · Language-Agnostic PDF Generation](assets/branding/banner.png)

**Real PDFs from your language, with real CSS.** A dependency you import and use: generate, repeat, merge and compose PDFs with modern HTML and CSS — no server, no global CLI, no daemon, and no invented template language.

> **Status: working pre-alpha, Rust core (roadmap S0–S11 landed, v0.5.0).** The production core is Rust (`rust-core/`: neutral contract v0, CDP render over the pinned headless-shell, lopdf merge/split/inspect/compose, planner with session reuse, atomic save, native framed-protocol worker + C ABI). The TS/Python/PHP bindings and the preview inspector consume the native core exclusively; the provisional TypeScript core was RETIRED (r-6d636c78) — core/ keeps only the neutral contract schema, and parity gates judge the Rust core against recorded baselines + the independent qpdf oracle. It rendered real PDFs through S0–S9: contract v0, planner with engine reuse, real Dart Sass styles, qpdf/pypdf PDF operations (merge/split/inspect/compose), repeat, atomic save, a framed worker transport and functional TS/Python/PHP bindings, a verified pinned-engine manager, a Linux x64 slim SDK TAR with install smoke, and a localhost preview inspector (`bun tools/scripts/preview/preview.script.ts` — real PDF, qpdf measurements, explicit save, en/es, brand/light/dark token themes, custom animated dropdowns, syntax highlighting + Prettier format, examples gallery, zoom/fullscreen PDF reader with export to a real viewer, owner footer). 27 Rust tests + 15 TS-binding + 10 Python + PHP + 57 preview tests green; every slice independently peer-reviewed with reproduced evidence. **Not yet published to any registry** — ONE Rust core + C ABI with thin per-language adapters is now IMPLEMENTED (S10 vertical slice + S11 full port, every slice independently peer-reviewed with reproduced parity evidence: Δ≤0.01mm vs qpdf, repeat-25 ~7x faster than the TS path). S12 (tiered CI + publication readiness) is next. Contract v0 may change before v1; Linux x64 measured, macOS/Windows unverified. Read [the plan](docs/planning/PLAN.md), the [roadmap](docs/planning/ROADMAP.md), [quality evidence](docs/quality.md) and [S8 results](docs/planning/S8-RESULTS.md).

---

## What it is

One single core (provisional TypeScript today; Rust + C ABI proposed for production) and idiomatic adapters per language. Your host code resolves variables, conditions and loops with its own template engine — YamPdf receives already-resolved HTML and CSS and returns PDF bytes.

| Operation | What it does |
|---|---|
| `render` | HTML + CSS → PDF. Custom sizes, standard formats, mixed pages |
| `renderBatch` / `repeat` | Efficient batches reusing the engine within the job |
| `merge` / `split` | Concatenate and split PDFs without launching a browser |
| `compose` | Imposition (N-up) with no scaling, verified dimensional tolerances |
| `inspect` | Real document dimensions and metadata |
| `save` | Disk writing with explicit paths |

- **Real modern CSS**: rendering uses an existing engine (Chromium/CDP under validation), not an invented subset. Sass/SCSS through real preprocessors.
- **Selectable text and vectors** when the engine preserves them.
- **No resident processes**: at most one engine per render job, with guaranteed cleanup even when the job fails.
- **Managed, verifiable runtime**: downloads with integrity checks, pinned/offline mode, nothing installed behind your back.

## Target languages

**TS/JS (Bun today; Node with packaging) · PHP · Python** — workspace-local packages import and use today (`bindings/`); registry publication is permission-gated and not done yet. The full matrix (platforms, versions, limits) lives in [`support-matrix.json`](docs/planning/support-matrix.json) and only what passes real install → import → render → PDF → cleanup tests gets marked as supported.

## What it is NOT

No own CSS engine. No template language. No Angular/React/Vue interpretation. No mandatory HTTP server. No WYSIWYG, OCR or certified signatures in v1. The full exclusion list is in [01-product](docs/planning/01-product.md).

---

## Documentation

Recommended reading order:

| Doc | Contents |
|---|---|
| [PLAN.md](docs/planning/PLAN.md) | Specification: goal, guiding principle, how to use the plan |
| [01-product](docs/planning/01-product.md) | Scope, target user and v1 exclusions |
| [02-architecture](docs/planning/02-architecture.md) | Core, rendering and lifecycle |
| [03-api-contract](docs/planning/03-api-contract.md) | Public contract and semantics |
| [04-integrations](docs/planning/04-integrations.md) | Languages, distribution and compatibility |
| [05-runtime-security](docs/planning/05-runtime-security.md) | Updates, cache and security |
| [06-quality-ci](docs/planning/06-quality-ci.md) | Tests, performance, CI and release |
| [07-preview](docs/planning/07-preview.md) | Optional playground/preview and its limits |
| [08-sources](docs/planning/08-sources.md) | Technical documentation consulted |
| [ROADMAP](docs/planning/ROADMAP.md) | Sprints S0–S9+ with verifiable exit gates |
| [RISK-ADR](docs/planning/RISK-ADR.md) | Decisions, risks and pending experiments |

## Branding

The project's official assets live **only** in `assets/branding/` — every visual surface (README, docs, the future PDF playground/preview, packages) references them from there; they are never duplicated and no variants are invented.

| File | Use |
|---|---|
| [`assets/branding/banner.png`](assets/branding/banner.png) | README header and wide surfaces |
| [`assets/branding/logo.png`](assets/branding/logo.png) | Square logotype: docs, apps, stores |
| [`assets/branding/favicon.svg`](assets/branding/favicon.svg) | Favicon for any web surface (e.g. the preview) |

Primary palette (derived from the artwork, reference values for the UIs' default theme): deep navy `#0A1E5E`, turquoise `#3FE0D0`, cream `#F7F0E3`, mid blue `#2E6FD8` and red accent `#E63946`. Every project UI is multi-language and multi-theme, with this brand theme as the primary one — see the [project policy](docs/delendai/PROJECT-POLICY.md).

---

## Development

Work is orchestrated with **delendai** and proposals ([`docs/delendai/proposals/`](docs/delendai/proposals/)). The full agent rules live in [AGENTS.md](AGENTS.md) and the [project policy](docs/delendai/PROJECT-POLICY.md). **Everything in this repository is written in English**; translations (e.g. Spanish planning copies in `docs/planning/es/`) are the only exception.

```bash
bun run validate   # local gate: documents, brand links and configuration
```

| Step | What it checks |
|---|---|
| `validate` | Required docs present, README links real branding, delendai config parseable, proposals with valid frontmatter |

### Branches and releases (mandatory)

- **`develop` is the main integration branch** and the repository's default branch. All work (WIP, proposals, PRs) comes from `develop`.
- The shared checkout only follows `develop`; each unit of work edits in its own worktree (`delendai work enter`) and lands via certified merge (`delendai work publish`).
- **A release** always goes through a **validated PR `develop` → `main`**; the **tag is created only on `main`** and afterwards `develop` is rehydrated from `main`.
- `main` never receives direct commits.

### Environment

Tools not present on the machine run inside **one single reusable Docker toolbox image** (no twenty images, no invasive host installs). This development machine is WSL; empirical tests are recorded with real OS, versions and commands. Rendering uses a pinned, checksum-verified **chrome-headless-shell** (Chrome for Testing) — never the host's desktop browser.

## License

[BSD 3-Clause](LICENSE) — Copyright (c) 2026, Cartago.