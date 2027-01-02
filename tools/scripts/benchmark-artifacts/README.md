# Verified benchmark refresh

The workflow triggered by benchmark input changes and completed package builds refreshes the public npm SDK against `pdf-lib` on cold in-memory merges of 2, 10 and 64 PDFs and, when exact certified Python candidate inputs are available, a paired Python candidate lane. The Python lane runs cold memory and file merges of 2, 10 and 64 documents against `pypdf`. The public Java SDK lane compares a certified Maven Central Java release with Apache PDFBox 3.0.8 on the same registered cold memory workloads. A further 100-document Python case runs only on files because the job contract caps in-memory inputs at 64. Each has its own comparison slot, input digest and verified run record in the same aggregate artifact. The viewer samples up to ten pages. Each run uses deterministic one-page PDFs, three cold pairs, and independent qpdf geometry, order, and text checks. File and memory results are separate workloads and must not be presented as one timing or as broad SDK performance claims.

The TypeScript lane reads the latest public `yampdf` npm metadata and requires it to match the certified `releases/state.json` receipt. Its comparator and full npm closure come from the SHA-256 and SHA-512 pinned `npm-packages.registry.json`. The Linux worker and manifest are taken from the exact published project GitHub release named by the npm receipt and checked against that release's `SHA256SUMS`. The Python lane uses the exact candidate wheel receipt and worker release inputs staged by the registry-candidate workflow. The Java lane admits the exact public Java jar and POM from the release ledger, resolves Jackson from the POM's digest pin, and stages the worker certified by the Java public-consumer receipt. PDFBox and its required runtime jars are checksum-pinned in `java-pdfbox-dependencies.lock.json`. All measured containers have network disabled.

Python candidates are labeled `certified-candidate`, not `public-registry`; their results do not establish a public installed-consumer benchmark. If any Python merge workload fails, the aggregate Python refresh keeps the prior manifest and records each workload attempt and whether it was retained. It does not promote a partial two-workload refresh. Existing local render, Python, PHP, and JavaScript evidence remains scoped S2 proof and is not copied into the hosted dataset.

Each manifest record binds the exact workload and semantics digests, participant versions and archive hashes, platform, toolbox image ID, Dockerfile digest, and runner-source digest. The manifest contains the SHA-256 and byte count for every retained raw summary, attempt, oracle, and generated-input manifest. The offline verifier checks those file digests, current pointers, plan keys, participant identities, six qpdf-validated invocations per run record, and toolbox provenance before an artifact is uploaded.

The snapshot retains every active comparison. If fewer than twelve are active, it fills the remaining slots up to twelve with recent historical records. GitHub Actions retains each successful `benchmark-evidence` artifact and each failed refresh marker for 90 days. An unchanged tuple skips execution and preserves its manifest record; the workflow may upload the same verified snapshot again to renew artifact retention. A failed or not-yet-certified npm version emits a separate attempt marker and leaves the prior successful artifact available. It cannot advance the current manifest. The `awaiting-verification` marker records the public npm version and the ledger version it could not admit.

The pipeline is read-only against Packagist, npm and GitHub release metadata, and the workflow token has `actions:read` and `contents:read` only. It has no registry publishing or Pages deployment step. A future static Docs build can consume the retained `benchmark-evidence` artifact. The current workflow does not claim an extended workload tier or a comparative result for missing public package versions.

For an explicit local run, build the existing toolbox and run:

```text
bun run toolbox build
bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --output=.cache/yampdf/benchmark-refresh-local
bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke
```

A local record is partitioned as `local`; it cannot replace or be compared with the hosted dataset. Verification is offline and defaults to `.cache/yampdf/benchmark-refresh-local`. It can also validate a downloaded GitHub artifact:

```text
bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke --artifact=/path/to/benchmark-evidence
```

## Python render comparisons

A separate refresh compares the same SDK wheel against WeasyPrint. Pass
`--render-workload=render-invoice` (the default with render inputs),
or select another [single-page workload](../benchmark/README.md) with the same flag. Use the Python arguments above with a **new output directory**,
`--previous=<verified-merge-output>`, `--engine=<managed-browser>` and
`--weasyprint-wheelhouse=<locked-wheels>`. The benchmark workflow provisions the
browser with the Rust engine manager and verifies the entire wheel closure in
`tools/scripts/benchmark/weasyprint-wheels.registry.json` before offline execution.
Toolbox, browser archive, executable and wheel digests form part of the plan.
The three cold pairs include package loading and rendering, excluding Docker
startup. Each output must pass the page geometry and text checks. Each pair
must also pass the raster comparison. The workflow enumerates the registry’s admitted single-page render workloads.
Each successful refresh becomes the input to the next. A failed render retains
the previous verified snapshot, reports its reason and lets the remaining
workloads run. Failed render receipts are retained separately in the workflow’s
`benchmark-render-attempts` artifact for 14 days. An unchanged plan reuses its verified receipts.

A local run must start from a local snapshot or an empty directory. GitHub-hosted
measurements and local measurements belong in separate artifacts.

## Public PHP comparison

The PHP refresh measures cold, ordered in-memory merges of 2, 10 and 64 PDFs. It compares
the published Composer SDK with the pinned Setasign FPDI and FPDF pair. The runner
checks the current Packagist Git reference against the verified publication ledger,
both annotated PHP tags and the release history on main. It exports the root
Composer manifest and PHP binding tree from that exact Git commit. The recorded
worker can come from an earlier compatible release. Its published checksums and
manifest must match the worker manifest shipped in the SDK.

The comparison uses three pairs in fresh offline toolbox containers. Each side
loads its package and executes its merge during the measured interval. The six
outputs must pass the same independent qpdf checks. FPDI imports pages as
templates, so these results apply only to this text and geometry corpus.
The toolbox omits GD and the comparison never exercises FPDF image APIs.
The refresh preserves prior measurements when the public source, worker,
comparator pins or output checks cannot be verified.

## Public Java/PDFBox comparison

The Java lane measures the published YamPdf Java SDK against PDFBox 3.0.8
using three cold pairs per ordered memory workload (2, 10 and 64 PDFs). It compiles a small
Java adapter in the already built offline toolbox, then invokes each library in
a fresh container. Process startup, input decoding, merge, and output writing
are included in each sample. qpdf validates all six outputs. The published Java
jar and POM must match the release ledger and public-consumer receipt; the POM's
Jackson pin and PDFBox dependency closure are checked before the run.
PDFBox 3.0.8 is pinned because its release fixes the `/Size` writer defect that
made 3.0.6 outputs fail qpdf's independent check.

With the toolbox already available, run the following from a checkout with the
release tags and origin/main. The first command needs Maven Central and GitHub
release access. Repeating it with identical inputs reuses the measured record.

```text
bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --language=java --output=.cache/yampdf/benchmark-java
bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke --artifact=.cache/yampdf/benchmark-java
```

With the toolbox already available, run the following from a checkout with the
release tags and origin/main. The first command needs public registry and release
access. Repeating it with identical inputs reuses the measured record.

```text
bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --language=php --output=.cache/yampdf/benchmark-php
bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke --artifact=.cache/yampdf/benchmark-php
```
