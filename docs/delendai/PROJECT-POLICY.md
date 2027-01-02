# YamPdf binding project policy

Operational source of truth for **every** agent. It complements (does not replace) the product requirements in `docs/planning/` and the rules in `AGENTS.md`. If a document contradicts this policy on branches, releases, environment, language or UX, this policy wins; product requirements change only with the owner's approval.

## 0. Language (ALWAYS)

- **Everything in this repository is written in English**: documentation, planning docs, proposals, policies, agent instruction files, code, identifiers, comments, commit messages, PR titles/descriptions and UI default copy.
- The only exception is **translations**: locale files (e.g. `es`) and translated document copies kept for i18n (e.g. `docs/planning/es/`). They live in clearly-marked translation locations, never mixed into the canonical English files.
- This binds every agent even when the owner speaks Spanish in chat. Chat replies may be Spanish; repo artifacts may not.

## 1. Branches and integration flow (ALWAYS)

- **`develop` is the main working and integration branch**, and the repository's default branch on GitHub.
- The shared checkout **only follows `develop`** by fast-forward. Nobody commits to it, switches it, rebases it or resets it.
- Every unit of work starts with `delendai work enter --proposal=<id> --slice=<slice> --agent=<model>` and is edited/committed **in the worktree it prints**, passing that path as `checkout` to delendai's tools.
- WIP refs and PRs **always come from `develop`** (`wip/…` refs are created from its head).
- Work lands on `develop` **only** via `delendai work publish` (merge certified by the local gate). Never merge/push to `develop` by hand.
- A unit ends in `publish` or `retire`; commit after each coherent step, never leave loose work until the end.

## 2. Releases (ALWAYS, no exceptions)

1. The Release Engine computes project and component versions and changelogs. Never type versions into manifests by hand. Prepare and validate the candidate on `develop`, then require the local gate and a successful hosted `pr.yml` run for the exact `origin/develop` SHA. The run must contain a successful `ci` certification artifact whose `candidateSha` is that exact SHA and whose surfaces are all covered.
2. Open the promotion with `delendai release promote main` when that route is configured. If no promotion route is configured, the release helper may use `gh pr create` only after the same clean-tree, exact-SHA, local-gate, and hosted-certification checks. Either route must produce one PR with `develop` as its head, `main` as its base, and the certified candidate SHA as its exact head. Before merging, require successful `gate` and `ci` checks on that PR and no failed, pending or cancelled checks; conditional suites may be skipped only when the CI certification still covers every surface.
3. Merge into `main` through the validated PR; **`main` never receives direct commits**. The merge commit must be the exact merge commit reported by that PR, and `origin/main` must point to it before any tag is created.
4. Create project and component Git tags only at that exact validated main merge commit. Generate annotated tag bodies from the changelog and the component versions at that commit. Publish one GitHub Release per tag after the remote points to the exact commit, with reciprocal project and component links. A retry preserves existing tag objects and nonempty release notes. A conflicting tag is a hard failure. The certified `worker-artifacts.yml` workflow may automatically attach only the eight worker files listed by its matching verified manifest, the manifest, `worker-builds.json`, worker notices, and `SHA256SUMS` to that exact project release after it verifies the promotion and hashes.
5. Rehydrate `develop` with `delendai release follow` when that route is configured, or with a certified Delendai work unit that includes `main`; a permitted fast-forward is also safe. Never merge or push `main` into `develop` directly. Record the tagged commit and component versions with the Release Engine in an owned Delendai worktree, then publish that work only through its normal certified route.
6. Git tags, changelogs and GitHub Release metadata are authorized. Package publication is triggered by its exact certified component release event. Use release events and verified ledger changes for distribution. Do not schedule recurring publication or observation jobs. Registry uploads start from certified component releases or separately authorized exact recovery. Ordinary `finish` dispatches an authorized registry workflow only for a newly changed independent component version whose annotated tag identifies the exact certified live main merge. A release explicitly scoped with `--npm-only` dispatches npm alone and defers the registry resolver aliases for that release. An explicitly authorized first-package bootstrap or recovery may refer to a historical component tag through the protected workflow using its original promotion. Its receipt must identify that attempt and exact archive. Preparing an archive or a GitHub Release alone does not establish a public registry installation.
   - After `finish` creates the guarded release notes, it may dispatch `.github/workflows/publish-npm.yml` on `main` only when that exact main commit contains the workflow, a new TypeScript component release has an annotated `ts/vVERSION` tag peeled to that main commit, and the dispatch carries the exact project tag, TypeScript tag, and validated promotion number. The workflow may publish only the `yampdf` npm package through GitHub Actions OIDC and the `publish-npm` environment, with `latest` pointing to the newest version in the best available lifecycle channel (stable, beta, alpha, then pre-alpha); no per-release approval is required after the one-time owner bootstrap. The Git-only release tool may dispatch this workflow. Direct registry publishing commands remain prohibited in the Git release tool.
   - The owner authorizes automatic Packagist repository indexing for `yampdf/yampdf` from this repository. A PHP alias is eligible only when its generated root Composer version, canonical annotated `php/vVERSION` tag and annotated bare numeric tag identify the same certified main release commit, and the installed SDK has a verified compatible worker with ordinary default rendering evidence. Preserve the independently versioned PHP component and project tag. Record actual public package identity through the anonymous Packagist verification route after publication. The owner separately authorizes reversible soft-deletion of previously observed erroneous project-version listings once the corrected ordinary Composer installation, PHP render and npm consumer verification pass. Use the existing owner API only if configured and authorized, preserve immutable version reservations and Git tags, and never disclose credentials. The owner explicitly authorized first and future Python publications on 2026-12-20 through the certified `publish-pypi.yml` workflow and `publish-pypi` OIDC environment only. The current workflow main and independently released Python package source must each be certified; historical package bootstrap uses its original promotion. Require exact private default-render proof before upload and exact public installed-render proof before recording publication. All other registry, binary and deployment publication requires explicit authorization.
   - The owner authorizes crates.io publication of the exact certified `yampdf` core crate through `publish-crates.yml` on canonical main. The one-time bootstrap credential is restricted to creating the crate and is never used for subsequent versions. Subsequent publication uses crates.io trusted publishing OIDC. Verify the exact candidate archive, public index checksum and downloaded archive before claiming publication; record public Cargo consumer proof (real PDF render and disconnected warm render) before recording the verified distribution. No local direct registry writes are authorized.
   - The owner authorizes the independently certified `YamPdf` .NET package through the protected `publish-nuget.yml` workflow on canonical main. Only the exact qualified package may be pushed with the NuGet trusted publisher short-lived token. Require anonymous public repository-signature and exact content verification plus an ordinary installed cold and disconnected warm consumer before recording distribution. No local direct registry writes are authorized.
   - The owner authorizes Maven Central publication of the exact certified Java component through `publish-maven.yml` on canonical main, for the verified `io.github.cartagogit` namespace and approved OpenPGP fingerprint recorded in the catalog. Require same-run isolated managed Java candidate qualification before credential use, durable upload/deployment evidence, exact public archive digests and ordinary public Maven consumer proof before recording publication. No local direct registry writes are authorized.
   - The owner authorizes the first RubyGems publication of `yampdf` `0.1.3` through the canonical `publish-rubygems.yml` workflow and `publish-rubygems` OIDC environment only. The certified main catalog must bind the exact component tag, original promotion, worker tag and qualified gem SHA-256. Require the registered pending publisher and first-push owner claim, same-run admission and attestation, and independent public install and PDF verification. The owner authorizes automatic certified Ruby updates via this same protected workflow, including recovery of `ruby/v0.1.4` from promotion 102. Require a separate exact component, worker, promotion and archive digest entry in the certified catalog and `bootstrap=false` for updates. Preserve each earlier receipt.
   - GitHub Release uploads are limited to the native SDK assets authorized below, the worker assets in step 4, and the certified public npm tarball with its SHA-256 checksum file on the matching TypeScript component release. The npm attachment job must verify the exact annotated tag and release, the certified receipt, and the tarball digest against public npm `dist.integrity` before writing. It has GitHub contents write access with no OIDC permission, and the npm publication job has OIDC permission with read-only contents access. Keep matching assets on retry and fail on conflicts. The job does not rebuild historical tarballs or replace existing release assets.
   - The owner authorizes `publish-native-sdk.yml` on canonical `CartagoGit/yampdf` main to attach one certified Linux x64 glibc archive shared by C99 and C++11 to the matching core component's GitHub Release. Its SHA-256 checksum and attested evidence JSON are the only companion release assets. Require exact annotated project and core tags at the current validated promotion, isolated CMake consumer receipts, the locked SBOM and native notices, and GitHub artifact attestations bound to all three files. The project release links to the core release. Ordinary `finish` dispatches the attachment only for a newly changed core version, with both annotated tags and the expected main commit. An observer does not dispatch it. Exact manual recovery still checks the same certified promotion. The attachment job has contents write access with no OIDC permission, and the attestation job has OIDC permission with read-only contents access. Keep identical assets on retry and fail on conflicts. Store archive bytes in GitHub Release assets only, apart from temporary CI artifacts and local checkpoints. The authorization excludes Git and Git LFS, browser and Sass archives, other registries, and a duplicate project release upload.
7. The owner authorizes periodic Git patch releases at stable checkpoints, minor releases for lifecycle transitions or substantial improvements, and one shared **1.0.0** at the certified production transition. Lifecycle claims require recorded acceptance evidence; do not skip lifecycle stages or infer production readiness from a version plan alone.

## 2.1 License (decided by the owner)

The project license is **BSD 3-Clause** (`LICENSE`, Copyright (c) 2026, Cartago). Every package, distribution and notice must carry it; third-party components keep their own licenses (Chromium/CfT, Dart Sass, qpdf, fonts) with the inventory required by `docs/planning/05-runtime-security.md`. Do not change the project license without the owner's authorization.

## 2.2 Public distribution and product acceptance (owner requirements)

- **One product core**: PDF generation, manipulation, inspection, signing, validation, operation limits, protocol semantics, resource management and native runtime behavior use the Rust core and its neutral contract as their canonical implementation. Idiomatic bindings handle language-specific APIs, transport and provisioning. The CLI, Preview, documentation and other apps use the same public operations and contract. Keep host-specific integration in its owning adapter and generate or reuse shared semantics; reproduce and refactor duplicated product behavior through proposals. The approved TypeScript/Bun developer-facing tooling and Preact apps follow §3.1 and §4.
- **Independent package identity**: each public distribution carries its own mechanically computed component version, exact certified source and release tag, registry package identifier, language-specific description, supported runtime/SDK range, license and appropriate discovery metadata. Its public registry documentation must link to the canonical YamPdf Pages site, the language-specific documentation/examples and the exact SDK source in this repository. Derive and validate these fields from the package manifest, release catalog and canonical documentation; preserve a single installable package identity per ecosystem and the single project repository. Report any provider-controlled repository-level metadata separately from the package identity.
- **Compatibility**: qualify the oldest practical consumer language/SDK/compiler/runtime versions and current versions of each supported language on the applicable OS, architecture and runtime matrix, using ordinary installation and the same release artifacts. Keep build-tool and publisher requirements independent from consumer requirements. Extend legacy interoperability where empirical tests prove it can preserve integrity, transport, process isolation, cancellation, correctness and performance; distinguish interoperability with a legacy runtime from the vendor's current maintenance status. Publish precise proven support floors and ranges, and explain genuine technical constraints. Do not fork releases per consumer SDK version or declare support from syntax alone.
- **Verifiable artifact security**: every release candidate must bind its exact archives and native assets to certified source, immutable component versions and cryptographic content digests. Public distribution acceptance requires verified registry-native provenance and signatures where supported, or portable signed origin/integrity evidence when a registry lacks a native mechanism, plus a dependency SBOM bound to the exact artifact and verified worker/browser manifests and notices where applicable. A signature, attestation, SBOM, integrity digest and vulnerability assessment make distinct verifiable claims; record and validate their actual evidence, subject digests and trusted identities. Preserve historical immutable files and report missing or failed evidence explicitly. Publish security verification instructions with the package-specific documentation and release links. The registry-write and release-asset permissions in §2 continue to govern every upload.
- **Public consumer qualification**: install each required current public package from its ordinary public registry in an independently isolated consumer; exercise the real supported PDF operations, inspect the output with an independent oracle, verify exact installed source and runtime identity, measure provisioning and execution separately, verify a disconnected warm invocation when applicable, and check cleanup. Exercise the normal CLI and Preview routes against their actual public SDK/runtime and selected language, including code export and PDF download. Verify package documentation, metadata and working links on the public platform itself. The release-wide public distribution matrix and certified provider receipts are the shared evidence for Docs, Downloads and the CLI.
- **Alpha entry**: every supported ecosystem must have its first package publicly available, up-to-date package and installation documentation, and verified ordinary public-consumer evidence before promoting to alpha. Use the existing cross-SDK verification proposal `f-3201dc8b` and the [public distribution evidence](evidence/public-distribution-matrix.md) for this acceptance. Authorized, exact pre-alpha releases can publish these packages to obtain that evidence.
- **Completion**: the public distribution program requires every current ecosystem and required channel to pass the preceding acceptance, with independent review and no unresolved defects. A certified pre-alpha release may initiate or update an authorized public distribution in order to obtain the independent public consumer and security evidence. Its pending or failed lanes remain visible with corrective proposals until verified; do not mark the distribution program complete or advance to production without the full acceptance. The same requirements apply to newly added languages and channels.

## 3. Execution environment: one single Docker image

- This development machine is **WSL (Linux)**. Empirical tests run and are recorded here (OS, versions, commands, metrics, failures).
- Any tool/library missing from the host goes into **one single project Docker toolbox image** (`docker/toolbox/Dockerfile`, created in the sprint that needs it — S0), **reusable and cumulative**: one image with everything, never twenty specialized images nor invasive host installs.
- The image is versioned in the repo, built with pinned dependencies and reviewed licenses, and documented in the test log.
- Exception: the toolchain already present and standard for the repo (bun/node, git, gh) is used from the host.
- **Rendering engine**: ALWAYS a pinned, checksum-verified headless engine (chrome-headless-shell from Chrome for Testing, fetched by `tools/scripts/engine/fetch-engine.script.ts`). NEVER launch the host's desktop Chrome/Chromium under WSL — it pops keyring/password dialogs and breaks the machine. Use `/usr/bin/docker` (native WSL daemon); the Windows Docker Desktop CLI on PATH talks to a different daemon.

## 3.1 Naming convention (owner rule, ALWAYS — every source file)

The top-level folders declare ownership:

- **Application under `apps/`**: a runnable product surface with its own
  manifest, tests and app-owned source. `apps/preview/` is one application;
  a future extension or local host is another application.
- **Library under `libs/`**: importable shared code used by applications,
  tools or published libraries. A library has no command of its own, so it
  must not contain `*.script.ts` entrypoints.
- **Utility under `tools/`**: a repository command that is run by people or
  automation, such as a validator, release utility or parity harness.
- **Product libraries under `product/yampdf/`**: `core/` holds the Rust core,
  and `bindings/` contains the per-language SDK adapters. The component
  registry declares their source paths. Distributed packages retain their
  published names and documented archive layout.
- **NEW app**: copy the application pattern under `apps/<name>/`; its manifest
  must be named `@yampdf/<name>` and it must bring its own tests. Adding an app
  therefore changes no ownership rule and needs no new layout decision.

`assets/` contains canonical shared assets. An application must not be placed
under `tools/`, and a reusable product library must not be placed under `apps/`.
The preview application uses Preact TSX and Sass source; its `/app.js` and
`/style.css` responses are generated in memory by the loopback development
server and are never committed as source artifacts.

Every source file in the repository is named `{name}.{type}.{ext}`: the middle
segment declares WHAT the file is (its kind), the extension declares the
language. Example: `pepe.service.ts`. This binds product sources, apps and tools.

- **Kinds (vocabulary, extend when a new kind appears)**: `service` (logic with
  behavior), `model` (data shape/types), `interface` (pure type contracts),
  `contract` (versioned neutral schemas/protocols), `constant` (fixed values),
  `component` (UI unit), `script` (executable entrypoint), `helper` (small pure
  utilities), `registry` (catalogs), `client` (SDK transport consumer), `ui`
  (browser-side module bundled into a page).
- **TypeScript**: double extension `{name}.{type}.ts` (`planner.service.ts`,
  `errors.constant.ts`, `app.ui.ts`). Exceptions: `index.ts` entrypoints (the
  package/module barrel keeps the language's resolver convention) and
  `*.spec.ts` tests (the test runner's discovery convention). Both exceptions
  are the ONLY allowed single-segment TS names.
- **Rust** (production core candidate): points are illegal in module names, so
  the pertinent format is `{name}_{type}.rs` in snake_case
  (`planner_service.rs`, `job_contract.rs`, `errors_constant.rs`); `mod.rs`,
  `lib.rs`, `main.rs` keep Rust's resolver convention (same role as `index.ts`).
- **PHP**: `{Name}{Type}.php` PascalCase per PSR-4 (`ClientService.php` →
  `ClientService` class already carries the kind; file suffix mirrors it:
  `client.service.php` for function files, class files keep PSR-4 autoload
  names with the kind in the class name). Document the choice in the file head.
- **Python**: `{name}_{type}.py` snake_case (`client_service.py`);
  `__init__.py` keeps the package convention (same role as `index.ts`).
- **Tools**: every project tool lives under `tools/`, named `{name}.{type}.{ext}`.
  - **Language direction (owner rule)**: the product core is Rust, and repo
    tooling defaults to Rust as well. **Exception by explicit owner request**:
    the owner is a JS/TS programmer, so developer-facing apps and tools that
    the owner runs directly are written in **TypeScript** and run with **Bun**.
    Runnable apps live under `apps/` (for example
    `apps/preview/src/server/preview.script.ts`); validation gates, parity
    harnesses and thin CLI wrappers remain under `tools/`, with executable
    TypeScript entrypoints at `tools/scripts/{purpose}/{name}.script.ts`. This is
    a sanctioned exception, not a drift: anything not covered by it follows the Rust
    default. New Rust tools use `{name}_{type}.rs` under `tools/` with a
    necessity note when they wrap host runtimes.
  - **Shortcuts**: `package.json` exposes the owner-facing commands
    (`bun run preview`, `bun run build`, `bun run validate`, `bun run test`,
    `bun run test:*`, `bun run package`, `bun run smoke`) pointing at the real
    tool paths — the owner never types long paths.
  - Other tool kinds get their own folder: `tools/{kind}/{name}.{kind}.{ext}`.
  - Shell scripts are not acceptable for new tools. Plain `.mjs` is allowed
    ONLY as a documented necessity: plain-Node smokes prove the transport is
    version-agnostic without Bun (`{name}.script.mjs` + necessity header,
    audited by the gate).
- Non-TypeScript/Rust files are allowed **only by necessity** and must say why
  in a header comment (e.g. PHP/Python consumption smokes exercise those exact
  runtimes; Dockerfiles stay Dockerfiles).
- `package.json` scripts, CI and docs reference the real paths; the gate runs
  with Bun and audits the double extension on product sources too.
- Renames are behavior-free: same exports, same entrypoints, imports updated
  in the same commit; tests stay green through the rename.

## 4. UX/UI of every visual surface

Everything visual in the project (web docs, the PDF playground/preview of `docs/planning/07-preview.md`, future apps) must provide:

- **Multi-language (i18n)** from the design stage: no hardcoded strings; English and Spanish at minimum, architecture ready for more.
- **Multi-theme**: a token-based theme system; the **primary theme uses the brand palette** derived from `assets/branding/`: navy `#0A1E5E`, turquoise `#3FE0D0`, cream `#F7F0E3`, mid blue `#2E6FD8`, red accent `#E63946`. At least one light and one dark theme must exist besides the brand theme.
- Good UX/UI: accessible (contrast, focus, keyboard), responsive, explicit loading/error states.
- **Canonical branding**: `assets/branding/banner.png`, `assets/branding/logo.png`, `assets/branding/favicon.svg` are the only brand assets; reference them, never copy them or generate variants without approval.

## 5. How agents work

- **Source of truth**: `docs/planning/PLAN.md` + roadmap for product; `docs/delendai/proposals/` for work; this policy for the how. One proposal per relevant unit of work, with atomic slices, gates and verifiable acceptance.
- **Autonomy**: the owner asked for autonomous work without questions except irreversible product/license/publishing decisions.
- **Token economy**: read indexes and summaries first; delegate multi-file research to subagents; keep the main thread for orchestration (`auto_work` → plan → delegate); the single Docker toolbox avoids re-installs; commit per coherent step.
- **Evidence**: nothing is declared supported, fast, secure or tested without an executed, recorded test. If a test cannot run, say why.
- **Clean code**: SOLID where it helps, reuse before duplicating, homogeneous naming and structure, no mass stubs: small prototypes that produce real PDFs.
- **Identity**: commits and pushes under the owner's name (`Cartago <cartago.relaxingcup@gmail.com>`, already configured in git). `DELENDAI_AGENT_ID` set to the session's real model id.
- **Inherited prohibitions** (AGENTS.md): no own CSS engine, no template language, no mandatory daemon, no global CLI dependency, no remote document shipping, no publishing/accounts/secrets/license changes without authorization, `.cache/` ignored, synthetic fixtures.

## 6. Validation gates

- The local gate in `delendai.config.json` runs `bun run validate` and the
  Rust all-target check. A known merge delta containing only unrelated paths
  can skip Cargo. Rust source, fixtures, toolchain and gate changes require
  compilation on the merge candidate. Missing merge context runs Cargo.
- `delendai work publish` runs the gate on the merge candidate; nothing lands uncertified.
- Release PRs to `main` must pass the same gate and the repo CI once it exists.

Pages exception: the owner explicitly authorizes the public YamPdf dashboard deployment only through the dedicated Pages workflow, from an exact released project tag verified against `main`. This does not authorize other deployments, registry publication, settings changes, or secrets.
