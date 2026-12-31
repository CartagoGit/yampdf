# YamPdf Rust core — changelog

Format: Keep a Changelog; versioning: SemVer.
Every entry is written by the YamPdf Release Engine from the release plan (distribution registry: crates.io);
nothing here is typed by hand.

## 0.19.8 - 2026-12-31

### Changed
- Changed production dependency requirements or locked versions.

## 0.19.7 - 2026-12-30

### Changed

- Restore undersized static CSS sheet edges without scaling or moving printed marks
- Keep static sheet inspection optional when Chromium rejects the probe

## 0.19.6 - 2026-12-30

### Changed

- Compress bounded page dictionaries in multi-page memory merges

### Fixed

- Share bounded dictionary compression across repeat and merge

## 0.19.5 - 2026-12-30

### Changed

- Share identical font resource maps across merged pages

## 0.19.4 - 2026-12-30

### Changed

- Reuse identical embedded TrueType programs across merged PDFs

## 0.19.3 - 2026-12-30

### Changed

- Reuse plain standard fonts during memory and file merges

## 0.19.2 - 2026-12-30

### Fixed

- Preserve native supervisor status on three-stream Deno hosts

## 0.19.1 - 2026-12-29

### Fixed

- Reject PDFs that disagree with explicit page size

## 0.19.0 - 2026-12-29

### Fixed

- Reject invalid physical PDF dimensions
- Validate geometry in its final units
- Preserve direct dimension syntax

## 0.18.0 - 2026-12-28

### Fixed

- Align render length and stylesheet schema with Rust parsing

## 0.17.4 - 2026-12-28

### Fixed

- Allow the verified system sandbox helper on Linux
- Reject inherited Chromium sandbox helpers
- Verify and protect the Ubuntu runner sandbox path

## 0.17.3 - 2026-12-28

### Fixed

- Bind Rust and Python package docs to certified source
- Package SPDX license metadata on Python 3.8

## 0.17.2 - 2026-12-28

### Fixed

- Link the archive to Pages and exact examples

## 0.17.1 - 2026-12-27

### Fixed

- Preserve semantic tags and searchable resume text

## 0.17.0 - 2026-12-27

### Added

- Install the native PDF CLI through Cargo
- Report the application installed by each distribution

### Fixed

- Validate render options for every batch document

## 0.16.1 - 2026-12-27

### Compatibility
- Changed production dependency requirements or locked versions.

### Changed

- Ship a relocatable CMake package and gate its C and C++ consumers

## 0.16.0 - 2026-12-27

### Compatibility
- Changed production dependency requirements or locked versions.

### Added

- Add native PDF CLI mode to worker

## 0.15.0 - 2026-12-20

### Compatibility
- Changed production dependency requirements or locked versions.

### Added

- Provision verified Chromium in private managed cache
- Resolve contextual managed engine once after job validation

### Fixed

- Reject unusable repeat destinations before provisioning
- Create managed cache leaves with private ACLs
- Keep cache ACL checks object-specific
- Bind cache DACL to current user SID
- Fall back from unsafe Windows source cache
- Harden native Windows path resolution

## 0.14.1 - 2026-12-20

### Changed

- Bound streamed file merge page tree fanout

## 0.14.0 - 2026-12-20

### Compatibility
- Changed production dependency requirements or locked versions.

### Added

- Report native file merge metadata on opt-in

### Fixed

- Update CSS parser and compatible native dependencies
- Bound Chromium startup and classify early exits

## 0.13.1 - 2026-12-16

### Fixed

- Report missing Chromium without a policy label

## 0.13.0 - 2026-12-16

### Fixed

- Reject unsupported neutral render operations
- Explain Chromium setup to installed SDK consumers
- Preserve template margins when setting page size
- Enforce offline policy and recycle intervals across render batches
- Align batch and count-repeat wire constraints

## 0.13.0-alpha.1 - 2026-12-15

### Fixed

- Reject unsupported neutral render operations
- Explain Chromium setup to installed SDK consumers
- Preserve template margins when setting page size
- Enforce offline policy and recycle intervals across render batches

## 0.12.2 - 2026-12-15

### Added

- Preserve editable fields during PDF certification

### Changed

- Release parsed PDF before detached CMS verification

### Fixed

- Validate capability sources against the job schema
- Reap the owned browser on Linux ARM64

## 0.12.1 - 2026-12-15

### Fixed

- Resolve bounded form catalog references

## 0.12.0 - 2026-12-15

### Added

- Add bounded inspect metadata and form names
- Inspect bounded page labels
- Inspect bounded bookmark destinations
- Inspect bounded attachment descriptors
- Formalize opt-in catalog inspection contract
- Traverse bounded nested name trees
- Bound nested catalog trees

### Changed

- Share bounded catalog tree budget

### Fixed

- Bound opt-in catalog inspection
- Skip catalog traversal for regular inspect
- Bound catalog form traversal by references
- Cap catalog traversal entries
- Reuse page index for bookmark targets
- Preserve inspect result compatibility for catalog opt-in
- Bound catalog metadata and preserve inspect ABI
- Bound catalog graph inputs and output bytes
- Reject oversized catalog text at boundaries
- Bound every catalog form entry
- Bound catalog tree references

## 0.11.3 - 2026-12-15

### Changed

- Buffer bulk PDF staging writes

### Fixed

- Preserve text AcroForms in file-backed merges

## 0.11.2 - 2026-12-14

### Fixed

- Publish saved PDFs atomically with private staging

## 0.11.1 - 2026-12-14

### Changed
- Changed production dependency requirements or locked versions.

## 0.11.0 - 2026-12-14

### Compatibility
- Changed production dependency requirements or locked versions.

### Changed

- Honor scoped proxy and custom roots for runtime downloads

### Fixed

- Honor the SDK Sass cache and bound activation metadata
- Reject activation reparse points on Windows
- Normalize Windows Sass argv paths
- Refuse aliased extended Sass paths
- Bound HTML and stylesheet source staging
- Account for the Sass input actually staged

## 0.10.3 - 2026-12-14

### Compatibility
- Changed production dependency requirements or locked versions.

### Added

- Centralize verified target manifest
- Provision verified runtime on first use

### Fixed

- Create private cache before locking
- Secure existing cache and lock paths
- Share the restricted worker environment with Python and PHP

## 0.10.2 - 2026-12-13

### Fixed

- Round inspected page geometry after scaling
- Preserve browser stylesheet origins for CSS variables

## 0.10.1 - 2026-12-13

### Compatibility
- Changed production dependency requirements or locked versions.

### Changed

- Preserve declared CSS file origins in private render snapshots

### Fixed

- Preserve scoped PDF links in each repeated copy
- Bound managed browser provisioning downloads
- Reap ordinary worker descendants after synchronous Linux timeouts
- Wait for the current Chromium document

## 0.10.0 - 2026-12-13

### Compatibility
- Changed production dependency requirements or locked versions.

### Added

- Stream exact large PDF repeats with bounded output
- Expose bounded file-backed repeat through the local worker

### Changed

- Share bounded PDF staging and track the writer cursor
- Report bounded source geometry for file repeats
- Derive bounded repeat geometry contract from schema
- Clip visible PDF geometry to the inherited media box

### Fixed

- Preserve exact Preview repeat counts
- Keep file-backed repeat outside Preview HTTP
- Allow explicit repeat destinations in the job schema
- Refresh the yanked Serde lockfile family

## 0.9.2 - 2026-12-12

### Changed

- Preserve effective PDF versions across rebuilt catalogs
- Preserve effective PDF versions in compose and repeat

### Fixed

- Serialize engine provisioning with a portable kernel lock

## 0.9.1 - 2026-12-12

### Fixed

- Resolve indirect inherited page properties
- Retain verifier process ownership while draining output
- Separate Sass discovery and staging limits

## 0.9.0 - 2026-12-12

### Added

- Collate page selections using the shared page order
- Own Windows browser processes from creation

### Changed

- Share managed Chrome target metadata and test resolution
- Keep Unix verifier pipe ownership typed

### Fixed

- Drain verifier output without a Unix reader race
- Verify new binaries through the owned version process
- Write only the selected page closure when splitting
- Preserve valid indirect links when splitting
- Preserve the inherited MediaBox when repeating pages
- Bound Sass capture and preserve private relative staging
- Share checked page ancestry and compose indirect content

## 0.8.0 - 2026-12-11

### Changed
- the neutral contract / worker protocol changed

## 0.7.1 - 2026-12-11

### Changed
- implementation + package changed, public API and contract unchanged

## 0.7.0 - 2026-12-11

### Changed
- the neutral contract / worker protocol changed

## 0.6.1 - 2026-12-11

### Changed
- implementation + package changed, public API and contract unchanged

## 0.6.0 - 2026-12-11

### Changed
- the neutral contract / worker protocol changed

## 0.5.0 - 2026-12-11

### Changed
- the neutral contract / worker protocol changed

## 0.4.0 - 2026-12-11

### Changed
- the neutral contract / worker protocol changed

## 0.3.0 - 2026-12-11

### Changed
- the neutral contract / worker protocol changed

## 0.2.2 - 2026-12-11

### Changed
- implementation + package changed, public API and contract unchanged

## 0.2.1 - 2026-12-11

### Changed
- implementation + dependencies + package changed, public API and contract unchanged

## 0.2.0 - 2026-12-10

### Changed
- the neutral contract / worker protocol changed

## 0.1.1 - 2026-12-04

### Changed
- implementation + dependencies + package changed, public API and contract unchanged
