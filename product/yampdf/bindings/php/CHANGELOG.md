# YamPdf PHP binding — changelog

Format: Keep a Changelog; versioning: SemVer.
Every entry is written by the YamPdf Release Engine from the release plan (distribution registry: packagist);
nothing here is typed by hand.

## 0.17.1 - 2026-12-29

### Changed
- Updated YamPdf Core to 0.19.0.
- Changed production dependency requirements or locked versions.

## 0.17.0 - 2026-12-29

### Changed
- the neutral contract / worker protocol changed

## 0.16.3 - 2026-12-28

### Changed
- Updated YamPdf Core to 0.17.4.

## 0.16.2 - 2026-12-28

### Fixed

- Allow the verified system sandbox helper on Linux

## 0.16.1 - 2026-12-27

### Compatibility
- Updated YamPdf Core to 0.17.0.
- Changed production dependency requirements or locked versions.

### Changed

- Adopt the certified v0.45.0 worker manifest for PHP
- Record the adopted core in the generated PHP runtime facts

## 0.16.0 - 2026-12-27

### Changed
- the neutral contract / worker protocol changed

## 0.15.0 - 2026-12-27

### Changed
- Changed production dependency requirements or locked versions.

## 0.14.0 - 2026-12-20

### Compatibility
- Changed production dependency requirements or locked versions.
- Changed: bindings/php/src/functions.php::function:compose, bindings/php/src/functions.php::function:mergeFiles.

### Fixed

- Support SDK syntax on PHP 7.4+
- Certify 7.4 syntax and platform cache paths
- Keep catches compatible with PHP 7.4
- Align mac engine cache and Windows paths

## 0.13.1 - 2026-12-20

### Compatibility
- Updated YamPdf Core to 0.15.0.
- Changed production dependency requirements or locked versions.

### Fixed

- Adopt certified managed-renderer worker

## 0.13.0 - 2026-12-20

### Fixed

- Preserve installed engine cache defaults for relative jobs

## 0.12.0 - 2026-12-20

### Changed
- the neutral contract / worker protocol changed

## 0.11.3 - 2026-12-16

### Added

- Show evidence-backed SDK setup in Preview and Docs

## 0.11.2 - 2026-12-16

### Changed

- Declare installed SDK rendering operations

### Fixed

- Reject unsupported neutral render operations

## 0.11.2-alpha.1 - 2026-12-15

### Changed

- Declare installed SDK rendering operations

### Fixed

- Reject unsupported neutral render operations

## 0.11.1 - 2026-12-15

### Fixed

- Preserve byte-only render results

## 0.11.0 - 2026-12-15

### Compatibility
- Changed: bindings/php/src/functions.php::function:inspect.

### Added

- Expose opt-in catalog inspection

### Fixed

- Report an older worker without catalog support

## 0.10.7 - 2026-12-15

### Added

- Provision the certified worker on first Composer use

### Fixed

- Defer installed worker setup until the first call
- Certify worker setup across Composer vendor layouts

## 0.10.6 - 2026-12-14

### Changed
- Updated YamPdf Core to 0.11.2.

## 0.10.5 - 2026-12-14

### Changed
- Updated YamPdf Core to 0.11.1.

## 0.10.4 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.11.0.
- Changed production dependency requirements or locked versions.

### Fixed

- Honor the SDK Sass cache and bound activation metadata

## 0.10.3 - 2026-12-14

### Compatibility
- Updated YamPdf Core to 0.10.3.

### Fixed

- Share the restricted worker environment with Python and PHP
- Use monotonic worker deadlines

## 0.10.2 - 2026-12-13

### Changed
- Updated YamPdf Core to 0.10.2.

## 0.10.1 - 2026-12-13

### Changed
- Updated YamPdf Core to 0.10.1.

## 0.10.0 - 2026-12-13

### Compatibility
- Updated YamPdf Core to 0.10.0.
- Changed production dependency requirements or locked versions.

### Changed

- Declare public SDK render execution in the capability catalog

## 0.9.2 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.2.

## 0.9.1 - 2026-12-12

### Changed
- Updated YamPdf Core to 0.9.1.

## 0.9.0 - 2026-12-12

### Compatibility
- Updated YamPdf Core to 0.9.0.
- Changed: bindings/php/src/functions.php::function:arrangePages.

### Added

- Expose PDF collation in adapters and copyable examples

### Fixed

- Resolve explicit worker paths from the caller

## 0.8.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.8.0.
- Added: bindings/php/src/functions.php::function:arrangePages.

## 0.7.2 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.1.

## 0.7.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.1.

## 0.7.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.7.0.
- Added: bindings/php/src/functions.php::function:renderJob, bindings/php/src/functions.php::function:signPdf, bindings/php/src/functions.php::function:signPdfBytes, bindings/php/src/functions.php::function:verifySignatures, bindings/php/src/functions.php::function:verifySignaturesBytes.

## 0.6.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.6.1.

## 0.6.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.6.0.

## 0.5.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.5.0.
- Added: bindings/php/src/functions.php::function:mergeFiles.
- Changed: bindings/php/src/Client.php::function:call.

## 0.4.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.4.0.

## 0.3.0 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.3.0.
- Added: bindings/php/src/functions.php::function:mergeBytes.

## 0.2.2 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.2.2.

## 0.2.1 - 2026-12-11

### Changed
- Updated YamPdf Core to 0.2.1.

## 0.2.0 - 2026-12-10

### Changed
- Updated YamPdf Core to 0.2.0.
- Added: bindings/php/src/Client.php::function:parseFrames, bindings/php/src/functions.php::function:absolutePath, bindings/php/src/functions.php::function:version.
- Changed: bindings/php/src/functions.php::function:save.

## 0.1.1 - 2026-12-04

### Changed
- Updated YamPdf Core to 0.1.1.
- Added: bindings/php/src/functions.php::function:version.
