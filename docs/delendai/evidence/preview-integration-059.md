# Preview regression checks after promotion 110

Tested the combined source at `d861b7b13` on Linux x64 glibc. The native binaries were built from this checkout with Cargo's locked, offline ci-test profile. The managed browser was Chrome Headless Shell 158.0.8127.107. These are development results. They do not change the public package versions in v0.59.0.

- The planner and margin suites passed 20 tests. Conflicting explicit sizes were rejected and CSS-controlled geometry was retained.
- Template, viewer layout, loading progress and window suites passed 17 tests, including the localized résumé.
- Five browser performance scenarios passed. The 400,000-page case displayed the expected content on pages 1, 2, 200000, 200001 and 400000, with at most seven canvases observed. Opening and downloading returned 100,104,357 identical bytes with SHA-256 `ae850e7c76b503ca8a5b384faff8a575059f84cc8edf4bcbb890df676ab91a0e`. The two fit tests covered mixed sizes and twelve sheets. Reverse scrolling retained a painted page. The 2,000-page viewer kept a bounded window.
- Two browser regressions passed for shipping-label CSS to SCSS geometry and keyboard focus in localized mobile and desktop template searches.

Reproduce the selected browser cases with the managed renderer and the commands below. These checks cover a subset of browser scenarios and make no cross-platform timing claim.

```sh
bun test apps/preview/tests/performance.spec.ts --timeout 180000 -t '400000-page file-backed preview|Fit Document|reverse scroll keeps|2000-page viewer mounts'
bun test apps/preview/tests/browser.spec.ts --timeout 180000 -t 'shipping-label preserves|template gallery search'
```
