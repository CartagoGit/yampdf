# SDK gallery and application release checks

The offline toolbox built and reverified the generated sources at `f25f79f4cc3ea429b68d61602437fb2c7d3b11f5` with a locally compiled worker. Chromium selected every example on the resulting Spanish site. The checks matched each visible source digest, runtime version, selector label, PDF and thumbnail digest, and the parsed inspection report to its receipt. Both files from each split were checked separately.

| SDK language | Verified examples |
| --- | ---: |
| TypeScript | 10 |
| JavaScript | 10 |
| Python | 10 |
| PHP | 10 |
| Java | 6 |
| .NET | 5 |
| Go | 5 |

This covers all 56 generated combinations across ten catalog operations. The examples use synthetic data. Coverage is limited to the supported combinations in the SDK generator. The evidence does not establish feature parity across bindings.

The SDK and site suite passed 23 tests including keyboard navigation, six theme contrast checks, narrow screens and the setup and source panels. Preview tests exercised the bundled CSS to Sass round trip, stylesheet error navigation, blocked row recovery, localized operation descriptions and .NET code highlighting.

## Public installation evidence

The previous [certified promotion](https://github.com/CartagoGit/yampdf/pull/134) supplied the components used for the installation checks. The local npm consumer installed the unqualified package from the public registry, confirmed the expected version and exercised a cold installation and offline reuse. The registry recorders check the package and workflow identities before writing the release ledger.

- [npm publication](https://github.com/CartagoGit/yampdf/actions/runs/52893101584)
- [Python publication and consumer](https://github.com/CartagoGit/yampdf/actions/runs/52893119385)
- [Rust publication and consumer](https://github.com/CartagoGit/yampdf/actions/runs/52893136626)
- [Shared Linux x64 glibc SDK for C and C++](https://github.com/CartagoGit/yampdf/actions/runs/52893156583)

Release preparation must reproduce identical file digests on a second pass. Hosted certification and Pages publication are separate gates.

## Reproduction

The application tests ran with Bun 1.5.0 on Linux x64 and Chrome Headless Shell 158.0.8127.107. The browser comparison used Node 24.16.0 and Playwright Core 1.66.0. Docker 29.1.3 ran the offline project toolbox with Bun 1.4.3, Python 3.11.2, PHP 8.2.37, Go 1.27.5, Java 21.0.13.1 and .NET runtime 10.0.16.

Use the engine, WASM adapter, release worker, checksum-verified image corpus and toolbox preparation steps in [the Docs action](../../../.github/actions/build-docs/action.yml). Use the source revision above for the SDK matrix and the integrated revision `b1b870298` for the combined Preview and Docs checks. The action passes the runner environment into the offline toolbox. Keep the browser sandbox enabled on self-hosted machines.

```sh
bun test --timeout 90000 apps/docs/tests/{playground,sdk-workspace,site-shell}.spec.ts
bun test tools/scripts/docs/playground-output.spec.ts
bun test --timeout 90000 apps/preview/tests/{capabilities,editor,design}.spec.ts
bun test --timeout 90000 apps/docs/tests/studio-data-variant.spec.ts
export DOCS_PLAYGROUND_REVISION="$(git rev-parse HEAD)"
bun run toolbox run --offline env YAMPDF_DOCS_RUNNER="$RUNNER_ENVIRONMENT" bun tools/scripts/docs/playground-output.script.ts --verify --revision "$DOCS_PLAYGROUND_REVISION"
bun run docs:build
```

The additional browser pass used the manifest in `.cache/yampdf/docs-playground-output/$DOCS_PLAYGROUND_REVISION/`. Iterate over its entries at the Spanish SDK route, selecting operation, language and example in that order. Compare the selected labels and runtime, hash the visible source and every linked file against the entry, and compare reports after JSON parsing because the viewer formats JSON. This pass is separate from the 23 tests.

The release unit also ran `bun test tools/scripts/release/engine/tests/{baseline,project-changelog,alpha-distribution-gate,release_gates}.spec.ts` (151 tests), `bun run release:compatibility --check`, `bun run typecheck` and `bun run validate`.
