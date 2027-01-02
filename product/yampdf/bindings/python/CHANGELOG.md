# YamPdf Python binding — changelog

Format: Keep a Changelog; versioning: SemVer.
Every entry is written by the YamPdf Release Engine from the release plan (distribution registry: pypi);
nothing here is typed by hand.

## 0.18.8 - 2026-12-31

### Changed
- Updated YamPdf Core to 0.19.8.

## 0.18.7 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.7.

## 0.18.6 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.6.

## 0.18.5 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.5.

## 0.18.4 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.4.

## 0.18.3 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.3.

## 0.18.2 - 2026-12-30

### Changed
- Updated YamPdf Core to 0.19.2.

## 0.18.1 - 2026-12-29

### Changed
- Updated YamPdf Core to 0.19.1.
- Changed production dependency requirements or locked versions.

## 0.18.0 - 2026-12-29

### Changed
- Updated YamPdf Core to 0.19.0.
- Changed production dependency requirements or locked versions.

## 0.17.5 - 2026-12-28

### Compatibility
- Updated YamPdf Core to 0.18.0.
- Changed production dependency requirements or locked versions.

### Fixed

- Snapshot each ordered repeat callback result

## 0.17.4 - 2026-12-28

### Compatibility
- Updated YamPdf Core to 0.17.4.

### Fixed

- Allow the verified system sandbox helper on Linux

## 0.17.3 - 2026-12-28

### Compatibility
- Updated YamPdf Core to 0.17.3.
- Changed production dependency requirements or locked versions.

### Fixed

- Bind Rust and Python package docs to certified source
- Package SPDX license metadata on Python 3.8

## 0.17.2 - 2026-12-28

### Changed
- Updated YamPdf Core to 0.17.2.

## 0.17.1 - 2026-12-27

### Changed
- Updated YamPdf Core to 0.17.1.

## 0.17.0 - 2026-12-27

### Changed
- Updated YamPdf Core to 0.17.0.
- Changed production dependency requirements or locked versions.

## 0.16.1 - 2026-12-27

### Changed
- Updated YamPdf Core to 0.16.1.

## 0.16.0 - 2026-12-27

### Changed
- Updated YamPdf Core to 0.16.0.
- Changed production dependency requirements or locked versions.

## 0.15.0 - 2026-12-20

### Compatibility
- Updated YamPdf Core to 0.15.0.
- Changed production dependency requirements or locked versions.

### Fixed

- Preserve installed engine cache defaults for relative jobs

## 0.14.1 - 2026-12-20

### Changed
- Updated YamPdf Core to 0.14.1.

## 0.14.0 - 2026-12-20

### Changed
- Updated YamPdf Core to 0.14.0.
- Changed production dependency requirements or locked versions.

## 0.13.1 - 2026-12-16

### Changed
- Updated YamPdf Core to 0.13.1.

## 0.13.0 - 2026-12-16

### Compatibility
- Changed: bindings/python/src/yampdf/client.py::def:repeat.

### Added

- Show evidence-backed SDK setup in Preview and Docs

### Fixed

- Enforce nonempty PDF worker results
- Validate repeat inputs before worker resolution

## 0.12.3 - 2026-12-16

### Compatibility
- Updated YamPdf Core to 0.13.0.
- Changed production dependency requirements or locked versions.

### Added

- Provision the pinned platform worker on demand

### Changed

- Declare installed SDK rendering operations
- Defer worker provisioning modules until use

### Fixed

- Reject unsupported neutral render operations
- Validate PDF inspection worker results
- Close worker pipes on every Linux exit path

## 0.12.3-alpha.1 - 2026-12-15

### Compatibility
- Updated YamPdf Core to 0.13.0-alpha.1.
- Changed production dependency requirements or locked versions.

### Added

- Provision the pinned platform worker on demand

### Changed

- Declare installed SDK rendering operations
- Defer worker provisioning modules until use

### Fixed

- Reject unsupported neutral render operations
- Validate PDF inspection worker results

## 0.12.2 - 2026-12-15

### Changed
- Updated YamPdf Core to 0.12.2.

## 0.12.1 - 2026-12-15

### Compatibility
- Updated YamPdf Core to 0.12.1.

### Fixed

- Preserve byte-only render results
- Diagnose unsupported catalog inspection

## 0.12.0 - 2026-12-15

### Compatibility
- Updated YamPdf Core to 0.12.0.
- Changed production dependency requirements or locked versions.
- Added: bindings/python/src/yampdf/client.py::class:CatalogInspection, bindings/python/src/yampdf/client.py::class:InspectResult.
- Changed: bindings/python/src/yampdf/client.py::def:inspect.

### Added

- Expose opt-in catalog inspection

## 0.11.7 - 2026-12-15

### Changed
- Updated YamPdf Core to 0.11.3.

## 0.11.6 - 2026-12-14

### Changed
- Updated YamPdf Core to 0.11.2.

## 0.11.5 - 2026-12-14

### Changed
- Updated YamPdf Core to 0.11.1.

## 0.11.4 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.11.0.
- Changed production dependency requirements or locked versions.

### Fixed

- Honor the SDK Sass cache and bound activation metadata

## 0.11.3 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.10.3.

### Fixed

- Share the restricted worker environment with Python and PHP

## 0.11.2 - 2026-12-13

### Changed
- Updated YamPdf Core to 0.10.2.

## 0.11.1 - 2026-12-13

### Compatibility
- Updated YamPdf Core to 0.10.1.

### Fixed

- Reap ordinary worker descendants after synchronous Linux timeouts

## 0.11.0 - 2026-12-13

### Compatibility
- Updated YamPdf Core to 0.10.0.
- Changed production dependency requirements or locked versions.

### Changed

- Declare public SDK render execution in the capability catalog

## 0.10.2 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.2.

## 0.10.1 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.1.

## 0.10.0 - 2026-12-12

### Compatibility
- Updated YamPdf Core to 0.9.0.
- Changed: bindings/python/src/yampdf/client.py::def:arrange_pages.

### Added

- Expose PDF collation in adapters and copyable examples

### Fixed

- Honor caller worker and save paths

## 0.9.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.8.0.
- Added: bindings/python/src/yampdf/client.py::class:PageSelection, bindings/python/src/yampdf/client.py::def:arrange_pages.

## 0.8.2 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.1.

## 0.8.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.1.

## 0.8.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.0.
- Added: bindings/python/src/yampdf/client.py::class:VerifiedSignature, bindings/python/src/yampdf/client.py::class:VerifySignaturesResult, bindings/python/src/yampdf/client.py::def:render_job, bindings/python/src/yampdf/client.py::def:sign_pdf, bindings/python/src/yampdf/client.py::def:sign_pdf_bytes, bindings/python/src/yampdf/client.py::def:verify_signatures, bindings/python/src/yampdf/client.py::def:verify_signatures_bytes.

## 0.7.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.6.1.

## 0.7.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.6.0.

## 0.6.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.5.0.
- Added: bindings/python/src/yampdf/client.py::def:merge_files.

## 0.5.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.4.0.

## 0.4.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.3.0.
- Added: bindings/python/src/yampdf/client.py::def:merge_bytes.

## 0.3.2 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.2.2.

## 0.3.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.2.1.

## 0.3.0 - 2026-12-10

### Changed
- Updated YamPdf Core to 0.2.0.
- Added: bindings/python/src/yampdf/client.py::class:ImageOptimization, bindings/python/src/yampdf/client.py::def:parse_frames, bindings/python/src/yampdf/client.py::def:version.

## 0.2.1 - 2026-12-04

### Changed
- Updated YamPdf Core to 0.1.1.
- Added: bindings/python/src/yampdf/client.py::def:version.
