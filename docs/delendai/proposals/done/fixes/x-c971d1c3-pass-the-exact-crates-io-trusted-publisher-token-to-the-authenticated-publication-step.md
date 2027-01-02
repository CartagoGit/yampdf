---
id: x-c971d1c3
title: "Pass the exact crates.io trusted publisher token to the authenticated publication step"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T22:38:14.094Z
shipped-in:
  - "87792cc67"
---

# x-c971d1c3 — Pass the exact crates.io trusted publisher token to the authenticated publication step

## goal

Correct the certified crates.io workflow's future OIDC publication handoff without exposing the short-lived token to admission, bootstrap, consumer or artifact steps.

## why

Independent free DeepSeek review of delivering merge 1a68a83adeeb87d723e42db1a8ed2bdbe4f59edc found a blocking defect in f-671e2fe8. The pinned rust-lang/crates-io-auth-action v1.0.6 (3268eb413133e2960fa4ae0e963ca76380c54cd9) exposes output token without exporting CARGO_REGISTRY_TOKEN. The workflow currently assigns no step id and omits the OIDC publish-step credential mapping; crates-publication.script.ts expects CARGO_REGISTRY_TOKEN and fails closed before any registry write. Bootstrap secrets are mapped correctly. Official pinned action metadata confirms outputs.token at https://raw.githubusercontent.com/rust-lang/crates-io-auth-action/3268eb413133e2960fa4ae0e963ca76380c54cd9/action.yml. The present workflow parser only checks ordering, so all previous synthetic tests passed despite the missing connection. Review evidence is retained in .cache/yampdf/checkpoints/release-0.40.0/review-free-crates.log.

## non-goals

- No changes to bootstrap token handling, released component versions, historical tags, external publication or current hosted bootstrap run.
- Do not inspect credentials, start an OIDC exchange, or write registry state while authoring this correction.

## slices

- global_gate: none

### S1 — Connect scoped OIDC token output and reject incomplete or broadened wiring
- **Status**: done
- **Files**: `.github/workflows/publish-crates.yml`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`
- **Gate**: type
- **Decisions**: Give the existing pinned identity exchange an explicit stable step id; map only its token output into CARGO_REGISTRY_TOKEN on the following oidc-only publisher step, preserving exact same-run candidate admission, bootstrap-only secret, protected main environment and public consumer isolation. Extend the canonical parsed YAML workflow audit to require the exact exchange id and output mapping, bootstrap secret identity and no other job or step receiving CARGO_REGISTRY_TOKEN. Mutation tests reject missing exchange id, wrong output, accidental persistent bootstrap secret in oidc, and token exposure to admission. No real credentials or hosted writes in tests.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/package/crates-publication.spec.ts`; workflow audit must reject each malformed token handoff and valid guarded workflows must pass."
  - "Run `bun run validate` and `git diff --check`; retain owner authorization guards and exact certified archive/public proof behavior. Verify current pinned upstream action metadata rather than assuming environment export."
- shipped-in: `cf93fd2fb44e`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 87792cc67, validate exit 0 and tests 36/37 claimed, no recorded run cited; acceptance 2/2: (1) exact focused workflow and crates suites pass 36/37 with one unrelated core-parser skip; malformed token handoff mutations and valid workflow all pass (2) checkpoint crates-oidc-correction-validate.log and crates-oidc-rejoined-validate.log are PASS, typecheck log is clean, git diff --check is clean, and pinned ac… — Independent review of canonical merge 87792cc67; scoped OIDC output is wired only to the oidc publisher and audit rejects broadened exposure. No source changes.

## acceptance

- Run `bun test tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/package/crates-publication.spec.ts`; workflow audit must reject each malformed token handoff and valid guarded workflows must pass.
- Run `bun run validate` and `git diff --check`; retain owner authorization guards and exact certified archive/public proof behavior. Verify current pinned upstream action metadata rather than assuming environment export.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":392062,"agent":"gpt-6.2-sol","at":"2026-12-20T22:38:24.938Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-c971d1c3-all-G2/crates-oidc-output-fix","wallMs":392062}
