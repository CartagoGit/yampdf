---
id: x-baf45912
title: "Accept the exact ordered PDF frames from Ruby multi-range split jobs"
kind: fix
status: done
type: proposal
track: ruby
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T01:41:59.942Z
shipped-in:
  - "605b58f65d6a11f68af90fd436436e241acb97ec"
---

# x-baf45912 — Accept the exact ordered PDF frames from Ruby multi-range split jobs

## goal

Return every split PDF in request range order while preserving single-range execute results.

## why

Public Ruby 0.1.4 rejects the native worker multi-range split response because its parser accepts exactly one frame.

## non-goals

- No public API additions, package publication, documentation or other SDK changes.

## slices

- global_gate: none

### S1 — Bound split response parsing to the requested PDF count and prove malformed transport handling
- **Status**: done
- **Files**: `product/yampdf/bindings/ruby/lib/yampdf/worker_service.rb`, `product/yampdf/bindings/ruby/test/client_spec.rb`, `new:product/yampdf/bindings/ruby/test/worker_frames_spec.rb`
- **Gate**: type
- **Decisions**: For split derive the exact PDF frame count from the ranges; return a binary String for one range and an ordered array for multiple ranges. Preserve typed worker errors and reject incomplete, excess, invalid-length and wrong-kind frames. Use the existing offline Ruby qualification Docker image and explicit release-profile worker; no registry writes.
- acceptance:
  - "Run `ruby -I product/yampdf/bindings/ruby/lib product/yampdf/bindings/ruby/test/worker_frames_spec.rb` in the offline Ruby qualification toolbox; prove exact count/kind, binary payloads, malformed headers, partial/trailing frames and typed errors."
  - "Run `ruby product/yampdf/bindings/ruby/test/client_spec.rb` against a locally installed candidate gem with the explicit release-profile worker and verified engine in the offline toolbox; inspect split page counts and page geometry to prove requested range order and single-range compatibility."
  - "Run `bun run validate` and `git diff --check`."
- shipped-in: `f2de413b4713`
- ledger: {"activeMs":134000,"agent":"gpt-6.1-sol","at":"2027-01-02T03:16:08.183Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.1-sol/x-baf45912-S1/ruby-split-frames","wallMs":5195183}
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 605b58f65d6a, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 3/3: (1) The offline Ruby 4.1 decoder proof passed 30 checks, covering exact PDF frames, binary payloads, malformed and partial frames, trailing data and typed worker e… (2) The locally installed candidate source passed split client checks, with 8 independent qpdf geometry checks proving range order and single-range compatibility. (3) The Ruby 4.1 qualification proof reported validate exit 0 and diff check exit 0 for the integrated merged source. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: ruby-split/receipt.json, 30 decoder checks and offline installed tests with 8 independent inspections

## acceptance

- Run `ruby -I product/yampdf/bindings/ruby/lib product/yampdf/bindings/ruby/test/worker_frames_spec.rb` in the offline Ruby qualification toolbox; prove exact count/kind, binary payloads, malformed headers, partial/trailing frames and typed errors.
- Run `ruby product/yampdf/bindings/ruby/test/client_spec.rb` against a locally installed candidate gem with the explicit release-profile worker and verified engine in the offline toolbox; inspect split page counts and page geometry to prove requested range order and single-range compatibility.
- Run `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.1-sol","at":"2027-01-02T01:42:06.846Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.1-sol/x-baf45912-all/work"}
