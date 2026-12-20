---
id: f-7bf04cfb
title: "Adopt certified managed first-use workers in the Go SDK"
kind: feat
status: ready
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
- **Status**: pending
- **Files**: `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/go/README.md`, `new:product/yampdf/bindings/go/worker-assets.json`, `new:product/yampdf/bindings/go/worker_assets.go`, `new:product/yampdf/bindings/go/worker_assets_test.go`
- **Gate**: type
- **Decisions**: Adopt the exact tracked PHP worker manifest for v0.37.0/core0.15.0, use stdlib embedded manifest with strict platform mapping, Linux libc detection via OS evidence, fail closed for ambiguity. Preserve explicit and adjacent worker precedence. New without worker is inert; only valid render provisions, other operations verify warm cache without downloads. Private user cache, bounded HTTPS approved redirects, digest/length checks, temporary file and atomic activation with verified concurrent winner. No downloads when offline. Tests use synthetic manifests/cache and transport. Verify actual public installed Go consumer after release as a follow-up.
- acceptance:
  - "Run `go test ./...` in the existing toolbox with controlled parallelism; verify inert creation, explicit precedence, platform and digest validation, offline cold refusal and warm reuse, atomic cleanup and redirect refusal."
  - "Run `bun run validate` and record actual evidence; publish only through later certified release and verify public install plus real PDF."

## acceptance

- Run `go test ./...` in the existing toolbox with controlled parallelism; verify inert creation, explicit precedence, platform and digest validation, offline cold refusal and warm reuse, atomic cleanup and redirect refusal.
- Run `bun run validate` and record actual evidence; publish only through later certified release and verify public install plus real PDF.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T21:46:59.810Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-7bf04cfb-all-G2/go-managed-worker"}
