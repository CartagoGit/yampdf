# YamPdf Ruby SDK — changelog

Format: Keep a Changelog; versioning: SemVer.
Every entry is written by the YamPdf Release Engine from the release plan (distribution registry: rubygems);
nothing here is typed by hand.

## 0.1.4 - 2026-12-28

### Fixed

- Expose the Ruby SDK and its package documentation

## 0.1.3 - 2026-12-28

### Fixed

- Allow the verified system sandbox helper on Linux

## 0.1.2 - 2026-12-28

### Added

- Verify ordinary RubyGems consumers in the public matrix

### Fixed

- Verify private candidate identity from its source catalog

## 0.1.1 - 2026-12-28

### Fixed

- Pin the packaged contract documentation link

## 0.1.0 - 2026-12-28

### Compatibility
- Added: bindings/ruby/api.snapshot.json::constant:YamPdf::CONTRACT_VERSION, bindings/ruby/api.snapshot.json::constant:YamPdf::VERSION, bindings/ruby/api.snapshot.json::constant:YamPdf::WORKER_PROTOCOL_VERSION, bindings/ruby/api.snapshot.json::constructor:YamPdf::Client.new, bindings/ruby/api.snapshot.json::constructor:YamPdf::Error.new, bindings/ruby/api.snapshot.json::function:YamPdf.render, bindings/ruby/api.snapshot.json::method:YamPdf::Client#execute, bindings/ruby/api.snapshot.json::method:YamPdf::Client#inspect_pdf, bindings/ruby/api.snapshot.json::method:YamPdf::Client#merge, bindings/ruby/api.snapshot.json::method:YamPdf::Client#render, bindings/ruby/api.snapshot.json::method:YamPdf::Client#render_batch, bindings/ruby/api.snapshot.json::method:YamPdf::Client#repeat, bindings/ruby/api.snapshot.json::method:YamPdf::Error#code, bindings/ruby/api.snapshot.json::method:YamPdf::Error#operation.

### Changed

- Qualify the Ruby SDK against the shared native worker
- Stage a read-only RubyGems candidate and offline consumer workflow
- Verify Ruby candidate ownership across teardown and input errors
- Record the staged Ruby publisher and independent geometry proof
- Bind the Ruby gem rehearsal to a CycloneDX inventory

### Fixed

- Bind the versioned Ruby gem to its admitted source worker

## Unreleased

- Add a Ruby client for the shared native worker and a single installable gem candidate.
