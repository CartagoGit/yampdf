---
id: f-7bf04cfb
title: "Adopt certified managed first-use workers in the Go SDK"
kind: feat
status: review
type: proposal
track: product
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T21:46:53.649Z
---

# f-7bf04cfb — Adopt certified managed first-use workers in the Go SDK

## goal

Make the Go module usable through ordinary import and rendering without manually installing native workers.

## why

Go v0.2.8 is accessible through the public module proxy but New currently rejects missing configured or adjacent worker. Python and PHP already use verified worker manifests. The Go module should adopt the same eight-target source, lazy resolution, cache integrity, bounded downloads and offline semantics.

## non-goals

- No publication or claims that unexecuted platform tests pass.
- Do not change explicit worker selection or the neutral job contract.

## slices

- global_gate: none

### S1 — Embed certified worker manifest and lazily provision Go workers
- **Status**: review
- **Files**: `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/go/README.md`, `new:product/yampdf/bindings/go/worker-assets.json`, `new:product/yampdf/bindings/go/worker_assets.go`, `new:product/yampdf/bindings/go/worker_assets_test.go`, `new:product/yampdf/bindings/go/worker_cache_unix.go`, `new:product/yampdf/bindings/go/worker_cache_windows.go`, `new:product/yampdf/bindings/go/worker_cache_other.go`
- **Gate**: type
- **Decisions**: Native worker can be provisioned on the first valid operation of any kind; import and construction remain inert. The core provisions browser only for HTML rendering. Preserve explicit and adjacent precedence, exact manifest, offline failure, safe activation and cache verification.
- acceptance:
  - "Run `go test ./...` in the existing toolbox with controlled parallelism; verify inert creation, explicit precedence, platform and digest validation, offline cold refusal and warm reuse, atomic cleanup and redirect refusal."
  - "Run `bun run validate` and record actual evidence; publish only through later certified release and verify public install plus real PDF."
- shipped-in: `732b0285d651`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `go test ./...` in the existing toolbox with controlled parallelism; verify inert creation, explicit precedence, platform and digest validation, offline cold refusal and warm reuse, atomic cleanup and redirect refusal.
- Run `bun run validate` and record actual evidence; publish only through later certified release and verify public install plus real PDF.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1376275,"agent":"gpt-6.2-sol","at":"2026-12-20T21:46:59.810Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-7bf04cfb-all-G2/go-managed-worker","wallMs":4555275}
