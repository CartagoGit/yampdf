# YamPdf Go SDK — changelog

Format: Keep a Changelog; versioning: SemVer.
Every entry is written by the YamPdf Release Engine from the release plan (distribution registry: go-modules);
nothing here is typed by hand.

## 0.2.13 - 2026-12-28

### Fixed

- Support htmlFile with managed Go and .NET workers

## 0.2.12 - 2026-12-28

### Fixed

- Allow the verified system sandbox helper on Linux

## 0.2.11 - 2026-12-28

### Compatibility
- Updated YamPdf Core to 0.17.1.
- Changed production dependency requirements or locked versions.

### Fixed

- Adopt Core 0.17.1 for Go and .NET

## 0.2.10 - 2026-12-27

### Changed
- implementation + package changed, public API and contract unchanged

## 0.2.9 - 2026-12-20

### Added

- Lazily provision certified managed workers

### Fixed

- Provision native worker for first valid PDF operation
- Enforce managed worker cache ownership and ACL safety

## 0.2.8 - 2026-12-20

### Changed
- Updated YamPdf Core to 0.15.0.

## 0.2.7 - 2026-12-20

### Compatibility
- Updated YamPdf Core to 0.14.1.

### Added

- Expose verified compiled language operation examples

## 0.2.6 - 2026-12-20

### Changed
- Updated YamPdf Core to 0.14.0.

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
- Added: bindings/go/api.snapshot.json::symbol:Bookmark, bindings/go/api.snapshot.json::symbol:Bookmark.Page, bindings/go/api.snapshot.json::symbol:Bookmark.Title, bindings/go/api.snapshot.json::symbol:CatalogInspection, bindings/go/api.snapshot.json::symbol:CatalogInspection.Attachments, bindings/go/api.snapshot.json::symbol:CatalogInspection.Bookmarks, bindings/go/api.snapshot.json::symbol:CatalogInspection.FormNames, bindings/go/api.snapshot.json::symbol:CatalogInspection.FormNamesTruncated, bindings/go/api.snapshot.json::symbol:CatalogInspection.Metadata, bindings/go/api.snapshot.json::symbol:CatalogInspection.PageLabels, bindings/go/api.snapshot.json::symbol:Client.InspectWithOptions, bindings/go/api.snapshot.json::symbol:InspectOptions, bindings/go/api.snapshot.json::symbol:InspectOptions.IncludeCatalog, bindings/go/api.snapshot.json::symbol:InspectResult, bindings/go/api.snapshot.json::symbol:InspectResult.BoxesMM, bindings/go/api.snapshot.json::symbol:InspectResult.Catalog, bindings/go/api.snapshot.json::symbol:InspectResult.Encrypted, bindings/go/api.snapshot.json::symbol:InspectResult.Pages.

### Added

- Expose opt-in catalog inspection

## 0.1.16 - 2026-12-15

### Changed
- Updated YamPdf Core to 0.11.3.

## 0.1.15 - 2026-12-14

### Changed
- Updated YamPdf Core to 0.11.2.

## 0.1.14 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.11.1.

### Fixed

- Allow dotnet casing sentinel in Windows fixture

## 0.1.13 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.11.0.

### Changed

- Exercise SDK worker allowlists on Windows

### Fixed

- Restrict Go Java and .NET worker environments
- Respect platform-specific worker environment keys

## 0.1.12 - 2026-12-14

### Changed
- Updated YamPdf Core to 0.10.3.

## 0.1.11 - 2026-12-13

### Changed
- Updated YamPdf Core to 0.10.2.

## 0.1.10 - 2026-12-13

### Changed
- Updated YamPdf Core to 0.10.1.

## 0.1.9 - 2026-12-13

### Compatibility
- Updated YamPdf Core to 0.10.0.

### Changed

- Rehearse the same Go and NuGet artifacts across runtime versions
- Verify catalog runtimes and preserve the Go test floor

## 0.1.8 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.2.

## 0.1.7 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.1.

## 0.1.6 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.0.

## 0.1.5 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.8.0.

## 0.1.4 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.1.

## 0.1.3 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.0.

## 0.1.2 - 2026-12-11

### Compatibility
- Updated YamPdf Core to 0.6.1.

### Added

- Generate local Go and .NET worker examples

## 0.1.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.6.1.

## 0.1.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.6.0.
- Added: bindings/go/api.snapshot.json::symbol:Client, bindings/go/api.snapshot.json::symbol:Client.Inspect, bindings/go/api.snapshot.json::symbol:Client.Merge, bindings/go/api.snapshot.json::symbol:Client.MergeBytes, bindings/go/api.snapshot.json::symbol:Client.MergeFiles, bindings/go/api.snapshot.json::symbol:Client.Render, bindings/go/api.snapshot.json::symbol:Client.Save, bindings/go/api.snapshot.json::symbol:Config, bindings/go/api.snapshot.json::symbol:Config.Timeout, bindings/go/api.snapshot.json::symbol:Config.WorkerPath, bindings/go/api.snapshot.json::symbol:Diagnostic, bindings/go/api.snapshot.json::symbol:Diagnostic.Code, bindings/go/api.snapshot.json::symbol:Diagnostic.Error, bindings/go/api.snapshot.json::symbol:Diagnostic.Message, bindings/go/api.snapshot.json::symbol:Diagnostic.Operation, bindings/go/api.snapshot.json::symbol:FileMergeOptions, bindings/go/api.snapshot.json::symbol:FileMergeOptions.DeadlineMS, bindings/go/api.snapshot.json::symbol:FileMergeOptions.Overwrite, bindings/go/api.snapshot.json::symbol:Job, bindings/go/api.snapshot.json::symbol:New.
