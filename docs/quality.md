# Quality — what is tested, what is deferred (honest)

Binding obligations: `docs/delendai/PROJECT-POLICY.md`. Spec:
`docs/planning/06-quality-ci.md`. Evidence: `docs/planning/S8-RESULTS.md`.

## Tested today (real execution, no claims without evidence)

- **Shared contract fixtures**: `fixtures/contract/cases.json` (versioned,
  executable by every SDK) — 7 minimum-list cases rendered to real PDFs and
  verified by an independent qpdf oracle (page count + mm geometry). Never
  PDF-hash-only comparison (timestamps/IDs vary).
- **Core suites** (`cargo test --release`, real PDFs): contract validation,
  planner (render/batch/repeat/compose), PDF backend (merge/split/inspect via
  lopdf), imposition geometry, save (atomic, no overwrite), worker (framed
  transport), engine manager (pinned/offline, verified provisioning, locks,
  negative tests), paths (repo + packaged layout).
- **Shared fixtures gate**: `bun tools/scripts/rust/fixtures.script.ts` —
  every case rendered by the native core, qpdf-judged, zero orphans.
- **Preview final browser gate**: `apps/preview/tests/browser.spec.ts` runs
  the real Preact/PDF.js surface at 1440x900 and 390x844. It samples rendered
  canvas pixels through tab changes, template application, normal reload and
  hot reload; proves fit/zoom geometry, measurements, byte-identical Open and
  Download responses, and no layout shift in the header, render control or
  viewer. A separate server-down scenario proves that the optional loopback
  host can stop and restart on the same origin without a hard page reload,
  while the active draft and final export state remain honest. Every scenario
  terminates its own browser and asserts that no S11 engine process remains.
- **Preview integrated publication and performance gate**:
  `bun test apps/preview/tests/performance.spec.ts --bail` reports five named
  regressions independently, then publishes all 18 canonical templates at
  1440x900, 1280x640 and 390x844. Each publication must correlate the expected
  template, application intent, committed PDF bytes, generation metadata,
  viewer state and nonblank canvas pixels without horizontal overflow or
  viewer/measurement overlap. Collapse recovery requires literal zero width,
  page, viewer-scroll and document-scroll drift while the publication and PDF
  digest stay identical. The same file retains the 2000-page byte, canvas,
  raster-budget, stale-render and reload assertions.
- **Preview startup baseline** measures the first draft canvas at 1440x900
  and 390x844 with the managed browser and the default empty template. A
  cold sample starts a fresh browser profile. A warm sample navigates again
  in that profile with caching enabled. The receipt includes the source
  revision, browser, native draft worker and PDF.js worker digests,
  individual samples and per-phase medians. Timings are relative to navigation start. The bundle, draft PDF
  and PDF.js worker milestones report response completion. The draft's
  request and headers identify the wait before and after submission. The canvas
  milestone reports the first observation of an opaque pixel in a visible
  canvas. Transferred bytes use
  browser resource timing, which may report zero for a cache hit. The
  separate mobile final-generation receipt reports the native renderer's duration
  and verifies the exported PDF against the committed digest. The standard
  design suite takes one sample of each kind per viewport. Take three
  samples of each kind with:

  ```sh
  YAMPDF_PREVIEW_STARTUP_BASELINE=1 bun test apps/preview/tests/design.spec.ts --test-name-pattern 'fresh workspaces reach the canvas' --bail
  ```
  Add `YAMPDF_PREVIEW_STARTUP_SYNC_HEALTH=1` to that command for the
  synchronous health control. Both modes use the same verified engine,
  workload and asset bundle. The default asynchronous status check shares
  only an in-flight verification and releases it on completion, so each
  later request reads fresh engine status.
- **Adaptive PDF.js raster policy**: the viewer scales its raster allowance
  from the measured CSS viewport, device-pixel ratio, the browser's optional
  `deviceMemory` hint and active-versus-idle interaction state. The allowance
  always stays within 16 million pixels per page and 48 million total; it caps
  raster quality without changing the truthful CSS zoom or page geometry.
  Reader unit tests exercise low/high memory and active/idle profiles, and the
  real 2000-page viewer test still verifies the nine-canvas window. A real
  100-publication browser stress run forced GC every ten publications and kept
  the final PDF readable: JS heap was 9.43–9.82 MB, DOM nodes stayed at 5,480,
  the viewer retained one canvas (444,080 backing pixels), and exactly one
  final-PDF object URL remained live at each checkpoint. The run verifies
  publication replacement and bounded visible resources, but does not directly
  count PDF.js's module-private loading-task/page-proxy objects or retained
  ArrayBuffer backing stores; proving those exact counts would require adding
  test instrumentation inside the PDF cache. This 338-second stress case is
  opt-in. Run it with:

  ```sh
  YAMPDF_PREVIEW_LONG_RUN=1 bun test apps/preview/tests/performance.spec.ts --test-name-pattern '100 real publications release prior viewer resources and preserve the current PDF' --bail
  ```
- **Parity gates**: `tools/scripts/rust/{parity,planner-parity,pdf-parity,
  engine-parity,worker-parity}.script.ts` — recorded qpdf-measured baselines
  + independent qpdf oracle; never another yampdf path as judge.
- **Hardening negatives**: damaged/truncated PDFs, permission errors, engine
  failure cleanup (zero orphan processes asserted), two simultaneous jobs,
  blocked network resources (bounded RENDER_TIMEOUT, not infinite hang).
- **Render geometry measured on the real PDF**: the margin the contract
  declares is measured on the produced document (the content's shift in the
  page's content stream), not on the options that reached Rust. The
  contract's margin is the LAST WORD: it wins over a document's own page
  margin, it applies when the page size comes from the document's CSS, and
  it applies to every page. A job that declares no margin keeps the
  document's own margin unchanged. The same rule applies to the
  imposition: the rotation and the `/UserUnit` are ONE affine transform,
  proven by transforming the page's four corners and checking that they
  span exactly the cell the caller reserved.
- **Shared binding fixtures**: TypeScript (Bun), Python (host Python 3 and
  its standard library), and PHP (the toolbox and its Docker socket shim)
  run the same fixtures for caller-side callbacks, stable error codes, and
  inert imports. The [support matrix](planning/support-matrix.json) records
  the verified SDK, runtime, and platform combinations with their evidence,
  including the separate Java worker and compiler-target checks.
- **Preview projection policy**:
  `bun test apps/preview/tests/projection-boundary.spec.ts --bail` proves the
  environment allowlist, finite limits, exact mount layout and monotonic
  deadline rules. The policy requires the toolbox for every server runtime.
- **Preview projection container enforcement**:
  `bun test apps/preview/tests/projection.spec.ts` exercises the four server
  runtimes, the exact source/data/worker/engine mounts and a bounded tmpfs
  scratch workspace. The suite also checks request cancellation, runtime deadlines and
  owned cleanup. The process shares the host Linux kernel. Read the
  [runtime security model](planning/05-runtime-security.md#preview-server-projection-boundary)
  for the declared isolation and deadline coverage.
- **Packaging**: slim TAR built + install smoke OUTSIDE the repo (checksums,
  honest ENGINE_UNAVAILABLE, real render with explicit engine).
- **Benchmark**: 1/100/1000 labels on the described reference machine; both
  roadmap throughput hypotheses met (2.55 s/100, 29.93 s/1000); RSS recorded;
  zero orphans; direct-CLI cold baseline compared.
- **Bulk merge benchmark**: `cargo test --locked --test
  bulk_merge_benchmark_spec` runs a deterministic 32-document correctness
  profile. The opt-in 160,000-document in-memory profile runs with `cargo test
  --release --locked --test bulk_merge_benchmark_spec
  bulk_merge_160000_documents -- --ignored --nocapture`; the regular-file
  profile uses the same canonical fixture generator and runs with
  `cargo test --release --locked --test bulk_merge_benchmark_spec
  bulk_merge_160000_regular_files -- --ignored --nocapture`. The corpus seed is
  fixed; every document has a unique page width/height, a deterministic 2×2 RGB
  image, and content that paints that image. Both profiles report their input
  and output bytes, generation/merge/wall time, peak RSS where `/proc` provides
  it, OS, architecture and `rustc`; the in-memory mode also reports inspection
  time. The ordinary test checks that image samples survive merge exactly.
  The in-memory mode can retain its output by setting
  `YAMPDF_BULK_MERGE_OUTPUT` to a new path, then independently running qpdf
  `--check` and `--show-npages` through the toolbox. The regular-file mode
  independently checks ordered native page geometry and runs both qpdf checks
  in the toolbox before deleting its temporary output.
  Measurements depend on the machine and input profile. On WSL2 Linux x86_64
  with rustc 1.99.0, the in-memory seed `0x59414d5044460001` produced 160,000
  inputs (96,960,000 bytes) and 65,150,662 output bytes. Generation took
  3.78 s, merge 9.31 s, inspection 3.17 s, and the complete profile took
  16.91 s with 2,907,376 KiB peak RSS; qpdf checked the output and counted
  160,000 pages. The regular-file run used the same
  160,000 inputs (96,960,000 bytes), emitted 69,058,059 bytes, took 8.99 s to
  generate and 28.72 s to merge, and completed in 62.47 s including structural
  checks with 67,504 KiB merge-process peak RSS. Native geometry/order checks and qpdf
  `--check`/`--show-npages` passed. An earlier image-free vector profile
  recorded 4.94 s for merge and 1,442,412 KiB peak RSS for the same count.
  The file-backed path bounds packed input, individual decoded streams, output,
  page references, object indexes and cross-reference metadata. The retained
  source graph is estimated after each parse. Peak parser allocations can exceed
  that estimate. The deadline is checked between synchronous operations and
  before publication. In a separate comparison on the same host and seeded
  16,000-file subset, YamPdf took 4.74 s and 10,672 KiB peak merge RSS. Toolbox
  qpdf 11.3.0 with `--empty --pages` took 14.24 s and 415,420 KiB peak child
  RSS. Both outputs passed qpdf syntax and page count checks. These are
  measurements for this corpus and comparator version.
- **Tiered CI (S12)**: four levels per `docs/planning/06-quality-ci.md`.
  PR (`pr.yml`): the documents gate, typecheck and workflow audit always
  run. Each functional suite examines accumulated changes since its own
  last fully certified ancestor SHA. Core/tools changes add the
  Rust suite + fixtures + pdf-parity (qpdf oracle from the toolbox image);
  core/bindings changes add every Tier-1
  consumer (TS bun suite, Python stdlib suite, plain-Node zero-dep smoke,
  worker-parity with PHP in the toolbox) + the preview suite. The preview
  suite builds the toolbox before its projection tests. A docs-only follow-up
  inherits coverage only when the surface has stayed unchanged since the
  retained ancestor. Failed or cancelled runs never advance that base. A
  missing or expired record selects the functional suite. The always-on
  aggregator records exact-candidate and inherited evidence in an immutable
  artifact after the required jobs succeed. New runs use the SHA-256-checked,
  bounded `yampdf-certification-v3-<attempt>` representation (2 MiB encoded,
  1 MiB shared string dictionary, 64 MiB reconstructed output); historical v1 JSON
  remains capped at 16 MiB. Selectors and release verification continue to read
  v1 and v2 artifacts. Combined merge history avoids counting already-certified
  parent changes twice, and exact retained-to-candidate tree deltas detect any
  rollback to another parent. Delendai proposal reviews and
  release validation track their own evidence. The workflow audit runs a
  cancelled-functional-then-docs fixture to verify that untested changes
  still require the relevant suites. Nightly
  (`nightly.yml`, cron): declared Tier-1 runtime matrix (bun/node/python/php
  on linux-x64 only), full parity battery, slim-TAR package + clean-install
  smoke, comparable bench record retained as artifacts. Release
  (`release.yml`): workflow_dispatch ONLY (human decision), version
  consistency check, full gate + parity battery + TAR + SHA256SUMS + license
  inventory + install smoke. The separate [npm publisher](../.github/workflows/publish-npm.yml)
  validates the protected promotion and publishes the exact certified archive
  through npm trusted publishing. The [distribution guide](distribution.md)
  describes each registry workflow and its authorization requirements. The
  [release ledger](../releases/state.json) records verified publication receipts.
  The workflow audit (`bun tools/scripts/ci/workflows.script.ts`) also runs in
  the PR gate.

The image-led report template declares its own lossy policy at quality 98.
The library default remains lossless. On WSL with the pinned Chrome 158
engine, the report measured 1,055,782 bytes without optimization and 371,990
bytes with its declared policy, below the 625,000-byte budget. Poppler's
independent image extraction measured 49.41 dB and 49.10 dB against the
unoptimized PDF for the two embedded images, both still 720 by 480 pixels.
The Preview test checks whole-file shrinkage and the same three A4 pages.

### Image-policy and source-fidelity evidence

The focused canonical Report case in
`bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'report template policy preserves fidelity' --bail`
emits a `preview-image-report` JSON line so the whole-file budget and the
separate viewer samples can be checked from one run. On the same WSL2 Linux
x64 host and pinned Chrome 158 engine, it measured 1,055,782 bytes with
optimization disabled and 371,990 bytes with the Report template's explicit
`lossy` quality 98 policy, under the 625,000-byte limit. The final document
had three 209.889 x 297.011 mm pages. The Report PDF embeds its two referenced
720 x 480 pixel WebP images. Its media archive also contains a third 720 x
480 image; the performance case renders all three as a separate sequential
batch at 720 x 480 pt and compares the source image to the final PDF.js page
canvas at 960 x 640 pixels. That distinct source-to-canvas sample measured
40.08, 34.38 and 40.29 dB respectively. The browser comparison gate remains
32 dB. The embedded-XObject comparison above uses independent image extraction.

The native optimizer's independent 2400 x 1600 synthetic RGB test measured a
Flate-PDF reduction from 9,917,949 to 2,210,096 bytes, retained exactly 2400 x
1600 embedded pixels, and decoded the output JPEG independently at 46.89 dB.
This is a native optimizer fixture, separate from the Report template. The
S2 worker fixture independently rendered a deterministic 720 x 480 opaque PNG
(2,060 encoded bytes) onto a 720 x 480 pt page. Its 1,036,800 decoded RGB
bytes matched the unique final PDF image exactly; the source density is 72
pixels per inch, with no upscaling or inferred resampling. The source and
embedded pixel digest, placement, and ordered batch ordinal were recorded by
the opt-in worker metadata; ordinary worker output remained byte-identical.

Policy is explicit at both boundaries. An omitted library policy resolves to
`lossless`; focused native tests prove it matches the lossless path, does not
lossily re-encode a unique image, and deduplicates identical image streams
only when the whole PDF becomes smaller. Preview's document default is also
`lossless`; the Report template intentionally overrides it to `lossy` quality
98.

The verified shared corpus contains three PDFs (62,967; 61,801; and 62,434
bytes), a 526-byte QR/EAN PNG and a 101-byte transparent RGBA PNG. Its five
native tests passed: the PDFs cover PDF 1.4/1.7, Flate/DCT/ASCII85 filters,
DeviceRGB/Gray/CMYK, hard and soft masks, and a real ICC v4 RGB profile. The
suite preserved an unsafe high-contrast QR/EAN image byte-for-byte; its
accepted synthetic ICC-image rewrite measured RGB RMSE 1.479 and reduced its
whole PDF from 204,830 to 132,623 bytes while retaining the profile, masks and
dimensions. `bun tools/scripts/fixtures/image-corpus.script.ts --verify`
regenerates and verifies these canonical fixtures before the native test.

The full performance and design suites also cover publication, responsive
layout and error preservation.

### Rust core test profile

The PR workflow runs every Rust core test target with the optimized
`ci-test` profile and one test thread. The profile inherits `release` and
disables link-time optimization for the test executables. Engine status,
shared contract fixtures and qpdf parity still exercise release-profile
artifacts. Packaging and registry candidate workflows build those artifacts
with the Thin LTO release profile.

```text
cargo test --locked --profile ci-test --manifest-path product/yampdf/core/Cargo.toml -- --test-threads=1
```

### Optional certification and approval memory

The local Linux x64 signing profile uses 160,000 regular fixture PDFs
(96,960,000 input bytes) and two distinct synthetic authorities. The worker
merges the 160,000 pages, certifies the exact merged bytes, appends the approval
revision, then checks trusted signer identities and byte-range coverage.
Independent qpdf validation checks the final page count and structure.

Holding only the provisional signature object's cross-reference offset
releases that parsed document before the final structural and cryptographic
checks. For these fixtures, cumulative worker `VmHWM` after certification
fell from 2,401,972 to 1,610,856 KiB. After approval it fell from 2,496,556 to
1,628,772 KiB. The certified output was 69,091,577 bytes and the approved
output was 69,124,708 bytes. The exact predecessor bytes remained prefixes of
each signed revision.

The opt-in test is
`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec extracted_signing_archive_worker_handles_160000_regular_pdfs -- --exact --ignored --nocapture`.
Set `YAMPDF_SIGNING_TEST_WORKER` to the optional signing worker. The recorded
memory values are high-water marks for this process and fixture, with exact
input and output sizing independent of the host's available memory.

### Certification and approval of editable file merges

The optional signing worker accepts supported unsigned text forms from the
file-merge pipeline. It keeps the original field, widget, appearance and link
references and appends the two signature fields in the certification revision.
The approval revision adds only the second signature. The focused worker
test checks both predecessor byte prefixes, original page and field objects,
appearance streams, links and both trusted synthetic signer fingerprints.

The Linux x86-64 profile used the largest declared native file-merge workload.
It placed 200,000 distinct inputs and independently checked every page, link
and editable text field before signing. The published v0.29.0 merge worker ran
in the one-CPU toolbox. Certification, approval and verification used the
optimized optional Linux worker in separate fresh WSL2 processes with synthetic
certificates. Signing timings run from request dispatch to receipt of the
response and reflect local host load. Fixture generation, qpdf checks and
prefix comparisons occur outside that interval.

| Phase | Wall time | Worker peak RSS | Output bytes |
| --- | ---: | ---: | ---: |
| File merge | 48.394 s | 96,052 KiB | 207,023,425 |
| Certification | 120.801 s | 5,311,120 KiB | 209,298,312 |
| Approval | 20.798 s | 5,488,672 KiB | 209,331,450 |
| Signature verification | 8.276 s | 4,700,584 KiB | — |

The final PDF stays within the 256 MiB verification budget. The verification
process checks both trusted fingerprints and each revision's ByteRange, and
qpdf independently counts 200,000 pages in the approved file. Both incremental
prefix comparisons cover every byte of the preceding revision.

A follow-up used the same retained input
(SHA-256 `e48f5a04e47c4e4b80ba8127143c086d1f78067f3fdc12682e8cdc7bf8c21aeb`)
for two baseline runs and two optimized runs on WSL2. The optimized worker
keeps only checked byte ranges and the bounded CMS envelopes from the parsed
document and releases the object graph before CMS verification.

| Phase | Baseline peak RSS | Optimized peak RSS |
| --- | ---: | ---: |
| Certification | 5,255,728–5,422,616 KiB | 5,293,612–5,342,856 KiB |
| Approval | 5,269,956–5,341,932 KiB | 5,283,516–5,427,400 KiB |
| Signature verification | 4,698,480–4,700,092 KiB | 4,401,844–4,403,140 KiB |

Verification used about 290 MiB less peak RSS in both runs. The certification
and approval peaks varied across runs. Verification took 8.896–19.306 s in
the baseline and 12.990–23.134 s with the change under variable host load.
Each run independently confirmed the same page count, signed revision coverage,
trusted synthetic signer fingerprints and original byte prefixes.

Prepare the pinned toolbox and fetch the annotated v0.29.0 Git tag. From the
repository root, use a fresh output directory and perform the same profile.

```bash
merge_dir="$PWD/.cache/yampdf/editable-merge-profile"
signing_target="$PWD/.cache/yampdf/editable-signing-target"
bun tools/scripts/benchmark/run.script.ts --profile=stress --release=v0.29.0 \
  --workload=merge-200000-distinct-file --output="$merge_dir" \
  --expected-corpus-sha256=8a765a9af7746d48744177ba2740b91252db7c3946b9cbffe59a45c97ae40b8a
cargo build --release --locked --manifest-path product/yampdf/core/Cargo.toml \
  --target-dir "$signing_target" --features pdf-signatures --bin yampdf-worker
YAMPDF_SIGNING_TEST_EDITABLE_MERGE="$merge_dir/output/merged.pdf" \
YAMPDF_SIGNING_TEST_EDITABLE_PAGES=200000 \
YAMPDF_SIGNING_TEST_WORKER="$signing_target/release/yampdf-worker" \
cargo test --release --locked --manifest-path product/yampdf/core/Cargo.toml \
  --target-dir "$signing_target" --features pdf-signatures --test worker_signing_spec \
  profile_signing_retained_editable_merge -- --exact --ignored --nocapture
```

## Native platform evidence

The PDF-only worker contract passed on Linux ARM64, macOS ARM64 and Windows
x64 at `4209a02eff1e7c0acff9a649b5a037fc57fa8350`. The test uses an isolated
scratch path and checks that the worker reports the canonical destination
for the saved PDF. Each matrix job passed the exact contract test and the
managed-engine lock tests. The same workflow's Preview job failed separately.
[Hosted worker matrix](https://github.com/CartagoGit/yampdf/actions/runs/49019369078)

The native consumer workflow passed at
`d31435e4d094b21565509600d7143ed7920d4c7f` on Linux x64 and ARM64, macOS x64
and ARM64, and the Windows x64 sandboxed managed-browser job.
[Hosted native consumer matrix](https://github.com/CartagoGit/yampdf/actions/runs/49024422818)

## Rust dependency verification

Run the inverse dependency tree against the product manifest and its committed
lockfile when reviewing a dependency update. For `serde_json`, run
`cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json`.
Check each reported version and its dependents, including build dependencies.
Record the audited Git commit with the output so the evidence can be reproduced
after a proposal moves between lifecycle folders.

## Browser and binding test isolation

The TypeScript binding suite checks engine ownership through the operating
system. When other worktrees use Chromium on the same host, run the suite in
the canonical toolbox with networking disabled and a private process namespace.
From a Linux x64 source checkout with installed workspace dependencies, build
the release worker and native library with
`cargo build --locked --release --manifest-path product/yampdf/core/Cargo.toml`.
Provision and verify the managed browser with `bun run fetch-engine` and
`bun run fetch-engine verify`. In the container, point `YAMPDF_WORKER`,
`YAMPDF_NATIVE` and `YAMPDF_CHROME` to those verified files.

```bash
bun run toolbox run --offline env \
  YAMPDF_WORKER=/work/product/yampdf/core/target/release/yampdf-worker \
  YAMPDF_NATIVE=/work/product/yampdf/core/target/release/libyampdf.so \
  YAMPDF_CHROME=/work/.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell \
  YAMPDF_SASS_COMPILER=/usr/local/bin/sass YAMPDF_NO_SANDBOX=1 \
  bun test product/yampdf/bindings/ts --bail
```

For a worktree with dependencies linked to a separate checkout, bind both
directories at their original paths in the same toolbox image. Record the
checkout, toolbox, worker and browser in the receipt.

Run `bun test apps/preview/tests/*.spec.ts --bail` on the host with the managed
browser and its verified release receipt. The file-based PHP examples use
the host Docker client and daemon to launch the toolbox. Run
`bun tools/scripts/bindings/test-bindings.script.ts` separately for the Python
and PHP contract suites and the shared TypeScript, Python and PHP merge proof,
which compares byte and path results against the worker's PDF geometry.

## Deferred honestly (not claimed)

- **Visual regression baselines**: needs a calibrated fixed-DPI pipeline and
  human review; no auto-updated snapshots. Until then geometry + structure
  oracles only.
- **PHP in GitHub CI**: the toolbox image is not published to any registry;
  every job that consumes it — PHP legs, worker-parity AND the qpdf-oracle
  gates (fixtures, pdf-parity, planner-parity, parity bench) — builds it
  first (`bun run toolbox build`, one small reusable image — no
  docker-in-docker). The workflow audit checks this PER JOB, so a job can
  never silently rely on another job's image. Local pre-publish gate also runs
  `bun tools/scripts/bindings/test-bindings.script.ts`.
- **Security scanning** (scheduled dependency/container advisories beyond
  Dependabot version updates).
- **Phase-2 engine updater** (auto/latest-compatible, signed metadata/TUF):
  phase 1 is a verified fixed pin; see docs/engine-management.md.
- **Registry rollout**: the [distribution guide](distribution.md) tracks
  candidate preparation and owner authorization by registry. Check the
  [release ledger](../releases/state.json) for verified registry publications.
- **Full TAR with bundled engine**: Chrome for Testing redistribution
  license review pending (docs/packaging.md).

## Rules

- Do not declare a test passed without running it (Definition of Done).
- A target without evidence remains experimental.
- Dimension target ≤0.2 mm provisional: engine quantization measured
  (Chrome A4 = 210.23 mm, label = 100.161×50.123 mm); compose fit tolerance
  0.3 mm absorbs rounding, NEVER scales content.
- No benchmark validated as a guarantee; numbers are evidence on the
  described machine (S8-RESULTS).

### Governance evidence and review

Use the evidence export to inspect `origin/develop`, committed work refs and
DelendAI unit totals. Pass an existing CI certification artifact to include its
candidate SHA and the recorded SHA for each covered surface.

```bash
bun tools/scripts/governance/evidence-export.script.ts
bun tools/scripts/governance/evidence-export.script.ts --certification=path/to/yampdf-certification.json
bun tools/scripts/governance/proposal-reconcile.script.ts
bun tools/scripts/governance/proposal-reconcile.script.ts --proposal=c-42f43d79
```

A missing, invalid or stale input appears in `issues`. An unavailable unit count
has no measured value. Git work refs identify commit tips. DelendAI unit totals describe live
ownership and status. Use `--fixture` with either command
to inspect the JSON format using deterministic synthetic data.

The reconciliation report considers exact first-parent merges with accepted
implementation ledger evidence and scoped file changes. Its `confidence` field
describes merge and file attribution. An implementation advisory requires scoped changes beyond release metadata
and version-only manifest edits. For a release
preparation slice, an advisory can point to generated artifacts in its declared
scope. Registry publication requires its own receipt.

Keep the review queue and any lifecycle action in DelendAI. An advisory offers
a manual `nextAction.argv`. DelendAI checks the current state and may require a
live work unit to finish first. The reports operate read-only.

### In-memory merge and Preview publication

The shared image corpus drives both native graph measurements and real
browser publication checks. The browser first loaded one verified 62,967-byte
corpus PDF, then exercised two (the same file twice), eight and thirty-two
ordered inputs, three samples each. Every export matched the session PDF and
SHA-256, with the expected page count and a visible first canvas.

| Inputs | Peak client payload | Estimated peak retained graph | Median submit to first published canvas |
|---:|---:|---:|---:|
| 2 | 167,936 bytes | 146,980 bytes | 215 ms |
| 8 | 671,690 bytes | 586,384 bytes | 297 ms |
| 32 | 2,686,706 bytes | 2,344,000 bytes | 481 ms |

Measured on WSL2 Linux x64 with pinned Chromium 158.0.8127.107, Bun 1.4.3
and the native release worker. The maximum measured UI heartbeat gap was
189 ms. The timing starts at submit and excludes previous intake and manually
repeated selection. Graph values use fixed core accounting weights. Operating
system RSS and other corpora require separate measurements.

Run `bun tools/scripts/fixtures/image-corpus.script.ts --verify` to regenerate
the reference files and `bun test apps/preview/tests/merge-performance.spec.ts --bail`
to repeat the browser measurement. Native boundary accounting uses the exact
schema limits in `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --lib pdf::pdf_service`.

### File-backed local Preview merge

Preview's local file lane uses the deterministic rich PDF corpus shared with
the [native file-backed stress benchmark](../tools/scripts/benchmark/README.md).
The browser selected real disk files in batches of at most 5,000, maintained
order across selections and displayed at most 50 queue rows. Neither measured
case invoked `File.arrayBuffer()` during selection or merge. Each published
PDF retained its exact page count, input digest, output digest, HEAD and
206 range identity and browser download. The exported PDF was streamed into
a retained evidence file for independent verification.

Measured on Linux x64 (WSL2 kernel 6.18.58.1), with 10 logical CPUs and
16,772,186,112 bytes of RAM, Bun 1.4.5, Rust 1.99.0, and managed Chromium
158.0.8127.107. The optimized local core 0.13.1 worker built from
`47d4eee700522bcb5ae6d77385f31de0d298d9be` had SHA-256
`a59f0a2e9ddf81ba3ae3bf72d24c64cad7b56749dcb3c9c5eac2742674561290`.
The Chromium binary had SHA-256
`b47c4d3973e01c41a2cd72b36e44c9140c364fa44739e6cc59faea3c3e769614`.

| Distinct inputs | 1,000 | 150,000 |
| --- | ---: | ---: |
| Framed upload bytes | 1,315,754 | 197,362,504 |
| Output bytes | 987,998 | 154,485,925 |
| Real browser selection | 0.638 s | 80.568 s |
| Client preparation | 0.013 s | 2.180 s |
| Upload and private staging | 0.369 s | 57.624 s |
| Worker provisioning and identity hashing | 0.024 s | 0.021 s |
| Native worker call | 0.094 s | 10.513 s |
| Input cleanup | 0.012 s | 2.574 s |
| Output publication hashing | 0.008 s | 0.429 s |
| Request to response headers | 0.576 s | 94.789 s |
| Response headers to first published canvas | 0.362 s | 26.819 s |
| Submit to first published canvas | 0.951 s | 123.787 s |
| Largest observed UI heartbeat gap | 0.051 s | 2.317 s |
| Sampled browser process-tree RSS | 707,686,400 bytes | 4,032,749,568 bytes |
| Sampled Preview and worker process-tree RSS | 233,295,872 bytes | 554,889,216 bytes |
| Logical concurrent staged inputs and output | 2,299,748 bytes | 351,248,425 bytes |
| Sampled shared filesystem usage increase | 2,920,448 bytes | 991,776,768 bytes |

These are single observations of the stated corpus, hardware and worker.
Process-tree RSS samples sum resident pages for owned processes at 250 ms
intervals, including shared pages. Filesystem samples cover the shared host
filesystem and may include other activity. The 150,000-file sample coincided
with other project activity during setup and selection. Its combined upload
and staging duration reflects concurrent streaming and disk writes. Browser
request-to-headers latency includes additional transport work.

The 150,000-entry selection fits within the existing 201,326,592-byte request
ceiling with 3,964,088 bytes remaining. The resulting 154,485,925-byte PDF was
verified by qpdf 11.3.0 for its page count and by pypdf 7.3.1 for every ordered
page's media and crop boxes, rotation, marker drawing operations, self-link,
editable text field registration, value, and widget appearance. The pinned
network-disabled toolbox image
`sha256:35210f3cdbd0fa851e30eab283ca693dccd11374fe641b9f36bb4eddd1be2838`
completed its 150,000-page oracle in 108.144 s. The 1,000-page sample additionally
used qpdf syntax verification and Poppler text extraction. The output SHA-256
values were `d9cd3b48ca56de1e51961c07f7ffdd8e2a482742008024cf7643ce8d132e0cc7`
and `85767c2ce15214b0667d58d61f2c5953e3f2d800de372115adef09335a8db718`,
respectively. The 150,000-source framed SHA-256
`dbdd5ca6fad3941cff1175ae63c1d80a4f0c42b8491ab18937d510e807fb0f87`
and ordered corpus SHA-256
`d997aca9c168f7eb95f37fe96a7d7a503803c8f91dc2b67bf5d5a8bdb994e947`
were identical after the shared fixture extraction.

The observed browser RSS and heartbeat gap quantify the remaining cost of a
very large selection and PDF.js publication. Capacity depends on the selected
files' sizes, host resources and the unchanged transport ceiling. The
[independent native stress certification](delendai/proposals/done/feats/f-6b87c664-certify-the-declared-file-backed-pdf-merge-stress-workloads.md)
records its separate native file workloads and resource policy.

With the optimized worker, pinned engine, existing toolbox and shared image
corpus prepared, the normal benchmark and opt-in large measurement run as
follows.

```bash
bun test apps/preview/tests/merge-performance.spec.ts --bail
YAMPDF_PREVIEW_FILE_MERGE_STRESS=1 \
  bun test apps/preview/tests/merge-performance.spec.ts --bail \
  --test-name-pattern '150000 distinct ordered'
```

Each run retains `summary.json`, ordered expectations and the exact downloaded
PDF under `.cache/yampdf/benchmarks/`. Set `YAMPDF_PREVIEW_MERGE_EVIDENCE_DIR`
to preserve the evidence in a separate directory. Generated source files and
server-owned publication staging are removed after the run.

### Paired local Preview queue and Blob preparation measurement

The synchronous preparation from `13dc52ebb` was compared with the queue
validation and 2,048-file Blob assembly batches in proposal `v-c2c635eb` S2.
The original queue validator and synchronous Blob path were restored for the
baseline in the owned worktree, while both runs used the same updated
measurement harness. Each used the same deterministic physical files, pinned
Chromium 158.0.8127.107 (binary SHA-256
`b47c4d3973e01c41a2cd72b36e44c9140c364fa44739e6cc59faea3c3e769614`),
Bun 1.4.5, WSL2 Linux x64 and identical pinned worker bytes SHA-256
`45c2ff8d59778efcfed09d747fe9f297a8de82b8f5f0f38bc875592b440c25ed`.
The checkout core manifest was 0.14.0. The worker predates the release version
bump and does not expose an independently queryable package version; its exact
binary digest is the identity for the paired comparison. The historical sample
above uses a different worker digest.

| Local Preview measurement (seconds) | 1,000 synchronous | 1,000 batched | 150,000 synchronous | 150,000 batched |
| --- | ---: | ---: | ---: | ---: |
| Physical intake including CDP | 0.820 | 0.733 | 123.019 | 115.258 |
| CDP set-file-input command elapsed | 0.708 | 0.628 | 118.854 | 111.322 |
| Browser change event to queue DOM ready | 0.301 | 0.317 | 65.912 | 63.754 |
| Client preparation | 0.034 | 0.018 | 2.946 | 2.499 |
| Largest UI heartbeat gap | 0.071 | 0.051 | 3.153 | 0.091 |
| Upload and private staging | 0.295 | 0.407 | 71.926 | 79.043 |
| Native worker call | 0.258 | 0.106 | 12.346 | 38.786 |
| Request to response headers | 0.851 | 0.660 | 127.127 | 168.203 |
| PDF.js document open | 0.350 | 0.146 | 10.423 | 9.069 |
| Document open to first published canvas | 0.723 | 0.220 | 21.496 | 21.916 |
| Headers to first published canvas | 1.194 | 0.402 | 31.928 | 30.993 |
| Submit to first published canvas | 2.078 | 1.080 | 162.001 | 201.696 |

The CDP command elapsed and browser change-to-DOM measurements overlap, and
must not be added. The latter includes browser FileList conversion, model
processing and DOM updates. Separate instrumentation of those phases would be
needed to attribute the small observed intake difference. The batched Blob
assembly lowered the large-case observed client preparation by 15.2% and the
largest heartbeat gap by 97.1%. It preserves the same framed standard Blob and
allows cancellation at browser task yields between chunks. The native worker
call and server timing varied considerably on this shared host; these are
single observations, with no demonstrated end-to-end speedup or first-canvas
optimization.

| 150,000-file browser process tree sampled peak RSS (bytes) | Synchronous | Batched |
| --- | ---: | ---: |
| Overall | 3,976,781,824 | 3,778,613,248 |
| Intake | 2,052,149,248 | 2,069,049,344 |
| Client preparation | 3,841,613,824 | 3,759,902,720 |
| Upload and merge | 3,976,781,824 | 3,736,178,688 |
| Range viewer | 3,780,464,640 | 3,778,613,248 |
| Export | 3,648,696,320 | 3,678,420,992 |

Phase tags follow browser state observed through CDP polling and therefore
approximate the transitions. The 250 ms process-tree samples include shared
resident pages and can miss shorter peaks. Overall sampled browser RSS was
5.0% lower in the batched case. The receipts also retain sampled server and
worker RSS and shared filesystem deltas.

Both 150,000-file cases issued exactly 295 validated HTTP 206 responses,
with Resource Timing recording 154,485,925 actual response body bytes and
154,574,425 transfer bytes through first canvas; all response body bytes were
already completed at document open. Both 1,000-file cases issued two ranges
and 987,998 response body bytes. The browser continues to use strict range
identity validation and disables PDF.js streaming and automatic prefetch.
The 150,000-page demand pattern is explained by the retained PDF structure and
pinned PDF.js 6.5.438 implementation. The PDF has one flat `/Pages` root with
150,000 direct `/Kids` refs and catalog `/AcroForm /Fields` with 150,000 refs.
PDF.js `Catalog.getPageDict` starts fetches for every direct top-level kid as
`initDocument` checks the first and last pages; the page annotation parser also
waits for the global `fieldObjects` collection, which walks the AcroForm fields.
The document-open and raster phases therefore warrant independent native
page-tree and form analysis. Chunk geometry and annotation behavior were
retained to preserve exact identity and visible form appearance.

All four independent oracles passed with complete ordered page, geometry,
marker, link and editable field checks. Both 150,000-file inputs matched the
historical SHA-256 ordered corpus and framed digest stated above; both exported
exactly the historical PDF SHA-256 `85767c2ce15214b0667d58d61f2c5953e3f2d800de372115adef09335a8db718`.
Both 1,000-file exports matched the historical 987,998-byte PDF SHA-256
`d9cd3b48ca56de1e51961c07f7ffdd8e2a482742008024cf7643ce8d132e0cc7`.
The four receipts, ordered expectations and exact downloaded PDFs are retained
in `.cache/yampdf/checkpoints/v-c2c635eb-S2/{synchronous,chunked}/`, including
individual request ranges, actual transfer sizes, document-open marks and
phase-tagged RSS. The same normal and opt-in benchmark commands above generate
comparable evidence.

### Bounded small-file staging measurement

Proposal `v-c2c635eb` S1 compared serial staging with bounded exclusive writes
for files up to 64 KiB. The selected width is 32 writes (at most 2 MiB of
owned small-file buffers); larger files retain the streaming path. The direct
measurement passed one `Request` backed by the same locally materialized
197,362,504-byte framed corpus to `mergeLocalFiles` in each run, exercising
private input staging, worker execution, input cleanup and output hashing.
It excluded Chromium selection, HTTP upload and viewer work. The frame file's
SHA-256 was checked before every measurement and the output identity after
worker completion. All nine runs used the pinned worker digest above and
produced the exact 150,000-page, 154,485,925-byte PDF with the same framed and
output SHA-256 values as the paired browser measurements. Baseline and width-32
measurements were ordered A-B-B-A before additional width comparisons.

| Direct staging width | Upload and staging observations (s) | Entire service call observations (s) | Sampled Bun process RSS (bytes) |
| --- | --- | --- | --- |
| Serial baseline | 47.881, 40.769 | 65.382, 108.087 | 185,548,800; 162,131,968 |
| 8 | 10.138, 10.521 | 57.961, 28.346 | 191,954,944; 162,476,032 |
| 16 | 7.654, 15.298 | 25.359, 56.421 | 190,476,288; 193,265,664 |
| 32 | 7.065, 6.814, 9.010 | 51.188, 26.081, 51.489 | 180,457,472; 169,885,696; 167,559,168 |

Across these samples width 32 produced consistently shorter staging than the
serial baseline, with the highest width-32 staging time 9.010 s compared with
40.769 s for the fastest serial sample. The lower widths also improved staging, with the two width-16 samples showing
particularly large variation. The
250 ms RSS samples here measure only the direct Bun service process, excluding
the native worker; they are not comparable to the browser benchmark's
process-tree peaks. Receipts capture host load, available memory, filesystem
free space and dirty/cached pages at admission, upload completion and return.
The host load and native worker duration varied substantially, so these
observations establish the staging improvement without implying a general
end-to-end acceleration.

The full browser S1 qualification retained synchronous client preparation to
isolate server staging. Its exact-worker 1,000-file baseline and candidate
staging observations were 0.339 s and 0.172 s, respectively, and both
independent oracles verified all 1,000 pages. Against the 150,000-file
synchronous-client baseline above, observed staging fell from 71.926 s to
57.907 s, but submit-to-first-canvas rose from 162.001 s to 184.184 s and the
native worker call varied from 12.346 s to 56.625 s. The browser and Preview
plus worker sampled tree RSS peaks were 4,034,379,776 bytes and 699,334,656 bytes
in the S1 candidate. The complete independent oracle verified each of the
150,000 output pages, including geometry, order, links and forms. The export
hash was unchanged. These full browser observations do not establish an
end-to-end improvement. The separate direct measurements support retaining the
bounded staging implementation.

The focused merge-session and PDF-range suite passed 16 tests (237 assertions),
including interrupted, stale and failed writes with deterministic cleanup. The
normal performance suite passed two tests (208 assertions) with the opt-in case
skipped, and the separate 150,000-file browser stress passed (36 assertions).
`bun run typecheck` and `bun run validate` both passed.

The browser receipts, independent oracles, nine direct receipts, direct harness
and host measurements are retained under
`.cache/yampdf/checkpoints/release-0.35.0/s1-*`. The exact matched synchronous
baseline receipts are also retained there as `s1-s2-comparable-baseline-*`.

### Bounded Pages tree and actual reader locality

Proposal `v-1ce5b491` S2 compared the original flat Pages tree worker with the
bounded fanout-128 worker on the same Preview source (`8d7359352`), staged
upload implementation and batched client preparation. Each variant submitted
real physical files through the browser picker and exact range publication.
The baseline worker digest was `45c2ff8d59778efcfed09d747fe9f297a8de82b8f5f0f38bc875592b440c25ed`;
the bounded worker digest was `30bcf9925ca8afab607bd0dcec0abc3a6ba8cb990fc8505a84f94c7248641626`
from native source `99113c31df294c853a7540e8424ebe60881ff3ac`. Both were local
binaries, using the same pinned Chromium 158.0.8127.107, PDF.js 6.5.438, Bun
1.4.5, WSL2 Linux x64 and independent toolbox described above. The observed
browser resource timing separates completed response bytes before document open
from cumulative bytes at first canvas and at a real viewer jump to page 900
or 135,000. The receipt includes requested byte intervals and response header
intervals, along with full canvas RGBA hashes measured after the respective
canvas timing observation.

| Reader measurement | 1,000 flat | 1,000 bounded | 150,000 flat | 150,000 bounded |
| --- | ---: | ---: | ---: | ---: |
| Output bytes | 987,998 | 991,456 | 154,485,925 | 155,349,069 |
| Tree depth / maximum fanout | 1 / 1,000 | 3 / 128 | 1 / 150,000 | 3 / 128 |
| Completed ranges at document open | 2 | 2 | 295 | 58 |
| Response body bytes at document open | 987,998 | 991,456 | 154,485,925 | 30,044,237 |
| Completed ranges at first canvas | 2 | 2 | 295 | 297 |
| Response body bytes at first canvas | 987,998 | 991,456 | 154,485,925 | 155,349,069 |
| Transfer bytes at first canvas | 988,598 | 992,056 | 154,574,425 | 155,438,169 |
| Document open (s) | 0.392 | 0.204 | 8.558 | 1.100 |
| Open to first canvas (s) | 0.545 | 0.551 | 19.529 | 39.423 |
| Headers to first canvas (s) | 1.023 | 0.803 | 28.096 | 40.529 |
| Submit to first canvas (s) | 1.564 | 1.278 | 164.476 | 217.142 |
| Deep page jump to actual canvas (s) | 0.268 | 0.071 | 0.119 | 0.088 |
| Additional response bytes during jump | 0 | 0 | 0 | 0 |
| Mounted sheets / canvases at deep jump | 7 / 1 | 7 / 1 | 7 / 1 | 7 / 1 |
| Upload and private staging (s) | 0.146 | 0.197 | 66.254 | 100.340 |
| Native worker invocation (s) | 0.144 | 0.106 | 12.234 | 15.167 |

The 150,000-page bounded tree reduced response body bytes before document open
by 80.6% and the observed open time by 87.1%, with a 0.56% increase in output
size. This establishes reader locality during document open. In both rich
corpora PDF.js then needed the complete file through the first annotated
canvas. In the 150,000-page bounded case 239 more ranges and 125,304,832 body
bytes completed after document open. The pinned PDF.js annotation parser
waits for its global AcroForm `fieldObjects` collection, which walks all
150,000 registered fields. The bound on page-tree fanout limits the initial
page traversal while the global form graph remains. Initial visible-canvas
latency was higher in this bounded run. These single observations took place
on a shared host with changing filesystem, CPU and memory load. During the
bounded run, separately observed host load rose from 8.33 at physical picker
to 33.70 during staging, with available memory falling to about 2.3 GiB; it
recovered before export. The staging and native call durations also varied.
The measurements support retaining the page tree for document-open locality,
without an established first-canvas or end-to-end speedup. Any later page
window projection must preserve the exported publication and the actual
widget appearances and inherited resources, with evidence of visual fidelity.

| 150,000-file sampled process-tree RSS (bytes) | Flat | Bounded |
| --- | ---: | ---: |
| Browser overall | 3,714,076,672 | 3,738,791,936 |
| Browser intake | 1,991,868,416 | 2,058,792,960 |
| Browser client preparation | 3,681,927,168 | 3,738,791,936 |
| Browser upload and merge | 3,613,814,784 | 3,716,059,136 |
| Browser range viewer | 3,714,076,672 | 3,086,077,952 |
| Browser export | 3,603,619,840 | 3,104,448,512 |
| Preview and worker overall | 399,347,712 | 400,855,040 |

The measured range-viewer browser peak was 16.9% lower, while overall browser
peak RSS was slightly higher. RSS is sampled every 250 ms, sums owned process
resident pages including shared pages, and is tagged with the approximate
observed phase. Neither large deep jump lasted long enough to obtain a separate
250 ms RSS sample. The exact strict 206 responses and bounded visible canvas
count were maintained. Both large output PDFs matched their independently
verified native-worker SHA-256 values, flat
`85767c2ce15214b0667d58d61f2c5953e3f2d800de372115adef09335a8db718` and bounded
`b5ef1082ed7264a4323aa9a70a75a2871c6b66eabf89bcda196851ca191d612c`. The 1,000
page output hashes were `d9cd3b48ca56de1e51961c07f7ffdd8e2a482742008024cf7643ce8d132e0cc7`
and `42a1b65c9e8c4f312bee21568aae463f6bdc4d82eed7278ce879e2e1317b0f04`.
The same ordered fixture/framing digests were preserved within each pair.
All four independent oracles verified every ordered page, its geometry,
rotation, content markers, links, registered field values and widget
appearance streams, as well as recursive page-tree counts and parent links.
The 1,000-page cases used qpdf `--check` and Poppler text extraction with pypdf.
The 150,000-page cases used qpdf page count and complete pypdf content-stream
and structural verification. The separate native S1 attempts at large full
qpdf validation and Poppler rasterization failed within their resource caps
(exit 137 and timeout, respectively); no such full large validation is claimed.

Actual full RGBA browser canvas digests matched between flat and bounded
output on page 1 in both corpora (136 × 293 pixels,
`940d1fcb80772d9e3f2ad4614571f413c15c8640e97bceb20f6ff2878fdbc560`), page
900 (242 × 154 pixels,
`6b5360276bbc24b07ca4fe7579344b1e8b73f8fa7f02934d24977b5d61b8d3c9`), and page
135,000 (242 × 154 pixels,
`4811fcd88365981b383fe9ebe2808a8cd893fb5482bf366edfd08a6ae354076a`). These
were nonblank canvases rendered from the actual range publications after
operating the viewer's page-jump control. The complete receipts, exported PDFs,
ordered expectations, oracle outputs and gate logs are retained in
`.cache/yampdf/checkpoints/release-0.35.0/v-1ce5b491-S2/{flat,balanced}/`.

### Explicit above-cap local Preview merge

Proposal `f-aa63255c` S2 qualified the actual advanced upload path at the
existing native maximum of 200,000 input files. The local queue retains ordered
File references and accepts the shared native aggregate limits. A selection
whose whole framed size exceeds the normal 192 MiB body limit requires an
explicit per-dialog confirmation; smaller selections always use the existing
single request. The advanced path submits the ordered size manifest once,
then whole-file groups sequentially, bounded by 2,048 file handles and the
server's advertised per-request byte limit. The progress control advances
only after the server acknowledges the exact ordered file offset and bytes.
After a failed or cancelled group the client issues a guarded DELETE with a
separate finite cleanup signal; it does not retry an uncertain chunk. The
worker runs only on explicit final commit and returns the same immutable
publication identity contract. The status shows the measured upload/staging,
native generation and viewer timings separately from the publication's
existing total generation wall duration.

The real browser measurement used product source commit `d9ac5c79b9cfb3ef3649f4ecb91bf762db3396f4`,
measurement commit `9bf86083f63f4f0bea16b49bfcae1abba62ddabb`, the shared
`merge-200000-distinct-file` rich corpus and bounded Pages tree worker SHA-256
`30bcf9925ca8afab607bd0dcec0abc3a6ba8cb990fc8505a84f94c7248641626`.
The pinned Chromium, Bun, WSL2 host and independent toolbox were those in the
paired measurements above. The browser selected 200,000 distinct physical
files in batches of at most 5,000, kept the queue paginated, explicitly enabled
the advanced option, and performed no eager `File.arrayBuffer()` calls. The
actual input digest, including ordered framing, was
`288c0d6f316ac73a13c3aecb031dc2f4f48124656e82a9f7f4f808a07010c944`;
the ordered corpus digest was
`8a765a9af7746d48744177ba2740b91252db7c3946b9cbffe59a45c97ae40b8a`.

| Actual 200,000-file upload | Observation |
| --- | ---: |
| Physical and logical input bytes | 262,350,000 |
| Ordered manifest bytes | 800,004 |
| Total framed/uploaded body bytes | 263,150,004 |
| Normal request body limit | 201,326,592 |
| Bytes above the normal limit | 61,823,412 |
| HTTP requests (begin / PUT / commit) | 1 / 98 / 1 |
| Largest whole-file group body | 2,686,464 bytes |
| Exact server acknowledgements / displayed progress values | 99 / 99 |
| Final acknowledged files / bytes | 200,000 / 262,350,000 |
| Published PDF bytes / pages | 208,227,532 / 200,000 |
| Physical browser intake including CDP | 164.811 s |
| CDP set-file-input elapsed / browser change-to-DOM ready | 159.438 s / 85.929 s |
| Submit to initial manifest request | 0.024 s |
| Upload and private staging | 117.879 s |
| Native worker invocation | 44.427 s |
| Input cleanup / output digest | 3.688 s / 0.564 s |
| Initial request to final response headers | 166.606 s |
| PDF.js document open | 1.394 s |
| Headers to first canvas | 49.295 s |
| Submit to first canvas | 215.924 s |
| Largest observed UI heartbeat gap | 0.089 s |
| Requests / response bytes by document open | 77 / 39,931,084 |
| Requests / response bytes by first canvas | 398 / 208,227,532 |
| Transfer bytes by first canvas | 208,346,932 |
| Deep page 180,000 jump to actual canvas | 0.082 s |
| Additional response bytes on deep jump | 0 |
| Mounted sheets / canvases at deep jump | 7 / 1 |

The CDP command and browser change-to-DOM durations overlap. The initial
manifest preparation timing excludes later grouped Blob preparation, which
occurs within upload/staging. The sample used a shared host with changing
CPU, memory and filesystem load, including an independently running TypeScript
check and canonical integration gate during the selection/upload window.
There was no simultaneous owned large browser benchmark. These are observed
single-run costs and do not establish a general throughput or latency gain
for arbitrary batches or hosts. Although document-open locality remained
bounded, PDF.js global form processing demanded the entire output by first
canvas. A visible-page projection with verified form appearance fidelity
remains a separate measured investigation.

| 200,000-file sampled process-tree RSS (bytes) | Peak |
| --- | ---: |
| Browser overall | 4,307,664,896 |
| Browser intake | 2,532,798,464 |
| Browser initial client preparation | 2,553,335,808 |
| Browser upload and merge | 2,861,678,592 |
| Browser range viewer | 4,281,782,272 |
| Browser deep jump | 4,286,017,536 |
| Browser export | 4,307,664,896 |
| Preview and worker overall | 757,821,440 |
| Preview and worker upload and merge | 475,271,168 |
| Shared filesystem sampled usage delta | 1,025,544,192 |

The 250 ms process-tree samples include shared pages and approximate phase
boundaries. The browser interval includes the physical File handles, and the
filesystem measurement covers the shared host filesystem; the bounded data
transfer does not guarantee a small process-tree peak for every file count.
The published and downloaded PDF SHA-256 was
`759ffb873284787952e5ba1793caf655d5837c319aa80bff902e89304bf79eab`. The pinned
independent oracle verified all 200,000 pages in order, page-tree counts and
parent backlinks (depth 3, max fanout 128, 1,577 internal nodes), boxes,
rotation, content markers, links, registered field values and appearance
streams. It used qpdf `--show-npages` and complete pypdf content-stream and
structural verification (180.613 s, peak cgroup 631,713,792 bytes). Full
qpdf syntax checking and Poppler rasterization were not performed for this
200,000-page case. The real browser produced nonblank full RGBA canvas hashes
`940d1fcb80772d9e3f2ad4614571f413c15c8640e97bceb20f6ff2878fdbc560` for page 1
and `b51b5dc5de2d8677dd51599ae73a60f75b36da86a43a01e3ab5bcc6d571cc756` for the
actual deep jump to page 180,000. The full range and download identities
matched the immutable publication receipt.

The opt-in measurement passed 747 assertions in 634.08 s including setup and
independent oracle. To reproduce it with the pinned worker, browser and
existing toolbox, run:

```bash
YAMPDF_PREVIEW_MULTIREQUEST_STRESS=1 \
  bun test apps/preview/tests/merge-performance.spec.ts --test-name-pattern "multi-request" --bail
```

The focused model/session/range suite passed 33 tests (414 assertions). The
browser/model suite passed 51 tests (339 assertions) with two pre-existing
conditional SDK skips. The normal performance suite passed two tests (224
assertions) with both opt-in cases skipped. A shorter actual advanced browser
case used four valid PDF files padded with PDF comments above the 192 MiB cap,
with a test server request bound of 55 MiB. It validated default-off consent,
acknowledged progress, cancellation during a second group with guarded cleanup,
previous publication retention, retry with reversed page order, exact native
geometry, download and reload, mobile layout, themes, and translated accessible
progress. The final targeted browser test also checked localized timing labels
after switching languages. `bun run typecheck` and `bun run validate` passed.
The last test-only teardown refinement waits for the server's asynchronous
owned upload cleanup on failures; it does not modify any measured product
transport, UI or worker sources.

The exact receipt, exported PDF, ordered expectations, browser/contract
proof logs and test-gate logs are retained at
`.cache/yampdf/checkpoints/release-0.35.0/f-aa63255c-S2/`. The large run removed
its 200,000 generated inputs and its private staged publication directory;
only the requested synthetic evidence is retained.

### Source-local immutable page-window feasibility (spike)

The retained rich file-merge corpus has one independently verified page per
ordered source. Its link destinations are source-local self-links, its widgets
have local field parents and appearances, and its content, resources, rotation
and crop geometry are known. Reconstruct the exact source sequence using the
existing synthetic corpus generator, check the ordered framed source SHA-256,
the corpus digest, the complete expectations digest and the original export
SHA-256 before admitting a source-window probe. This admission is deliberately
narrow: a general PDF is not qualified by this experiment. A real product
implementation must reject unsupported source spans and global dependencies
before choosing a derived view, and retain the original reader fallback for
complex or unverified links and forms, XFA, encryption or signatures.

The experiment invokes the existing native file merge on at most seven source
PDFs around the requested page. Its derived artifact has a distinct digest,
original export identity and local-to-global page mapping. It is read-only and
served through the existing range-source and actual `renderPdfPageWindow`
canvas path with the default native CSS scale and print annotation intent.
There is no PDF.js vendor modification, annotation suppression or original
export replacement. The independent small-window pypdf/qpdf/Poppler oracle
checks each projected page, including source-local link targets and the
renumbered field name, value, geometry, resources and widget appearance. A
source-local field identity maps explicitly to its original global identity;
this proves a visual projection, not interactive form-editing equivalence.

On 2026-12-20 the actual 1,000-page rich balanced publication and retained
paired flat publication matched their original export and ordered-source
hashes. The same pinned Chromium 158.0.8127.107, PDF.js 6.5.438 and native
worker SHA-256 `30bcf9925ca8afab607bd0dcec0abc3a6ba8cb990fc8505a84f94c7248641626`
produced the following cold document measurements. Both original and window
measurements destroy the existing reader cache before opening the requested
page; native window derivation is separately measured, and the independent
oracle time is excluded from window render latency.

| Requested page | Original complete canvas | Source window derivation | Window complete canvas | Original / window response bytes |
| --- | ---: | ---: | ---: | ---: |
| 1 | 365.8 ms | 17.86 ms | 97.5 ms | 991,456 / 4,297 |
| 500 | 316.6 ms | 5.97 ms | 99.2 ms | 991,456 / 7,153 |
| 900 | 303.0 ms | 6.62 ms | 91.3 ms | 991,456 / 7,153 |

All three original/window RGBA hashes were byte-identical. The first and deep
hashes also matched the retained flat and bounded browser receipts. The
independent oracle verified all 18 derived pages and the original export SHA
`42a1b65c9e8c4f312bee21568aae463f6bdc4d82eed7278ce879e2e1317b0f04`
remained unchanged. A 1,000-source physical lease took 79.6 ms to reconstruct
and recorded 1,311,750 logical bytes, 4,096,000 allocated data bytes and 1,000
source-file inodes (excluding directory and filesystem metadata). The sampled
owned probe plus browser-tree RSS peak was 479,371,264 bytes. The sampling
interval was 100 ms and does not cover the synchronous native derivation's
subprocess peak. Expired and cancelled leases, wrong source identity and
unsupported spans were refused; the range server returned 410 for an expired
artifact and 412 for an incorrect conditional identity. All temporary source
and window files were removed after the run. The evidence receipt is retained
at `.cache/yampdf/checkpoints/release-0.36.0/s-81fc25cf/1000-first/summary.json`.

A promising implementation alternative to the per-source-file lease is a
packed, immutable framed-input store. The existing length manifest already
identifies byte spans in the exact ordered upload, so a bounded offset index
can address a selected source without retaining hundreds of thousands of
filesystem inodes. The source-local native merge would materialize only the
few selected original source byte spans into an owned temporary directory;
its resulting view stays independently identified and cannot substitute for
the original publication. The probe offers a `--packed` path that writes the
same manifest plus ordered PDF bytes to one file, verifies its exact source
SHA-256, keeps a `Float64Array` offset index and records allocation, bounded
seek bytes and materialization timings separately. This is a feasibility
measurement and follow-up design, with no production storage policy change.

The packed path was then measured again on the same 1,000-page source and on
the actual retained 150,000-page publication. The 1,000-source packed lease
used one 1,315,754-byte store (1,318,912 allocated data bytes), an 8,008-byte
offset index and 18 temporary selected-source files across three windows.
The 1,000-page packed run repeated all three exact raster comparisons and
all semantic checks. The cold complete-canvas times were 507.3/423.1/404.9 ms
for the original and 115.0/121.9/100.3 ms for the packed source windows on
pages 1/500/900, with separately observed source seek plus native derivation
of 14.58/23.72/7.97 ms, respectively. Timing varied between these independent
runs; the result establishes repeatable small-document visual equivalence
and substantially lower cold first-page transfer, not deterministic timing.

For the 150,000-page packed run the previously retained flat and bounded
PDFs both matched the exact common source SHA
`dbdd5ca6fad3941cff1175ae63c1d80a4f0c42b8491ab18937d510e807fb0f87`.
The independently verified original export SHA
`b5ef1082ed7264a4323aa9a70a75a2871c6b66eabf89bcda196851ca191d612c`
was checked before and after the derived-window experiment. The packed file
actually contained 197,362,504 bytes (the full 600,004-byte manifest and
196,762,500 ordered source bytes), occupied 197,365,760 allocated data bytes
and used one file inode. The 150,001-entry offset index occupied 1,200,008
bytes. Across all three windows only 18 temporary source files were needed,
23,613 bytes read by exact source spans (73,728 allocated data bytes). A
per-source-file lease of the same corpus would need 150,000 source-file inodes
and an estimated 614,400,000 allocated data bytes at the observed 4,096-byte
filesystem block size. That extrapolation excludes directory and filesystem
metadata; the packed allocation and selected-file measurements are actual.

Packed setup (corpus reconstruction, writing the immutable store, reading it
once to verify its digest and checking the retained expectations) took 3,781.8
ms with sampled probe RSS peaking at 126,656,512 bytes. In a product upload
path, the store could be written while the existing staging stream hashes
its input, avoiding a post-publication regeneration step. No such overlapping
production setup time is claimed by this spike. The native worker and the
managed browser were the same pinned versions as the retained bounded case.

| Requested page | Source seek/materialization | Native derivation | Window complete canvas | Window response bytes / ranges |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1.324 ms | 9.235 ms | 171.7 ms | 4,297 / 1 |
| 75,000 | 15.264 ms | 7.635 ms | 131.9 ms | 7,153 / 1 |
| 135,000 | 1.520 ms | 7.883 ms | 96.3 ms | 7,153 / 1 |

First and deep-window canvas hashes were byte-identical to both retained
original browser rasters. The middle-page raster was recorded and verified
against the exact independent source-local semantic oracle, but has no
paired original raster in the retained receipts. Its visual equivalence to
the full-document original is therefore unestablished. Each of the 18
projected pages passed the independent geometry, text, form/link and page
order checks. The sampled peak combined probe and browser-tree RSS was
499,458,048 bytes, with the same synchronous-native-subprocess sampling caveat
as the small run. All three separate retained export checks, lease identity
and expiry/cancel refusals passed. All generated packed inputs and selected
window artifacts were removed after the run.

The prior 150,000-page bounded full reader had taken 40,528.9 ms and 155,349,069
response bytes from headers to its first complete canvas; the paired flat
reader had taken 28,096.4 ms and 154,485,925 response bytes. The packed-window
first-page reconstruction and render observations above come from a different
run and exclude one-time lease creation. They show a plausible way to avoid
global reader traversal for a qualified subset, with material transfer reduction
and exact first-page raster identity, but are not an end-to-end production
claim. The already-open bounded full reader's deep jump took 87.8 ms and zero
additional response bytes, so this cold derived-window path does not establish
a warm-navigation speedup. Once the full reader is open, it may be the faster
navigation path.

Reproduce the exact retained source-only spike with the verified worker, browser
and existing offline toolbox, substituting the recorded retained directories:

```bash
bun tools/scripts/benchmark/page-window-probe.script.ts \
  --publication=<retained-balanced-directory> \
  --baseline=<retained-flat-directory> \
  --output=<new-evidence-directory> --packed
```

Add `--large` for the retained 150,000-page case. Receipts for the physical
1,000-source lease, packed 1,000-source repeat and packed 150,000-source case
are kept at `.cache/yampdf/checkpoints/release-0.36.0/s-81fc25cf/{1000-first,1000-packed,150000-packed}/`.
The exact candidate must be reviewed before product follow-up work. An optional
native source-page-span receipt, bounded packed input lifetime, conservative
source-local eligibility and safe immutable range/view identity are required
before any production exposure. Multi-page source spans, arbitrary forms,
search/edit semantics and links outside a provably mapped source remain
explicit qualifications for subsequent work, with full original export and
fallback always retained.
