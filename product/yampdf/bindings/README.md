# YamPdf bindings (pre-alpha, contract v0)

Functional wrappers over the private NATIVE contract worker (`yampdf-worker`, Rust;
framed stdin/stdout protocol). **Importing/include starts nothing**: no engine,
no downloads, no daemon, no postinstall scripts. One worker process per call;
pure PDF operations never launch the HTML engine.

| Package | Path | Runtime | Test |
|---|---|---|---|
| TS/JS (`yampdf`) | `bindings/ts` | Node ≥18 ESM/CommonJS, or Bun (worker transport: zero deps) | `bun test product/yampdf/bindings/ts` |
| Python (`yampdf`) | `bindings/python` | stdlib ≥3.8, spawns native worker | toolbox: `python3 product/yampdf/bindings/python/tests/test_contract.py` |
| PHP (`yampdf/yampdf`) | `bindings/php` | ≥8.0, proc_open (argv array, no shell) | toolbox: `php product/yampdf/bindings/php/tests/contract.php` |

Both foreign-language suites: `bun tools/scripts/bindings/test-bindings.script.ts`.

The TypeScript/JavaScript memory entry point is `mergeBytes` with
`Buffer | Uint8Array | ArrayBuffer` inputs. Use `merge_bytes` with Python
`bytes` or `bytearray`, and `mergeBytes` with PHP binary strings. Call the
existing `merge` operation for paths. Input order is the supplied array order
for every binding. Browser files are read locally by Preview before it
submits the merge. The [neutral API contract](../../../docs/planning/03-api-contract.md)
documents the shared limits.

Every binding capability is declared beside its implementation in `capability.json`.
`bun tools/scripts/capabilities/compile-capabilities.script.ts --check` discovers
those descriptors, validates operation exports against their real source and emits
one deterministic catalog for consumers such as the Preview. Add a new language
through a binding descriptor and implementation; do not add it to Preview-local
operation or language arrays.

Shared rules (all bindings):
- Host callbacks (`repeat` data+template) run in the CALLER's runtime and are
  expanded to `renderBatch` before the transport — functions never cross it.
- Stable error codes surface as typed errors (`YamPdfBindingError`,
  `yampdf.YamPdfError`, `YamPdf\YamPdfException`) with `code/operation/message`.
- Engine: pinned headless-shell provisioned explicitly, or an explicit
  `enginePath`/`engine_path` option. Never PATH search, never download on import.
- `save` refuses overwrite by default; atomic temp+rename.
- Workspace-local packages for now; registry publication is permission-gated
  and the slim TAR includes the native worker and Sass runtime. See
  [packaging and clean-install checks](../../../docs/packaging.md).

### Large ordered PDF file merges

TypeScript/JavaScript and PHP expose `mergeFiles`, Python exposes
`merge_files`, Go exposes `(*Client).MergeFiles`, and .NET exposes
`YamPdfClient.MergeFilesAsync`. Each uses the same native worker operation
and returns the published destination. Relative paths refer to the caller's
working directory. Existing files are preserved unless the caller enables
`overwrite` in the options for that binding.

The native deadline and client transport allowance come from the neutral job
schema. An explicitly configured client timeout or caller cancellation can
stop a worker sooner. Use the existing byte-based merge for a PDF returned in
memory. [File-backed merge contract](../../../docs/planning/03-api-contract.md#file-backed-pdf-merge)

### Verify PDF signatures

Use a native worker built with the optional `pdf-signatures` feature.
The default worker reports signature verification as unavailable in its
capability catalog.

| SDK | Local path | Inline bytes |
|---|---|---|
| TypeScript or JavaScript | `verifySignatures(path, { trustedRootsPem })` | `verifySignaturesBytes(bytes, { trustedRootsPem })` |
| Python | `verify_signatures(path, trusted_roots_pem=roots)` | `verify_signatures_bytes(data, trusted_roots_pem=roots)` |
| PHP | `YamPdf\verifySignatures($path, $roots)` | `YamPdf\verifySignaturesBytes($bytes, $roots)` |

Relative paths resolve from the caller's working directory. Inline PDF bytes
are limited to 32 MiB and regular files are limited to 256 MiB. Each record
reports the exact byte length of its signed revision, whether it covers the
current revision, cryptographic validity and signer certificate fingerprints.
Pass explicit public X.509 roots in PEM form to check chain trust. The trust
result is unset when no roots are supplied.

### Sign PDFs with configured aliases

Signing is available only when the optional `pdf-signatures` worker was started
with an authorized signer registry. The default worker advertises signing as
unavailable. Requests name a signer alias; they never carry key bytes, signer
configuration paths or commands. Approval signatures also name the configured
certifier alias whose certification revision they extend.

| SDK | Local path | Inline bytes |
|---|---|---|
| TypeScript or JavaScript | `signPdf(path, alias, options)` | `signPdfBytes(bytes, alias, options)` |
| Python | `sign_pdf(path, alias, signature_kind=...)` | `sign_pdf_bytes(data, alias, signature_kind=...)` |
| PHP | `YamPdf\signPdf($path, $alias, $kind)` | `YamPdf\signPdfBytes($bytes, $alias, $kind)` |

Each function returns the signed PDF bytes. Set `outputPath` (TypeScript/PHP)
or `output_path` (Python) to also ask the core to publish the result atomically;
`overwrite` must be explicitly enabled to replace an existing file. Relative
source and destination paths resolve from the caller's working directory. Inline
PDF input is limited to 32 MiB; regular-file input is limited to 256 MiB.

## SDK entry points and C++ consumers

Read the [TypeScript](ts/README.md), [Python](python/README.md),
[PHP](php/README.md), [Go](go/README.md), [Java](java/README.md) and
[.NET](dotnet/src/README.md) guides for their runtime-specific entry points.

C++17 consumes the existing [C ABI](../core/include/yampdf.h), rather than a
separate C++ package. Linux x64 glibc slim candidates contain `include/yampdf.h`
and `libyampdf.so`. Compile with a C++17 compiler, the extracted include path,
the exact extracted library path and an rpath to that directory. The header
provides `extern "C"` guards. Release buffers exactly once with `yampdf_free`;
the version string is static. Supported ABI operations are render, renderBatch,
repeat by count and compose; other PDF operations use the worker SDKs.

`bun run smoke` compiles the canonical generated inline example against the
extracted candidate with strict C++17 warnings, checks its loader and core
version, and verifies a real A5 PDF with `pdfinfo` and `pdftotext`. This requires
host `/usr/bin/c++`, `ldd` and Poppler tools plus the verified pinned engine.
This check does not certify the generated file-slot example as C++.

The public v0.36.0 release has worker bundles but no slim native ABI archive.
Local candidate validation is separate from public download availability;
do not infer a downloadable C++ archive or other native platforms from it.

To replay an explicit local candidate independently, run:

```text
bun tools/scripts/package/cpp-sdk-smoke.script.ts --archive=/absolute/candidate.tar.gz --sha256=EXPECTED_HEX --receipt=/absolute/source-receipt.json
```

The local source receipt records `distribution: "local-candidate"`,
`archiveSha256`, `projectVersion`, and the full `sourceCommit` captured for the
build. This is local provenance, not hosted release certification. The command
requires that commit in the current repository history, unchanged native core,
header, generator and compatibility sources, matching archived compatibility,
and the explicit archive digest. It bounds decompression to 256 MiB, checks TAR
headers and root paths, rejects unsafe links and member types before extraction,
and verifies shipped checksums before compiling. No archive is selected from
`dist` automatically. Evidence is retained in
`.cache/tmp/cpp-sdk-smoke-receipt.json`; private extracted files are removed.
