# Risk and decision register (initial ADR)

States: A = product agreement; P = architecture proposal to validate; E = excluded from v1. Do not confuse with implementation.

| ID | Status | Decision |
|---|---|---|
| ADR-001 | A | Importable dependency, no mandatory CLI/server or daemon |
| ADR-002 | A | Public functions, optional classes; a single core |
| ADR-003 | A | No own CSS engine and no own/mandatory interpolation syntax |
| ADR-004 | P | Rust + CDP + PDF backend; validate a real binary, do not pin libraries prematurely |
| ADR-005 | P | Private worker initially; C ABI as universal boundary; FFI depending on tests |
| ADR-006 | A | Batches, physical sizes and composition; no silent scaling/rasterization |
| ADR-007 | P | Verified engine updates, TTL, pinned/offline, core not self-replaced |
| ADR-008 | A | Ignored cache; no automatic data capture |
| ADR-009 | P | TS/JS, PHP, Python first; small matrix, expansion by demand |
| ADR-010 | E | Full preview before core, framework interpreters, universal browser support |
| ADR-011 | P | MVP trusted content; hostile-content security is a separate gate |

| Risk | Impact | Action and stop signal |
|---|---|---|
| Chromium startup | High | Measure installed cold/warm and batch; do not promise ms without evidence |
| Incomplete print CSS | High | Real fixtures, publish capabilities and limitations, do not invent CSS |
| Chrome for Testing security | Critical | Trusted-content restriction, sandbox and patches; do not enable hostile HTML without a validated backend |
| System dependencies (libc, fonts, libraries) | High | Clean-machine test, actionable messages, explicit targets |
| Compromised updater | Critical | TUF/signatures, version lock, expiration, revocation, secure CI |
| Visual changes due to updates | High | pin, visual regression, per-job version; reproducibility not byte-identity |
| PHP FFI/proc_open disabled | High | Do not hide the restriction; alternative adapter when available |
| Multiplicative CI/SDK | High | Declarative matrix, tests per change, maintainers, limited releases |
| Malicious/signed/form PDFs | High | Limits and sandbox; document property loss or reject |
| Physical precision and barcodes | High | Real boxes, no scaling, independent measurement; printer tolerance separate |
| Licenses/registry/name | High | Verification before redistribution/publication; do not assume permissions |
| Market already covered | Medium/high | Compare with direct Chromium, Gotenberg/Playwright and existing libraries, measure convenience |
| Preview scope creep | High | Later phase; prove usefulness; do not interpret frameworks |
| Sensitive data in cache/diagnostics | High | No persistence by default, permissions, quotas, no document logs |

## Questions S0 must close with evidence
- Which Chromium distribution works on demand, with acceptable sandbox, licenses and dependencies on the initial targets?
- How long does one label, 100, 1000 take and consume; how much does worker vs FFI add compared to direct Chromium?
- Which PDF backend preserves pages and resources with mixed sizes, and how is composition implemented?
- Which local package format allows installing and using in Node/Bun, PHP and Python without privileged scripts or toolchain?
- What is the real dimensional tolerance of the chosen path? Which print CSS properties fail?
- What security/update and distribution can be maintained with the available resources?

Record results in new numbered ADRs with alternatives, sources, commands, environment, evidence, decision and consequences. If there is no evidence, mark pending; do not turn assumptions into support requirements.
