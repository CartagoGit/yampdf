# YamPdf

[![YamPdf · Open the dashboard](assets/branding/banner.png)](https://cartagogit.github.io/yampdf/)

**[Open YamPdf](https://cartagogit.github.io/yampdf/)** · [Install an SDK](#install-yampdf) · [Release history](https://github.com/CartagoGit/yampdf/releases)

**Real PDFs from your language, with real CSS.** A dependency you import and use: generate, repeat, merge and compose PDFs with modern HTML and CSS — no server, no global CLI, no daemon, and no invented template language.

> **Alpha.** YamPdf runs locally through one Rust core. [Choose an SDK](https://cartagogit.github.io/yampdf/downloads/) and install it with your language’s tools. See the [public consumer checks](docs/delendai/evidence/public-distribution-matrix.md) and [roadmap to beta](docs/planning/ROADMAP.md#alpha-to-beta).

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

## Install YamPdf

<!-- sdk-directory:start -->
[Dashboard](https://cartagogit.github.io/yampdf/) · [Try a PDF](https://cartagogit.github.io/yampdf/playground/) · [Benchmarks](https://cartagogit.github.io/yampdf/benchmarks/) · [Downloads](https://cartagogit.github.io/yampdf/downloads/)

| SDK | Public package | Consumer guide |
|---|---|---|
| Rust | [yampdf · crates.io](https://crates.io/crates/yampdf) | [Rust guide](product/yampdf/core/README.md) |
| TypeScript/JavaScript | [yampdf · npm](https://www.npmjs.com/package/yampdf) | [TypeScript/JavaScript guide](product/yampdf/bindings/ts/README.md) |
| Python | [yampdf · pypi](https://pypi.org/project/yampdf/) | [Python guide](product/yampdf/bindings/python/README.md) |
| PHP | [yampdf/yampdf · packagist](https://packagist.org/packages/yampdf/yampdf) | [PHP guide](product/yampdf/bindings/php/README.md) |
| Go | [github.com/CartagoGit/yampdf/product/yampdf/bindings/go · go-modules](https://pkg.go.dev/github.com/CartagoGit/yampdf/product/yampdf/bindings/go) | [Go guide](product/yampdf/bindings/go/README.md) |
| .NET | [YamPdf · nuget.org](https://www.nuget.org/packages/YamPdf) | [.NET guide](product/yampdf/bindings/dotnet/src/README.md) |
| Java | [io.github.cartagogit:yampdf-java · maven-central](https://central.sonatype.com/artifact/io.github.cartagogit/yampdf-java) | [Java guide](product/yampdf/bindings/java/README.md) |
| Ruby | [yampdf · rubygems](https://rubygems.org/gems/yampdf) | [Ruby guide](product/yampdf/bindings/ruby/README.md) |
| C / C++ | [Native SDK · Linux x64 glibc](https://cartagogit.github.io/yampdf/distribution/) | [C and C++ guide](product/yampdf/bindings/c/README.md) |
<!-- sdk-directory:end -->

Each SDK has its own version and supported operations. Check its guide before choosing a runtime.

See the [distribution dashboard](https://cartagogit.github.io/yampdf/distribution/) for verified versions and runtime compatibility. The [local MCP guide](apps/external-mcp/README.md) covers agent-assisted onboarding.

## What it is NOT

No own CSS engine. No template language. No Angular/React/Vue interpretation. No mandatory HTTP server. No WYSIWYG or OCR in v1. The full exclusion list is in [01-product](docs/planning/01-product.md).

The optional Rust feature for [PDF certification and approval signatures](product/yampdf/core/README.md#pdf-certification-and-approval-signatures) is experimental. It supports explicit certificate trust and an authorized approval in a subsequent PDF revision.

---

## Documentation

The [YamPdf dashboard](https://cartagogit.github.io/yampdf/) links to the SDK documentation, examples, downloads, and benchmarks. Use [local Preview](docs/planning/07-preview.md) to work with documents on your own machine.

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

## Contributing

The Rust core and SDKs live in `product/yampdf/`. Applications live in `apps/`, shared code in `libs/`, and repository tooling in `tools/`. Bun runs the repository checks and the local Preview. SDK consumers use the tools in their own language guide.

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
