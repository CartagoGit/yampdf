# YamPdf Java SDK — changelog

Format: Keep a Changelog; versioning: SemVer.
Every entry is written by the YamPdf Release Engine from the release plan (distribution registry: maven-central);
nothing here is typed by hand.

## 0.3.8 - 2026-12-28

### Fixed

- Allow the verified system sandbox helper on Linux

## 0.3.7 - 2026-12-28

### Fixed

- Version and package the exact Java SDK guide

## 0.3.6 - 2026-12-28

### Fixed

- Make Java release archives reproducible

## 0.3.5 - 2026-12-27

### Fixed

- Publish exact candidate SCM tag and source

## 0.3.4 - 2026-12-27

### Fixed

- Use the verified Maven Central namespace

## 0.3.3 - 2026-12-21

### Fixed

- Complete strict Javadoc and package discovery metadata
- Describe only supported SDK operations

## 0.3.2 - 2026-12-20

### Added

- Lazily provision certified native worker

### Fixed

- Reject replaceable cache ancestors
- Reject unsafe cached executable permissions and Windows ancestors
- Secure cache roots and prove first PDF-only operation

## 0.3.1 - 2026-12-20

### Changed
- Updated YamPdf Core to 0.15.0.

## 0.3.0 - 2026-12-20

### Compatibility
- Updated YamPdf Core to 0.14.1.
- Added: bindings/java/api.snapshot.json::method:io.yampdf.YamPdfClient.mergeFiles(java.util.List,java.nio.file.Path), bindings/java/api.snapshot.json::method:io.yampdf.YamPdfClient.mergeFiles(java.util.List,java.nio.file.Path,boolean,int), bindings/java/api.snapshot.json::method:io.yampdf.YamPdfClient.render(java.lang.String), bindings/java/api.snapshot.json::method:io.yampdf.YamPdfClient.renderBatch(java.lang.String), bindings/java/api.snapshot.json::method:io.yampdf.YamPdfClient.renderNeutral(java.lang.String), bindings/java/api.snapshot.json::method:io.yampdf.YamPdfClient.repeat(java.lang.String).

### Added

- Add destination-backed file merge
- Expose bounded neutral render, batch and repeat APIs
- Expose verified compiled language operation examples

### Fixed

- Resolve native Windows destination receipt paths

## 0.2.6 - 2026-12-20

### Compatibility
- Updated YamPdf Core to 0.14.0.

### Fixed

- Update Jackson Core and verified artifact digest
- Reject missing and duplicate worker response status

## 0.2.5 - 2026-12-16

### Changed
- Updated YamPdf Core to 0.13.1.

## 0.2.4 - 2026-12-16

### Added

- Show evidence-backed SDK setup in Preview and Docs

## 0.2.3 - 2026-12-16

### Changed
- Updated YamPdf Core to 0.13.0.

## 0.2.3-alpha.1 - 2026-12-15

### Changed
- Updated YamPdf Core to 0.13.0-alpha.1.

## 0.2.2 - 2026-12-15

### Changed
- Updated YamPdf Core to 0.12.2.

## 0.2.1 - 2026-12-15

### Compatibility
- Updated YamPdf Core to 0.12.1.

### Fixed

- Diagnose unsupported catalog inspection

## 0.2.0 - 2026-12-15

### Compatibility
- Updated YamPdf Core to 0.12.0.
- Added: bindings/java/api.snapshot.json::method:io.yampdf.YamPdfClient.inspect(java.nio.file.Path,boolean).

### Fixed

- Expose bounded catalog inspection as an opt-in

## 0.1.13 - 2026-12-15

### Changed
- Updated YamPdf Core to 0.11.3.

## 0.1.12 - 2026-12-14

### Changed
- Updated YamPdf Core to 0.11.2.

## 0.1.11 - 2026-12-14

### Changed
- Updated YamPdf Core to 0.11.1.

## 0.1.10 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.11.0.

### Fixed

- Restrict Go Java and .NET worker environments

## 0.1.9 - 2026-12-14

### Changed
- Updated YamPdf Core to 0.10.3.

## 0.1.8 - 2026-12-13

### Changed
- Updated YamPdf Core to 0.10.2.

## 0.1.7 - 2026-12-13

### Changed
- Updated YamPdf Core to 0.10.1.

## 0.1.6 - 2026-12-13

### Compatibility
- Updated YamPdf Core to 0.10.0.

### Changed

- Prepare Java metadata and API documentation for Maven Central

### Fixed

- Distinguish the installed worker filename on Windows

## 0.1.5 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.2.

## 0.1.4 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.1.

## 0.1.3 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.0.

## 0.1.2 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.8.0.

## 0.1.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.1.

## 0.1.0 - 2026-12-11

### Compatibility
- Updated YamPdf Core to 0.7.0.
- Added: bindings/java/api.snapshot.json::constructor:io.yampdf.YamPdfClient(), bindings/java/api.snapshot.json::constructor:io.yampdf.YamPdfClient(java.nio.file.Path), bindings/java/api.snapshot.json::constructor:io.yampdf.YamPdfClient(java.nio.file.Path,java.time.Duration), bindings/java/api.snapshot.json::method:io.yampdf.YamPdfClient.inspect(java.nio.file.Path), bindings/java/api.snapshot.json::method:io.yampdf.YamPdfClient.merge(java.util.List), bindings/java/api.snapshot.json::method:io.yampdf.YamPdfClient.mergeBytes(java.util.List), bindings/java/api.snapshot.json::method:io.yampdf.YamPdfException.code(), bindings/java/api.snapshot.json::method:io.yampdf.YamPdfException.operation(), bindings/java/api.snapshot.json::type:io.yampdf.YamPdfClient, bindings/java/api.snapshot.json::type:io.yampdf.YamPdfException.

### Added

- Add an offline native worker client
- Bundle the offline Java SDK and MCP guide

### Fixed

- Update Maven compiler and pin Jackson LTS together
