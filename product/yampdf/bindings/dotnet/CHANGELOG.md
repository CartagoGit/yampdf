# YamPdf .NET SDK — changelog

Format: Keep a Changelog; versioning: SemVer.
Every entry is written by the YamPdf Release Engine from the release plan (distribution registry: nuget.org);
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

- Adopt managed worker on first render

### Fixed

- Verify managed first-use worker and installed package lifecycle
- Enforce cache ownership and ACL safety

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

### Fixed

- Reject image evidence in PDF-only rendering before launch

## 0.2.3 - 2026-12-16

### Compatibility
- Updated YamPdf Core to 0.13.0.

### Added

- Render neutral jobs through the verified .NET SDK

## 0.2.3-alpha.1 - 2026-12-15

### Compatibility
- Updated YamPdf Core to 0.13.0-alpha.1.

### Added

- Render neutral jobs through the verified .NET SDK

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
- Added: bindings/dotnet/api.snapshot.json::constructor:YamPdf.YamPdfClient.Bookmark(System.String, System.Int32?), bindings/dotnet/api.snapshot.json::constructor:YamPdf.YamPdfClient.CatalogInspection(System.Collections.Generic.Dictionary<System.String, System.String>, System.String[], System.Boolean, System.String[], YamPdf.YamPdfClient.Bookmark[], System.String[]), bindings/dotnet/api.snapshot.json::constructor:YamPdf.YamPdfClient.InspectOptions(System.Boolean), bindings/dotnet/api.snapshot.json::constructor:YamPdf.YamPdfClient.InspectResult(System.Int32, System.Collections.Generic.Dictionary<System.String, System.Double>[], System.Boolean, YamPdf.YamPdfClient.CatalogInspection), bindings/dotnet/api.snapshot.json::method:YamPdf.YamPdfClient.InspectDetailedAsync(System.String, YamPdf.YamPdfClient.InspectOptions, System.Threading.CancellationToken), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.Bookmark.Page(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.Bookmark.Title(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.CatalogInspection.Attachments(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.CatalogInspection.Bookmarks(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.CatalogInspection.FormNames(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.CatalogInspection.FormNamesTruncated(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.CatalogInspection.Metadata(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.CatalogInspection.PageLabels(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.InspectOptions.IncludeCatalog(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.InspectResult.BoxesMm(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.InspectResult.Catalog(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.InspectResult.Encrypted(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfClient.InspectResult.Pages(), bindings/dotnet/api.snapshot.json::type:YamPdf.YamPdfClient.Bookmark, bindings/dotnet/api.snapshot.json::type:YamPdf.YamPdfClient.CatalogInspection, bindings/dotnet/api.snapshot.json::type:YamPdf.YamPdfClient.InspectOptions, bindings/dotnet/api.snapshot.json::type:YamPdf.YamPdfClient.InspectResult.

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
- Compile generated dotnet environment policy
- Use packaged worker environment helper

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
- Added: bindings/dotnet/api.snapshot.json::constructor:YamPdf.YamPdfClient(System.String, System.TimeSpan?), bindings/dotnet/api.snapshot.json::constructor:YamPdf.YamPdfException(System.String, System.String, System.String, System.Exception), bindings/dotnet/api.snapshot.json::method:YamPdf.YamPdfClient.InspectAsync(System.String, System.Threading.CancellationToken), bindings/dotnet/api.snapshot.json::method:YamPdf.YamPdfClient.MergeAsync(System.Collections.Generic.IReadOnlyList<System.String>, System.Threading.CancellationToken), bindings/dotnet/api.snapshot.json::method:YamPdf.YamPdfClient.MergeBytesAsync(System.Collections.Generic.IReadOnlyList<System.ReadOnlyMemory<System.Byte>>, System.Threading.CancellationToken), bindings/dotnet/api.snapshot.json::method:YamPdf.YamPdfClient.MergeFilesAsync(System.Collections.Generic.IReadOnlyList<System.String>, System.String, System.Boolean, System.Int32, System.Threading.CancellationToken), bindings/dotnet/api.snapshot.json::method:YamPdf.YamPdfClient.RenderAsync(System.Text.Json.Nodes.JsonObject, System.Threading.CancellationToken), bindings/dotnet/api.snapshot.json::method:YamPdf.YamPdfClient.SaveAsync(System.ReadOnlyMemory<System.Byte>, System.String, System.Boolean, System.Threading.CancellationToken), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfException.Code(), bindings/dotnet/api.snapshot.json::property:YamPdf.YamPdfException.Operation(), bindings/dotnet/api.snapshot.json::type:YamPdf.YamPdfClient, bindings/dotnet/api.snapshot.json::type:YamPdf.YamPdfException.
