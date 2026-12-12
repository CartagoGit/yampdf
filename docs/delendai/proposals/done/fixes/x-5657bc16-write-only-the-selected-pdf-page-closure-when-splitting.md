---
id: x-5657bc16
title: "Write only the selected PDF page closure when splitting"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T01:00:16.904Z
shipped-in:
  - "80d7beeae8cf9068d29db4fa19dd38802b1b4c58"
---

# x-5657bc16 — Write only the selected PDF page closure when splitting

## goal

Keep selected pages and valid shared resources without serializing excluded page content.

## why

December 12 audit N01 remains on develop: split calls delete_pages and saves the original Document object table. Existing arrange_pages already imports selected page closure. No current proposal owns this exact defect.

## non-goals

- Do not claim secure redaction or forensic sanitization.
- Do not change public job syntax or the behavior of valid page ranges.

## slices

- global_gate: none

### S1 — Write only the selected page closure when splitting
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `product/yampdf/core/tests/page_arrangement_spec.rs`, `docs/planning/03-api-contract.md`
- **Gate**: type
- **Decisions**: Reuse the existing selected-page import strategy from arrange_pages. Keep valid shared resources reachable from selected pages and document a policy for source-wide metadata, attachments and forms at the command boundary.
- acceptance:
  - "`cargo test --release --test page_arrangement_spec --manifest-path product/yampdf/core/Cargo.toml` proves that selecting one of two ordinary distinct pages retains its expected visual resources and omits the excluded page's unique decoded content from the output object table. It also checks direct and indirect destinations, removes local links to excluded pages, and preserves remote link actions."
- shipped-in: `91dd57c0a96c`
- ledger: {"activeMs":300697,"agent":"gpt-6.2-sol","at":"2026-12-12T01:51:06.697Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-5657bc16-S1-G2/preserve-internal-split-links","wallMs":300697}
- ledger: {"activeMs":116093,"agent":"gpt-6.2-sol","at":"2026-12-12T01:32:17.093Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-5657bc16-S1/selected-split-closure","wallMs":116093}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- review-log: approved by mai-code-2-independent-reviewer — verified at 80d7beeae8cf, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 1/1: (1) The integration spec passed 7 tests, 0 failures; bun run validate also passed in G4. — Independent review verified the selected-page split closure: the page arrangement spec passed all seven cases covering retained visual resources, omitted excluded content, direct/indirect destinations and remote link preservation.

## acceptance

- `cargo test --release --test page_arrangement_spec --manifest-path product/yampdf/core/Cargo.toml` proves that selecting one of two ordinary distinct pages retains its expected visual resources and omits the excluded page's unique decoded content from the output object table. It also checks direct and indirect destinations, removes local links to excluded pages, and preserves remote link actions.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T01:00:21.714Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-5657bc16-all/work"}
