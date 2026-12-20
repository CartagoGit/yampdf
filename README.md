# YamPdf

![YamPdf · Language-Agnostic PDF Generation](assets/branding/banner.png)

**Real PDFs from your language, with real CSS.** A dependency you import and use: generate, repeat, merge and compose PDFs with modern HTML and CSS — no server, no global CLI, no daemon, and no invented template language.

> **Status: working pre-alpha.** The Rust core and SDKs live under `product/yampdf/`. The Linux x64 slim SDK includes the native worker, C ABI, Node entrypoints and pinned Dart Sass runtime. The localhost Preview (`bun run preview`) provides PDF measurements, source and SDK examples, and export of the acknowledged final PDF. The Release Engine computes component versions from the verified Git baseline, and registry publication requires owner authorization. See the [changelog](CHANGELOG.md), [support matrix](docs/planning/support-matrix.json) and [quality evidence](docs/quality.md).

---

## What it is

One Rust core (`product/yampdf/core/`) compiled once per platform, exposed through a C ABI and a native framed-protocol worker, with idiomatic thin adapters per language. Your host code resolves variables, conditions and loops with its own template engine — YamPdf receives already-resolved HTML and CSS and returns PDF bytes.

| Operation | What it does |
|---|---|
| `render` | HTML + CSS → PDF. Custom sizes, standard formats, mixed pages |
| `renderBatch` / `repeat` | Efficient batches reusing the engine within the job |
| `merge` / `split` | Concatenate and split PDFs without launching a browser |
| [`mergeFiles`](docs/planning/03-api-contract.md#file-backed-pdf-merge) | Write an ordered large batch of regular PDF files to one atomic destination |
| `compose` | Imposition (N-up) with no scaling, verified dimensional tolerances |
| `inspect` | Real document dimensions and metadata |
| `save` | Disk writing with explicit paths |

- **Real modern CSS**: rendering uses an existing engine (pinned chrome-headless-shell over CDP), not an invented subset. Sass/SCSS through real preprocessors.
- **Selectable text and vectors** when the engine preserves them.
- **No resident processes**: at most one engine per render job, with guaranteed cleanup even when the job fails.
- **Managed, verifiable runtime**: downloads with integrity checks, pinned/offline mode, nothing installed behind your back.

## Target languages

Use the SDK adapters for **TS/JS on Node 24 LTS or Bun, PHP, and Python**. Node 18 remains a legacy compatibility check. The Linux x64 slim archive also includes local SDKs for [Go](product/yampdf/bindings/go/README.md), [.NET](product/yampdf/bindings/dotnet/src/README.md), and [Java](product/yampdf/bindings/java/README.md). Java supports ordered merge and PDF inspection through the packaged worker. After the corrected independent PHP numeric alias is indexed, the ordinary PHP install command is `composer require yampdf/yampdf`; registration and the operator-only local rehearsal are described in [distribution](docs/distribution.md#php-symfony-and-laravel). The [support matrix](docs/planning/support-matrix.json) records the verified runtimes and platforms.

For agent-assisted onboarding, the included [local MCP guide](apps/external-mcp/README.md) provides the native operation catalog, SDK setup instructions, and runnable examples.

## Repository layout

Applications live in `apps/`, shared importable code in `libs/`, and repository commands in `tools/`. The Rust core and SDKs live in `product/yampdf/`. A new application brings its own `@yampdf/<name>` manifest and tests. The [repository policy](docs/delendai/PROJECT-POLICY.md) defines these ownership rules, and the [architecture map](docs/planning/02-architecture.md#repository-layout) shows where to find each part.

## Run a local script

The optional workspace runner executes a trusted TypeScript or JavaScript file with your local user permissions. Return PDF bytes from its default export. The runner passes the same TypeScript SDK render function used by applications and preserves an existing destination.

```ts
export default ({ render }) => render({
  html: '<main><h1>YamPdf report</h1></main>',
  size: 'A4',
})
```

Save the script as `report.ts` and run this command from the repository root.

```sh
bun run yampdf -- render report.ts report.pdf
```

Use [Preview](apps/preview/) to author and inspect documents interactively.

## What it is NOT

No own CSS engine. No template language. No Angular/React/Vue interpretation. No mandatory HTTP server. No WYSIWYG or OCR in v1. The full exclusion list is in [01-product](docs/planning/01-product.md).

The optional Rust feature for [PDF certification and approval signatures](product/yampdf/core/README.md#pdf-certification-and-approval-signatures) is experimental. It supports explicit certificate trust and an authorized approval in a subsequent PDF revision.

---

## Documentation

The bilingual static documentation site can be built locally with
`bun run docs:build`; its output is in `apps/docs/dist/`. The [documentation
guide](apps/docs/README.md) explains the repository Pages base path and the
inspectable GitHub Actions build artifact. Public Pages activation is a
separate owner decision; no public documentation URL is advertised until an
approved deployment is verified.

Recommended reading order:

| Doc | Contents |
|---|---|
| [PLAN.md](docs/planning/PLAN.md) | Specification: goal, guiding principle, how to use the plan |
| [01-product](docs/planning/01-product.md) | Scope, target user and v1 exclusions |
| [02-architecture](docs/planning/02-architecture.md) | Core, rendering and lifecycle |
| [03-api-contract](docs/planning/03-api-contract.md) | Public contract and semantics |
| [04-integrations](docs/planning/04-integrations.md) | Languages, distribution and compatibility |
| [Security policy](SECURITY.md) | Private reporting and execution boundaries |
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
