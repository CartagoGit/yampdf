# Tagged PDF evidence for bounded repeat and merge

The native renderer produced two tagged one-page Spanish fixtures, each with ordered Unicode text, headings, a table with explicit header associations and one URI link. The three measured multipage outputs kept selectable Unicode, each page's URI annotation and identical decoded page content. All three lost the catalog structure tree, its document language and its logical annotation bindings. The current paths therefore report logical structure preservation as unsupported.

## Reproduce

Run the repository probe with Bun from a source checkout with its managed Chromium already installed. It builds the checkout's native CLI and engine manager from locked, local Cargo dependencies, verifies the browser against the managed pin in offline mode and disables networking and JavaScript for both synthetic documents. It uses GNU time and Poppler on the host and qpdf from the existing toolbox with networking disabled and a read-only sample mount. It uses the shared checkout's managed engine cache by default in a linked worktree. Set `YAMPDF_HOME` to an existing managed cache home when using another verified installation.

```bash
bun tools/scripts/benchmark/tagged-pdf-probe.script.ts
```

Set `YAMPDF_TAGGED_PDF_KEEP=1` to retain the PDFs, neutral jobs, Poppler text and structure output, and qpdf receipts under the reported scratch directory. The JSON stdout includes checkout and core `tree` IDs, binary and PDF digests, tool versions, decoded page content digests, per-page URIs, structure bindings and resource measurements. A required source mapping, text check, page count or qpdf syntax check failure exits nonzero. A valid multipage PDF with missing logical structure reports `unsupported`.

## Measured result

Linux x64, checkout `b4abda9878dea7c2ddbe1c283872764964f81fa7`, core tree `e873d665ff8dd5fc57e7eee8fc0cd933e6d105c1`. The built CLI and core reported 0.17.0, contract 0, with CLI SHA-256 `a1aa02b2652eb0c3e3468a44b57ff3a9934c8f007d9e56104c846acef6d9f8d2`. Chromium was 158.0.8127.107, verified SHA-256 `a471489f6d63a8bf235009d2a74f4465e9adff3c79eb8620602775a284b999af`. The independent tools were Poppler 22.02.0 and qpdf 11.3.0.

| Native operation | Pages | Bytes | Wall ms | Peak RSS KiB | Logical structure |
| --- | ---: | ---: | ---: | ---: | --- |
| Render operations fixture | 1 | 24,238 | 1,301 | 100,280 | Verified fixture mappings |
| Render education fixture | 1 | 26,361 | 1,238 | 99,668 | Verified fixture mappings |
| Bounded repeat, three copies | 3 | 24,693 | 1,145 | 99,616 | Unsupported |
| Opted-in file-backed repeat, three copies | 3 | 21,347 | 1,334 | 99,704 | Unsupported |
| File merge, operations followed by education | 2 | 43,069 | 25 | 6,452 | Unsupported |

Each render had `/Lang (es)`, one page `/StructParents` key of 0, one link `/StructParent` key of 1, matching `/ParentTree` entries and `/ParentTreeNextKey` of 2. All nine structure MCIDs matched their page ParentTree slots. The link's `/OBJR` referenced its actual page annotation and the ParentTree entry resolved to its exact `/Link` element. Both table header associations resolved through the source `/IDTree`.

The default repeat output retained page keys `[0, 0, 0]` and lost the annotation keys. The file-backed repeat output omitted both sets of keys. File merge retained page keys `[0, 0]` and annotation keys `[1, 1]`. Those remaining keys lack a root and a ParentTree. The output URI actions still match their expected pages and order, including different URIs on each merged page. qpdf reported a clean syntax check on every sample. Poppler extracted markers in order on every page, including `Ñandú`, `café`, `Málaga` and the en dash in `2022–2026`.

Wall time measures each native CLI invocation, excluding build, browser verification and both oracles. RSS is GNU time's reported maximum resident set size for the invocation. These are individual bounded observations. The file-backed sample uses three pages to characterize the route's structure and annotation behavior. The 150,000-page streaming resource profile requires a separate run.

## Candidate boundary

The smallest prospective implementation is a capped projector over the already parsed lopdf graph and the existing per-copy page and annotation mapping. Use the existing visual transformations, reuse decoded page content and rebuild ordered structure children, parent backlinks, page MCID bindings and link OBJR bindings for the output graph. Allocate unique page and annotation keys, rebuild ParentTree and its next key, and namespace IDs and table header links per copy. Preserve the supported language and role semantics. Refuse ambiguous, unsupported or stale references before emitting tagged output. Keep the projector out of the large streaming code path.

This run establishes the baseline and records an explicit unsupported outcome for all three multipage operations. A separately implemented candidate would need to pass these same independent checks, exercise rejected malformed mappings and show bounded memory and time on its own supported range. The fixture evidence covers its declared text, tables and URI links. PDF/UA conformance, imported document accessibility and other annotation types require their own qualification.
