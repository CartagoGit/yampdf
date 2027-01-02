# 03 — API contract (draft to stabilize)

## Public experience

```ts
import { render, repeat, merge, compose, save } from 'yampdf';
const pdf = await render({
  html: '<h1>Product A</h1>',
  styles: [{ type: 'scss', file: './label.scss' }],
  size: ['100mm', '50mm'], margin: '0mm'
});
await save(pdf, './label.pdf');
```

```php
use function YamPdf\render;
$pdf = render([
  'html' => '<h1>Product A</h1>',
  'styles' => [['type' => 'scss', 'file' => './label.scss']],
  'size' => ['100mm', '50mm'], 'margin' => '0mm'
]);
```

```python
from yampdf import render
pdf = render(html='<h1>Product A</h1>',
             styles=[{'type': 'scss', 'file': './label.scss'}],
             size=['100mm', '50mm'], margin='0mm')
```

Proposed API, not yet executable. TS asynchronous and `Uint8Array`; PHP binary in a string; Python bytes with a sync API and, if validated, optional async. Rust Vec/Read/Write with typed errors. Avoid a `render` that sometimes returns a PDF and sometimes a print dialog.

## Preview SDK examples
The optional `apps/preview` is a loopback development host, not a YamPdf runtime requirement and not a browser-native SDK. Generated TypeScript/JavaScript server examples use the shipped YamPdf package; PHP and Python examples use their public bindings; C examples consume the neutral JSON job through the checked-in C ABI. TypeScript/JavaScript client examples only send that same resolved job to the preview's local `POST /api/render` endpoint. Inline and file views are different presentations of one canonical neutral job: they never invent a callback that crossed the worker boundary.

Server projections in the preview execute only after an explicit user action. Browser projections remain in the page host; C is neutral job mode. If a server projection has not run, its SDK panel must not claim that a new job or PDF exists.

The compiled catalog pairs each published operation and result kind with its binding export names. Preview uses it to select local examples for merge, file-backed merge, split, inspect, compose and save. These examples use local PDF paths and can be copied into an application using the matching SDK.

## Sources and data
`html` is already-generated text; `htmlFile` reads HTML without interpreting additional syntax. Styles inline (`content`) or file (`file`), not both in the same stylesheet. Explicit `baseDir`, paths relative to the source file for its imports. Initially supported types css/scss/sass; others require a registered plugin. The API may offer a repetition callback, but the callback runs in the host SDK; arbitrary functions are never sent to Rust. Example: `repeat({data: products, template: p => renderLabel(p), styles, size})`. The adapter normalizes the result into render jobs; callback errors cancel the batch and resources are cleaned up. HTML escaping in the host or an explicit utility; do not pretend that concatenating strings is safe. An ORM object is not serialized behind the scenes. The user may use their own template engine or their language, without YamPdf imposing one.

### Render source limits

Render, render-batch and HTML repetition use the byte limits under
`x-yampdf-render-source-limits` in the [neutral job schema](../../product/yampdf/core/contract/job.schema.json).
Inline and file-backed HTML share one limit. Stylesheets have an entry limit,
a per-sheet limit, and separate cumulative checks on explicit source text
and on the resulting CSS for each document. Limits are measured in UTF-8 bytes.
A missing source remains `RESOURCE_MISSING` for HTML and plain CSS. Oversized
or malformed HTML and CSS file sources return `INVALID_INPUT`. Preprocessor
failures retain the stylesheet compilation diagnostic.

## Operations and result
| Operation | Proposed semantics |
|---|---|
| render | One HTML -> potentially multi-page PDF |
| renderBatch | Independent documents -> PDF concatenated in order; separate option for individual results after v1 |
| repeat | count + identical source, or data + callback, mutually exclusive; returns one ordered PDF |
| merge | PDFs in memory/explicit paths -> concatenation |
| split | Explicit ranges, public indexing from 1 -> list of PDFs. Each output preserves selected pages and their resources. Document metadata, global attachments, named destinations, and interactive form configuration are omitted. |
| compose | Imposition of pages/labels onto sheets, physical size and separation; no implicit scaling |
| inspect | Pages, dimensions, boxes, rotation and supported metadata |
| save | Stage and publish the complete PDF atomically. Existing files require explicit overwrite permission. If the destination cannot publish atomically, return `IO_ERROR`. Unix saves use private file permissions. |

Optional `Document` class: stores definitions and runs the same planner only when render is called; importing or instantiating does not load Chromium.

### File-backed repeat in the local worker

The byte-returning repeat limit is 100,000 output pages. The local worker supports larger identical-source jobs when the request sets `repeat.allowLargeOutput` to `true` and supplies an explicit `outputPath`.

```json
{
  "contractVersion": 0,
  "operation": "repeat",
  "htmlFile": "two-page-original.html",
  "repeat": { "count": 200000, "allowLargeOutput": true },
  "outputPath": "repeated.pdf"
}
```

The worker renders the original once and publishes the complete PDF atomically. The output page count is the original page count multiplied by the number of copies. With a two-page original this request produces 400,000 pages. The worker emits one JSON frame with `path`, `copies`, `pages` and `byteLength`. The output is bounded by the native repeat limits, including a 500,000-page ceiling. `overwrite` defaults to false. `deadlineMs` optionally shortens the cooperative deadline from 600,000 ms and reports `CANCELLED` when the job observes expiry before publication. A Rust host embedding the worker can also supply a per-job cancellation flag.

The file route accepts identical-source count requests and simple URI or direct intra-document links. Unsupported annotations or page-bound references return an explicit diagnostic. Preview HTTP accepts byte-returning jobs only, and the ordinary SDK `repeat` functions continue to return a PDF buffer.

## Neutral contract
Versioned JSON Schema (metadata and operations), references to binary resources outside JSON; do not use mandatory base64 for large files. `size: 'css'` and omitted size preserve authored `@page` geometry. An explicit API size overrides ordinary `@page` size declarations independently of their margins. If the CSS cascade still produces dimensions that differ by more than 0.5 mm, the job returns `INVALID_INPUT` with the first mismatched page. The renderer checks the final PDF page boxes. Standard formats resolved to measurements; mixed dimensions allowed. Internally use pt with sufficient precision and check MediaBox/CropBox/UserUnit/Rotate. 1 in = 25.4 mm = 72 pt = 96 CSS px. Do not confuse screen DPI with PDF size.

## Proposed C ABI
Expose ABI version, job creation/execution with buffer and length, cancellation when viable, result release with the function from the same library, and error retrieval. Opaque pointers or bytes; no exposed Rust structs, no panic crossing FFI, no assuming C-string for PDF, no freeing with allocators from another runtime. Define ownership, thread safety, limits, status codes and compatibility. Verify symbol, version and architecture before loading. Private transport: length/version-delimited messages, binary output separate from diagnostics, no shell command construction; do not print logs into the PDF stream. Do not block when reading stdout/stderr. Implement schema and header after the spike, do not freeze them before.

## Stable errors
`INVALID_INPUT`, `UNSUPPORTED_PLATFORM`, `UNSUPPORTED_CAPABILITY`, `ENGINE_UNAVAILABLE`, `ENGINE_VERSION_MISMATCH`, `SECURITY_POLICY`, `RESOURCE_MISSING`, `COMPILE_FAILED`, `RENDER_TIMEOUT`, `OVERFLOW`, `PDF_INVALID`, `CANCELLED`, `IO_ERROR`. Diagnostics without sensitive data by default; include version, operation and safe cause. Never silent fallback to raster, another size, remote or insecure mode.

### The codes a caller may rely on
The same failure carries the same code in EVERY language. The table below is
what a caller writes against; it is the vocabulary of the core
(`product/yampdf/core/src/contract/errors_constant.rs`, `classify_engine_failure`) and every
binding maps its own failures onto it. The binding suites prove the mapping
(`product/yampdf/bindings/ts/test/contract-codes.spec.ts`,
`product/yampdf/bindings/python/tests/test_contract_codes.py`, `product/yampdf/bindings/php/tests/contract.php`),
so the table is checked rather than asserted.

The rule behind the table is the one the core already applies: a failure
BEFORE the worker ran is an unavailable engine, a failure AFTER it ran is a
broken transport. The core's own classifier maps a spawn failure and
"No such file" to `ENGINE_UNAVAILABLE`, so that is the code every binding
uses for a worker that could not be started.

| Code | The failure it names |
|---|---|
| `RENDER_TIMEOUT` | The worker ran out of time. A timeout is a timeout in every language: never `IO_ERROR`, never a raw language exception. |
| `ENGINE_UNAVAILABLE` | The worker could not be STARTED: the binary is missing, it cannot be executed, or its interpreter is not there. Nothing ran, so nothing can have broken. |
| `IO_ERROR` | The worker STARTED and then the transport failed: a non-zero exit, a broken pipe, a truncated frame. |
| `INVALID_INPUT` | The job is not valid: a missing field, a bad range, a malformed request. |
| `CANCELLED` | The host cancelled the operation, or a host callback failed. |
| `ENGINE_VERSION_MISMATCH` | The engine present is not the engine that was certified. |

The three rows every binding proves, for the same cases, with the exact
code — the row names are the join between the three languages:

| Row | How it is produced | Code |
|---|---|---|
| `timeout` | a worker that sleeps | `RENDER_TIMEOUT` |
| `cannot-be-started` | a worker file that cannot be executed | `ENGINE_UNAVAILABLE` |
| `failed-after-start` | a worker that exits non-zero | `IO_ERROR` |

The three bindings once disagreed: a timeout was `IO_ERROR` in TypeScript
and a raw `subprocess.TimeoutExpired` in Python, and a worker that could not
be started was `ENGINE_UNAVAILABLE` in one language and `IO_ERROR` in
another. The contract's whole point is that a caller can rely on the code,
so the classification is proven in each language rather than assumed.

### Native detached signature verification

The optional Rust `pdf-signatures` feature uses OpenSSL 3 to verify detached
CMS data from `adbe.pkcs7.detached` and `ETSI.CAdES.detached` signatures.
`DetachedPdfSignature::from_document` binds the hexadecimal `Contents` token
to its indirect object and requires its `ByteRange` to cover the signed PDF
revision through `%%EOF`. The caller supplies the parsed document and the
signature object identifier from that same document.

`verify_detached_cms` returns the cryptographic result, the signer certificate
SHA-256 fingerprints, and the optional chain trust result. Supply each trusted
anchor as one PEM X.509 certificate. An empty set leaves chain trust unevaluated.
Trust is evaluated against those supplied anchors. Signer authorization and
review of changes after the signed revision are separate application checks.

### File-backed PDF merge

The local worker accepts `mergeFiles` through the same framed protocol as the
other worker operations. Send `filePaths` as an ordered array of existing
regular PDF paths and `outputPath` as the destination. An existing destination
is preserved by default. Set `overwrite` explicitly to replace it. The success
frame has kind `json` and contains the published path.

```json
{"contractVersion":0,"operation":"mergeFiles","filePaths":["a.pdf","b.pdf"],"outputPath":"merged.pdf"}
```

The native worker bounds the number and size of inputs, per-stream decoding,
page counts, retained object estimates and output. `deadlineMs` can lower the
cooperative deadline in the neutral job schema. One parse or synchronous I/O
operation can exceed a checkpoint interval. Source graph limits are evaluated
after each source is parsed. The output is visible only after complete atomic
publication. In-memory `merge` remains appropriate when the caller needs PDF
bytes in its response.

File-backed merge preserves explicit local page destinations and URI links.
For AcroForms it supports flat terminal text fields with a single widget per
field (including combined field and widget dictionaries), a normal Form XObject
appearance, and one compatible standard Helvetica default font and appearance
across the input forms. Values, default values, supported text flags, and widget
ownership stay with their copied pages. Values from repeated paths are
independently editable. In multi-input merges each field name is prefixed with
`source-N-`, where `N` is the input's one-based ordinal. A single input keeps
its field names.

Signed or certified inputs, XFA, calculations, nested fields, unsupported
widget types, and incompatible default resources return an indexed
`UNSUPPORTED_CAPABILITY` error. Malformed field/widget ownership returns an
indexed `PDF_INVALID` error. Errors leave the destination untouched. Named
destinations are outside the file-backed link support here.

### In-memory PDF merge

TypeScript and JavaScript accept `Buffer`, `Uint8Array`, or `ArrayBuffer`
through `mergeBytes`. Python accepts `bytes` or `bytearray` through
`merge_bytes`, and PHP takes binary strings through `mergeBytes`. Each
adapter preserves caller order and sends one bounded `inputsBase64` job to the
same core. The path-based `merge` API keeps its existing inputs and result.
Preview reads browser `File` values before it calls the transport.

The neutral schema defines the authoritative decoded, request, page, object
and graph limits. Invalid inputs return an indexed diagnostic and no PDF.
With `includeInspection`, the worker follows the PDF frame with a JSON frame
containing page count, geometry and encryption state. Binary callers can also
set `includeMergeMetrics` to record decoded document and byte counts, visited
object IDs, imports, remapped references, request bytes and output bytes on
that same inspection frame.

Graph diagnostics report the cumulative parsed source estimate, the final
normalized output estimate, and a conservative retained-graph estimate using
the same accounting weights as the worker budget. The estimates cover modeled
graph nodes and indexes. Input, output and request buffer lengths are reported
separately. Parser scratch space and process RSS require separate measurement.
