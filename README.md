# YamPdf

![YamPdf · Language-Agnostic PDF Generation](assets/branding/banner.png)

**Real PDFs from your language, with real CSS.** A dependency you import and use: generate, repeat, merge and compose PDFs with modern HTML and CSS — no server, no global CLI, no daemon, and no invented template language.

> **Status: working pre-alpha — ONE Rust core, v0.6.1.** The core is Rust (`core/`: neutral contract v0, CDP render over the pinned headless-shell, lopdf merge/split/inspect/compose, planner with session reuse, atomic save, real Dart Sass styles, verified engine manager, native framed-protocol worker + C ABI). The TS/Python/PHP bindings and the preview inspector are thin adapters over that native core — there is no second implementation. Quality is evidence-based: shared neutral fixtures rendered by the core and judged by an independent qpdf oracle, parity gates against recorded baselines, 27 Rust tests + 15 TS-binding + 10 Python + PHP + 57 preview tests green, every change independently peer-reviewed with reproduced evidence. A Linux x64 slim SDK TAR ships the native binaries with an install smoke; the localhost preview inspector (`bun run preview`) renders real PDFs with qpdf measurements, explicit save, en/es, brand/light/dark token themes, custom animated dropdowns, syntax highlighting + Prettier format, examples gallery, zoom/fullscreen PDF reader with export to a real viewer, owner footer. **Not yet published to any registry.** Tiered CI landed (S12): changed-surface PR selection, nightly declared matrix, owner-gated release dry-run. Every component carries its own SemVer line and the **Release Engine** decides them mechanically (`bun run release:plan`): no human and no AI types a version. Dependencies are current (lopdf 0.47, tungstenite 0.30, base64 0.23, sha2 0.11, pdf.js 6.5.438). Registry publication remains owner-gated. Contract v0 may change before v1; Linux x64 measured, macOS/Windows unverified. Read [the plan](docs/planning/PLAN.md), the [roadmap](docs/planning/ROADMAP.md), [quality evidence](docs/quality.md) and [S8 results](docs/planning/S8-RESULTS.md).

---

## What it is

One single Rust core (`core/`) compiled once per platform, exposed through a C ABI and a native framed-protocol worker, with idiomatic thin adapters per language. Your host code resolves variables, conditions and loops with its own template engine — YamPdf receives already-resolved HTML and CSS and returns PDF bytes.

| Operation | What it does |
|---|---|
| `render` | HTML + CSS → PDF. Custom sizes, standard formats, mixed pages |
| `renderBatch` / `repeat` | Efficient batches reusing the engine within the job |
| `merge` / `split` | Concatenate and split PDFs without launching a browser |
| `compose` | Imposition (N-up) with no scaling, verified dimensional tolerances |
| `inspect` | Real document dimensions and metadata |
| `save` | Disk writing with explicit paths |

- **Real modern CSS**: rendering uses an existing engine (pinned chrome-headless-shell over CDP), not an invented subset. Sass/SCSS through real preprocessors.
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
| [ROADMAP](docs/planning/ROADMAP.md) | Workstreams with verifiable exit gates |
| [RISK-ADR](docs/planning/RISK-ADR.md) | Decisions, risks and pending experiments |
| [versioning.md](docs/versioning.md) | How each component is versioned and how a release is decided (Release Engine) |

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
bun run preview    # localhost PDF inspector (optional dev tool, Ctrl+C stops)
bun run validate   # local gate: documents, naming, branding, configuration
bun run build      # cargo --release for the Rust core
bun run test       # shared neutral fixtures, native render + qpdf oracle
```

All owner-facing commands are `package.json` shortcuts (`bun run test:pdf`,
`test:engine`, `test:worker`, `test:parity`, `test:planner`, `package`,
`smoke`, `fetch-engine`, `release`). The preview is a development tool only —
the library itself never starts a server: bindings spawn the native worker
binary per call batch (stdin JSON → framed stdout).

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