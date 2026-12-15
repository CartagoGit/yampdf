# 01 — Product and scope

## Confirmed requirements
- Name: YamPdf. Functional API first; optional classes to build complex jobs, no mandatory static methods.
- Install through the language's package manager; import and use. Do not require a global CLI, Rust, Node, Chromium or a service manually managed by the consumer.
- Core reusable from multiple languages. Do not duplicate the engine per SDK.
- Standard HTML and CSS, no artificial catalog of properties. Use an existing engine that implements modern CSS; Sass/SCSS and later Less or others through real preprocessors. CSS not supported by the engine does not magically become compatible.
- Inline HTML and styles or files, multiple ordered stylesheets, explicit resource paths. The host code resolves variables, conditions, iterations and templates. Do not invent syntax or force Jinja/Liquid/Twig.
- Custom sizes, margins, standard formats, mixed pages, selectable text and vectors when the engine preserves them.
- Render, renderBatch, repeat, merge, split, compose (imposition), inspect, save. Possibility of extending to rotate, extract, watermark and compress after stabilizing the contract.
- No resident process by default; at most one engine per ordinary rendering job, reusable within the batch. Pure PDF operations do not require an HTML engine.
- Autonomous, verifiable engine management, with fixed/offline mode and no sneaky installation of system dependencies.
- Distribution in official registries and TAR/ZIP archives (sources, native SDK, slim and full where viable).
- Project cache `.cache/yampdf/` excluded from Git. Do not store business data by default. Preview optional and late.

## First publishable version (proposal)
Rust core + C ABI; TS/JS (Node and Bun), PHP, Python; CSS/SCSS; HTML render, batches, repeat, merge, split, compose, mixed sizes, dimensional inspection; secure runtime download/selection and offline packaging. Prioritize Linux x64; macOS ARM64 and Windows x64 as the next verified platforms. Do not claim support for all three until they pass final installation tests. Rust and C are interfaces of the core/SDK itself; publish to crates.io only after verifying distribution and policies.

## Exclusions from the initial scope
Own HTML/CSS engine, template language, interpretation of Angular/React/Vue/Livewire, component discovery, database access, automatic capture, mandatory HTTP server, WYSIWYG visual editor, signatures, certified PDF/A/X/UA, arbitrary content editing, OCR, mobile and edge. A normal web browser can print HTML but cannot retrieve the bytes of the native print PDF; do not promise equivalence with the native backend. WASM for pure PDF operations is a separate investigation.

The current [optional signing profile](../quality.md#optional-certification-and-approval-memory)
records the qualified certification, approval and verification workflow. The
[distribution guide](../distribution.md) and [release ledger](../../releases/state.json)
record current package channels and actual publication.

## Target user and value
Developers producing documents from their own data, especially labels, invoices, packing slips and catalogs. The differentiator must be demonstrated against calling Chromium directly: simple installation, efficient batches, exact sizes, integrated PDF operations and a coherent API. Do not claim superiority without comparative tests.
