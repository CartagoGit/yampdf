# SDK gallery verification on 2026-12-31

Proposal f-e36e2112, slice S1. Source revision `0abff522d9b7357fc3e2c94b76370d59aa2b1a56`.

- Ran `bun test --timeout 90000 apps/docs/tests/playground.spec.ts apps/docs/tests/shell-handoff.spec.ts tools/scripts/docs/playground-output.spec.ts`. All 27 tests passed with 630 assertions, including the native-to-TypeScript handoff regression and the catalog-based receipt limit.
- Ran `bun run typecheck` and `bun run validate`. Both passed.
- Ran `bun tools/scripts/docs/playground-output.script.ts --verify --revision "$(git rev-parse HEAD)"` in the offline Linux x64 toolbox with the cached worker and native library. All 116 examples executed. The verified manifest was 77,885 bytes. Its size limit depends on the trusted catalog count. The verifier still checks revision, worker, SDK, runtime, source, output and thumbnail identities.
- Rust, JavaScript, TypeScript, Python and PHP produced 13 examples each. Ruby produced 12, Java 9, Go and .NET 8 each, C and C++ 7 each. Ruby cannot decode multiple split frames. C and C++ use the exported JSON render ABI. The gallery exposes only demonstrated operations.
- Checked all 112 PDF page counts with pdfinfo, including the second files from five splits. Extracted nonempty text with pdftotext for 67 render, repeat, batch and first split outputs. Checked three occurrences of the parcel label after repeat and both document titles for the batch. All nine inspection reports described the one-page fixture.
- Built the site from that receipt and exercised all 116 selections on the Spanish SDK route in headless Chromium. Compared visible code, SDK and runtime, result assets, inspection reports and the 78 downloadable input references with their measured sources. The input count includes shared files reused across examples.
- Independent read-only review caught a lost local Preview destination when switching from a native example. The follow-up review confirmed that the full destination is restored and the Rust working-directory instructions agree with Cargo.

These checks cover the source checkout and the local static build. Hosted certification and the deployed site have separate release checks.
