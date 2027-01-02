# Reproducing the SDK gallery checks

The offline runner at `b2fc118bbad41e1a88c11c53601d219989c2a122` executed 89 SDK programs. The browser check selected all 89 examples on the Spanish site, compared source and asset digests to the execution receipt, and checked all 57 input download links against the exact document used by the runner. The input count includes the same file offered by multiple recipes. Every split reads its own SDK's three-page repeat output.

| SDK | Programs | Runtime or compiler |
| --- | ---: | --- |
| TypeScript | 13 | Bun 1.4.3 |
| JavaScript | 13 | Node.js 22.24.0 |
| PHP | 13 | PHP 8.2.37 |
| Python | 13 | Python 3.11.2 |
| Java | 9 | Java 21.0.13.1 |
| Go | 8 | Go 1.27.5 |
| .NET | 8 | .NET 10.0.16 |
| Rust | 3 | rustc 1.99.0 |
| Ruby | 3 | Ruby 3.1.2 |
| C | 3 | GCC 12.2.0 |
| C++ | 3 | G++ 12.2.0 |

All eleven languages cover the résumé, proposal and presentation templates. The remaining coverage follows the generator's supported combinations. The gallery records 40 renders, seven inspections, seven in-memory merges, seven file merges, six saves, five batches, five repeats, four page arrangements, four compositions and four splits.

## Procedure

Follow [the Docs action](../../../.github/actions/build-docs/action.yml) to prepare the browser, WASM, image corpus and release build of the worker, library and engine. Use the same Rust toolchain for the library and the examples. The Linux x64 local run used the existing project toolbox's Ruby qualification target with the distribution Ruby executable and the matching compiled Rust libraries mounted read-only. The full default image build is a separate CI check.

```sh
export DOCS_PLAYGROUND_REVISION="$(git rev-parse HEAD)"
bun run toolbox run --offline env YAMPDF_DOCS_RUNNER="$RUNNER_ENVIRONMENT" bun tools/scripts/docs/playground-output.script.ts --verify --revision "$DOCS_PLAYGROUND_REVISION"
bun run docs:build
```

Serve the resulting static directory. For each entry in `.cache/yampdf/docs-playground-output/$DOCS_PLAYGROUND_REVISION/manifest.json`, select the operation, language and example in order. With Chrome Headless Shell 158.0.8127.107 and Playwright Core 1.66.0, check that the visible program's SHA-256 equals `sourceSha256`, the runtime label matches the receipt and every download and thumbnail hashes to its receipt. Compare reports after JSON parsing. Check both split parts. For each setup download, check the suggested file name occurs in the source, then compare the downloaded bytes to the [fixture manifest](../../../fixtures/image-corpus/manifest.json) or that language's verified repeat output.

## Interaction regressions

With Bun 1.5.0 and the browser and WASM environment exported, run these checks from the integrated tree.

```sh
bun test --timeout 90000 apps/docs/tests/{playground,sdk-workspace,site-shell}.spec.ts
bun test --timeout 90000 apps/docs/tests/{studio-operations,studio-pdf}.spec.ts
bun test tools/scripts/docs/playground-output.spec.ts
bun run typecheck
bun run validate
```

The compact layout at `d20b8519c` passed 24 browser and workspace tests. At 320, 390, 768, 1024 and 1280 CSS pixels the eleven SDK installation panels and eight distribution commands remained readable without horizontal clipping. The regression test also checks the clipboard value. Preview at `796dd2901` passed both PDF studio tests including explicit sample activation, mixed page sizes, cancellation, local file selection and exact output counts.
