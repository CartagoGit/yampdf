---
id: f-4456881a
title: "Qualify an installable Ruby SDK and stage its RubyGems distribution"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T21:07:15.477Z
---

# f-4456881a — Qualify an installable Ruby SDK and stage its RubyGems distribution

## goal

Package one idiomatic YamPdf gem that installs with RubyGems or Bundler, runs the shared Rust worker, and has independent versioning and certified distribution evidence.

## why

The owner configured a pending RubyGems publisher for yampdf and wants first-class installation per ecosystem. YamPdf currently has no Ruby binding or RubyGems delivery route. Start implementation after the currently supported ecosystems are qualified.

## non-goals

- No new PDF implementation, Rails-specific gem, Node prerequisite, runtime service, or platform-specific gem names.
- No RubyGems upload, owner-account action, credential change, or production deployment from this proposal.

## slices

- global_gate: none

### S1 — Implement the Ruby adapter against the shared worker contract
- **Status**: review
- **Files**: `new:product/yampdf/bindings/ruby/yampdf.gemspec`, `new:product/yampdf/bindings/ruby/lib/yampdf.rb`, `new:product/yampdf/bindings/ruby/lib/yampdf/client_service.rb`, `new:product/yampdf/bindings/ruby/lib/yampdf/worker_service.rb`, `new:product/yampdf/bindings/ruby/lib/yampdf/version_constant.rb`, `new:product/yampdf/bindings/ruby/test/client_spec.rb`, `new:product/yampdf/bindings/ruby/README.md`, `new:product/yampdf/bindings/ruby/CHANGELOG.md`, `new:product/yampdf/bindings/ruby/lib/yampdf/worker_assets_service.rb`, `new:product/yampdf/bindings/ruby/lib/yampdf/worker_environment_constant.rb`, `tools/scripts/bindings/worker-environment.script.ts`, `docker/toolbox/Dockerfile`, `libs/benchmark-contract/toolbox-evidence.service.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`
- **Gate**: none
- **Decisions**: Keep inert import and Bundler integration on Ruby stdlib and reuse the neutral job, error and worker provisioning semantics. Start with the same applicable managed native targets as version-matched SDKs. Derive and verify canonical worker artifact identity and use the explicit worker override for offline provisioning.
Set required_ruby_version from installation and contract evidence on the oldest practical supported version and on current MRI Ruby. Use a single gem with an explicit file allowlist, docs metadata, license and immutable source links. See https://guides.rubygems.org/specification-reference/.
- acceptance:
  - "Scenario: An isolated Ruby application builds and installs the gem, requires yampdf, and runs shared render, repeat, inspect, merge and malformed-input contract fixtures without Node; the independent PDF oracle confirms geometry and pages."
  - "Scenario: Installed gem import performs no provisioning, cold default render uses the admitted worker, disconnected warm render succeeds, and timeout and cleanup do not leave owned processes or scratch directories."
- shipped-in: `72b60b3c7d36`
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Stage an independently versioned gem and an isolated publication plan
- **Status**: review
- **Files**: `releases/components.json`, `releases/distribution.json`, `releases/compatibility.json`, `releases/state.json`, `docs/distribution.md`, `docs/planning/support-matrix.json`, `new:tools/scripts/package/ruby-registry-candidate.script.ts`, `new:tools/scripts/package/ruby-registry-candidate.spec.ts`, `new:.github/workflows/publish-rubygems.yml`
- **Gate**: none
- **Decisions**: Extend the existing release catalog and toolbox rather than adding a second release engine, repository or image. Keep package source, SBOM, digest and native worker evidence bound to one candidate. Record the intended protected workflow and environment without granting registry-write capability.
Before any later authorized first upload, recheck the owner-confirmed pending publisher, its immutable owner claim, the exact workflow and environment and the signed origin mechanism. See https://guides.rubygems.org/trusted-publishing/.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-registry-candidate.spec.ts` and `bun run validate` to verify version, metadata, source, gem allowlist, digests and denial of a registry write."
  - "Scenario: An offline RubyGems and Bundler consumer uses the same candidate gem archive and produces verifiable render evidence on proven runtime/platform combinations."
- shipped-in: `585186a9d722`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Scenario: An isolated Ruby application builds and installs the gem, requires yampdf, and runs shared render, repeat, inspect, merge and malformed-input contract fixtures without Node; the independent PDF oracle confirms geometry and pages.
- Scenario: Installed gem import performs no provisioning, cold default render uses the admitted worker, disconnected warm render succeeds, and timeout and cleanup do not leave owned processes or scratch directories.
- Run `bun test tools/scripts/package/ruby-registry-candidate.spec.ts` and `bun run validate` to verify version, metadata, source, gem allowlist, digests and denial of a registry write.
- Scenario: An offline RubyGems and Bundler consumer uses the same candidate gem archive and produces verifiable render evidence on proven runtime/platform combinations.

## S1 implementation evidence

The first locally built gem installed with RubyGems on MRI 3.1.2 and with Bundler on MRI 3.1.2 and 4.1.0. All three consumers ran on Linux x64 glibc in the project toolbox with Node absent from their PATH. An isolated import with networking disabled left the worker cache absent. The cold RubyGems consumer acquired the exact worker from YamPdf v0.45.0 and verified its SHA-256. Both Bundler consumers installed the same gem and invoked the verified worker with networking disabled.

The installed client exercised the shared label and invalid-operation fixtures, real render, repeat, renderBatch, inspect and merge, and a timed-out worker with a descendant. Independent qpdf and Poppler measurements confirmed 1, 3, 2 and 4 output pages and the expected label text and geometry. No partial worker download remained. Ruby 3.1.2 is the proven compatibility floor on this platform. The gem candidate still carries the internal 0.0.0 version until the Release Engine assigns its independent component version.

The opt-in `ruby-qualification` target uses a pinned Debian Ruby layer and the pinned official MRI 4.1.0 image. The default toolbox target has no Ruby layer. All 21 benchmark runner tests, the generated worker environment check, TypeScript checking and journaled DelendAI validation passed.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1877354,"agent":"gpt-6.2-sol","at":"2026-12-27T21:07:23.069Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-4456881a-all-G3/ruby-sdk-distribution","wallMs":10450285}
