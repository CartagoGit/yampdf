# YamPdf TypeScript/JavaScript binding — changelog

Format: Keep a Changelog; versioning: SemVer.
Every entry is written by the YamPdf Release Engine from the release plan (distribution registry: npm);
nothing here is typed by hand.

## 0.19.8 - 2026-12-31

### Changed
- Updated YamPdf Core to 0.19.8.

## 0.19.7 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.7.

## 0.19.6 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.6.

## 0.19.5 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.5.

## 0.19.4 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.4.

## 0.19.3 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.3.

## 0.19.2 - 2026-12-30

### Compatibility
- Updated YamPdf Core to 0.19.2.

### Fixed

- Preserve native supervisor status on three-stream Deno hosts

## 0.19.1 - 2026-12-29

### Changed
- Updated YamPdf Core to 0.19.1.

## 0.19.0 - 2026-12-29

### Compatibility
- Updated YamPdf Core to 0.19.0.
- Changed production dependency requirements or locked versions.

### Changed

- Reuse the exact engine in packaged proof preparation

### Fixed

- Keep Preview engine reuse out of npm versioning
- Reject invalid physical PDF dimensions
- Validate geometry in its final units

## 0.18.5 - 2026-12-28

### Compatibility
- Updated YamPdf Core to 0.18.0.
- Changed production dependency requirements or locked versions.

### Fixed

- Align render length and stylesheet schema with Rust parsing
- Snapshot each ordered repeat callback result

## 0.18.4 - 2026-12-28

### Changed
- Updated YamPdf Core to 0.17.4.

## 0.18.3 - 2026-12-28

### Compatibility
- Updated YamPdf Core to 0.17.3.

### Fixed

- Pin the npm README to the certified TypeScript source
- Bind Rust and Python package docs to certified source
- Package SPDX license metadata on Python 3.8

## 0.18.2 - 2026-12-28

### Changed
- Updated YamPdf Core to 0.17.2.

## 0.18.1 - 2026-12-27

### Changed
- Updated YamPdf Core to 0.17.1.

## 0.18.0 - 2026-12-27

### Compatibility
- Updated YamPdf Core to 0.17.0.
- Changed production dependency requirements or locked versions.

### Added

- Report the application installed by each distribution

### Fixed

- Validate render options for every batch document

## 0.17.1 - 2026-12-27

### Changed
- Updated YamPdf Core to 0.16.1.

## 0.17.0 - 2026-12-27

### Changed
- Updated YamPdf Core to 0.16.0.
- Changed production dependency requirements or locked versions.

## 0.16.2 - 2026-12-20

### Compatibility
- Changed production dependency requirements or locked versions.

### Fixed

- Align SDK setup with managed first-use renderer policy

## 0.16.1 - 2026-12-20

### Fixed

- Verify real engine cache before packaged Preview proof

## 0.16.0 - 2026-12-20

### Compatibility
- Updated YamPdf Core to 0.15.0.
- Changed production dependency requirements or locked versions.

### Added

- Resolve contextual managed engine once after job validation

### Fixed

- Preserve installed engine cache defaults for relative jobs

## 0.15.1 - 2026-12-20

### Changed
- Updated YamPdf Core to 0.14.1.

## 0.15.0 - 2026-12-20

### Compatibility
- Updated YamPdf Core to 0.14.0.
- Changed production dependency requirements or locked versions.

### Added

- Report native file merge metadata on opt-in

## 0.14.2 - 2026-12-16

### Changed
- Updated YamPdf Core to 0.13.1.

## 0.14.1 - 2026-12-16

### Added

- Show evidence-backed SDK setup in Preview and Docs

### Fixed

- Enforce nonempty PDF worker results

## 0.14.0 - 2026-12-16

### Compatibility
- Updated YamPdf Core to 0.13.0.
- Changed production dependency requirements or locked versions.
- Changed: bindings/ts/src/index.ts::interface:InspectResult, bindings/ts/src/index.ts::type:NeutralRenderJob.

### Changed

- Declare installed SDK rendering operations

### Fixed

- Reject unsupported neutral render operations
- Validate PDF inspection worker results
- Align batch and count-repeat wire constraints

## 0.14.0-alpha.1 - 2026-12-15

### Compatibility
- Updated YamPdf Core to 0.13.0-alpha.1.
- Changed: bindings/ts/src/index.ts::interface:InspectResult, bindings/ts/src/index.ts::type:NeutralRenderJob.

### Changed

- Declare installed SDK rendering operations

### Fixed

- Reject unsupported neutral render operations
- Validate PDF inspection worker results

## 0.13.1 - 2026-12-15

### Changed
- Updated YamPdf Core to 0.12.2.

## 0.13.0 - 2026-12-15

### Compatibility
- Updated YamPdf Core to 0.12.1.
- Changed: bindings/ts/src/index.ts::function:repeat, bindings/ts/src/index.ts::type:NeutralRenderJob.

### Fixed

- Validate repeat modes and callback failures
- Preserve byte-only render results
- Diagnose unsupported catalog inspection

## 0.12.0 - 2026-12-15

### Compatibility
- Updated YamPdf Core to 0.12.0.
- Changed production dependency requirements or locked versions.
- Added: bindings/ts/src/index.ts::interface:CatalogInspection, bindings/ts/src/index.ts::interface:InspectOptions.
- Changed: bindings/ts/src/index.ts::function:inspect, bindings/ts/src/index.ts::interface:InspectResult.

### Added

- Formalize opt-in catalog inspection contract
- Expose opt-in catalog inspection

### Fixed

- Unify declaration build configuration

## 0.11.10 - 2026-12-15

### Changed
- Updated YamPdf Core to 0.11.3.

## 0.11.9 - 2026-12-14

### Changed
- Updated YamPdf Core to 0.11.2.

## 0.11.8 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.11.1.

### Fixed

- Provision the pinned renderer before candidate smoke
- Reuse verified native npm staging for SDK proofs

## 0.11.7 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.11.0.
- Changed production dependency requirements or locked versions.

### Fixed

- Bound HTML and stylesheet source staging
- Normalize offline provisioning values

## 0.11.6 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.10.3.

### Added

- Add offline package download reports and collection

### Fixed

- Restrict worker subprocess environments
- Share the restricted worker environment with Python and PHP

## 0.11.5 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.10.2.

### Fixed

- Prefer certified workers over legacy native packages

## 0.11.4 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.10.2.

### Changed

- Bound memory used to verify cached npm workers

## 0.11.3 - 2026-12-13

### Compatibility
- Updated YamPdf Core to 0.10.2.
- Changed production dependency requirements or locked versions.

### Added

- Provision verified workers on first use
- Certify a single npm SDK with versioned release workers

## 0.11.2 - 2026-12-13

### Changed
- Updated YamPdf Core to 0.10.2.

## 0.11.1 - 2026-12-13

### Compatibility
- Updated YamPdf Core to 0.10.1.
- Changed production dependency requirements or locked versions.

### Fixed

- Bundle and verify locked native source notices
- Reap ordinary worker descendants after synchronous Linux timeouts

## 0.11.0 - 2026-12-13

### Compatibility
- Updated YamPdf Core to 0.10.0.
- Changed production dependency requirements or locked versions.

### Changed

- Derive bounded repeat geometry contract from schema
- Declare public SDK render execution in the capability catalog

### Fixed

- Preserve exact Preview repeat counts
- Keep file-backed repeat outside Preview HTTP
- Allow explicit repeat destinations in the job schema

## 0.10.2 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.2.

## 0.10.1 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.1.

## 0.10.0 - 2026-12-12

### Compatibility
- Updated YamPdf Core to 0.9.0.
- Changed: bindings/ts/src/index.ts::interface:PageArrangementOptions.

### Added

- Install the matching native worker with npm
- Collate page selections using the shared page order
- Expose PDF collation in adapters and copyable examples

## 0.9.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.8.0.
- Added: bindings/ts/src/index.ts::function:arrangePages, bindings/ts/src/index.ts::interface:PageArrangementOptions, bindings/ts/src/index.ts::interface:PageSelection.

## 0.8.2 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.1.

## 0.8.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.1.

## 0.8.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.0.
- Added: bindings/ts/src/index.ts::function:renderJob, bindings/ts/src/index.ts::function:signPdf, bindings/ts/src/index.ts::function:signPdfBytes, bindings/ts/src/index.ts::function:verifySignatures, bindings/ts/src/index.ts::function:verifySignaturesBytes, bindings/ts/src/index.ts::interface:SignatureSigningOptions, bindings/ts/src/index.ts::interface:VerifiedSignature, bindings/ts/src/index.ts::interface:VerifySignaturesResult, bindings/ts/src/index.ts::type:NeutralRenderJob, bindings/ts/src/index.ts::type:SignatureKind, bindings/ts/src/index.ts::type:SignatureVerificationOptions.
- Changed: bindings/ts/src/index.ts::type:PdfBytes.

## 0.7.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.6.1.

## 0.7.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.6.0.

## 0.6.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.5.0.
- Added: bindings/ts/src/index.ts::function:mergeFiles, bindings/ts/src/index.ts::interface:FileMergeOptions.

## 0.5.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.4.0.

## 0.4.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.3.0.
- Added: bindings/ts/src/index.ts::function:mergeBytes, bindings/ts/src/index.ts::type:PdfBytes.

## 0.3.2 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.2.2.

## 0.3.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.2.1.

## 0.3.0 - 2026-12-10

### Changed
- Updated YamPdf Core to 0.2.0.
- Added: bindings/ts/src/index.ts::type:ImageOptimization, bindings/ts/src/version.service.ts::function:version, bindings/ts/src/version.service.ts::interface:YamPdfVersion.
- Changed: bindings/ts/src/index.ts::function:save.

## 0.2.1 - 2026-12-04

### Changed
- Updated YamPdf Core to 0.1.1.
- Added: bindings/ts/src/version.service.ts::function:version, bindings/ts/src/version.service.ts::interface:YamPdfVersion.
