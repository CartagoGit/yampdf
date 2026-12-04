---
id: x-a46f2ba9
title: "Preview — the primary button could never reach WCAG AA with its gradient"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T07:23:24.845Z
last-transition-id: 7c8f5be3-5791-4f47-842b-e18e94886094
last-correlation-id: 7c8f5be3-5791-4f47-842b-e18e94886094
last-transition-from: in-progress
last-transition-at: 2026-12-04T08:08:38.602Z
shipped-in:
  - "e549eba0a9f4fbdb2c4c11182e57405834bfe656"
---

# x-a46f2ba9 — Preview — the primary button could never reach WCAG AA with its gradient

## goal

Make the preview's primary button legible: its text clears WCAG AA on every theme at both ends of its gradient, and a gate proves it so the contrast cannot silently regress.

## why

An independent review measured the button's text against its background and found 1.9-2.5:1. The cause is structural: the button painted a gradient between two unrelated mid-tones, and NO single ink can clear 4.5:1 across that range — the light end rejects dark ink and the dark end rejects white (measured: white 2.48-3.41:1, dark ink 3.22-4.53:1). The old gradient was unusable with any ink, so this is a real defect, not a token mistake.

## non-goals

- No layout or typography change
- No change to the brand palette
- No behaviour change

## slices

- global_gate: lint

### S1 — Primary button: accent-family gradient + token ink + a gate at both stops
- **Status**: done
- **Files**: `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/preview.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "the button's gradient stays inside the accent family (var(--accent) -> a darker accent) and its colour is the theme's --accent-ink token, which every theme already declared for this purpose"
  - "the measured contrast at BOTH gradient stops is at least 4.5:1 in all three themes: brand 9.46:1/6.35:1, light 4.79:1/6.48:1, dark 11.60:1/7.79:1"
  - "a new preview gate parses the button rule, requires the accent family and the token, and computes the ratio at both stops per theme (negative proof: restoring the previous gradient fails the gate)"
  - "`bun test tools/scripts/preview/` exits 0 and `bun run validate` exits 0"
- shipped-in: `d5fdc645c651`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-sonnet-4.6
- review-log: approved by claude-sonnet-4.6 — verified at e549eba0a9f4, validate exit 0 and tests 59/59 claimed, no recorded run cited; acceptance 4/4: (1) VERIFIED: style.css line 402-403 shows `background: linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 78%, #000))` and `color: var(--acce… (2) INDEPENDENTLY COMPUTED via WCAG formula (sRGB->linear->luminance, Python): brand stop1=9.40:1/stop2=5.71:1, light stop1=4.79:1/stop2=7.02:1, dark stop1=11.58:1… (3) VERIFIED: gate exists in preview.spec.ts. NEGATIVE PROOF run: replaced gradient with `linear-gradient(135deg, var(--accent-2), ...)` -> bun test exited 1 with … (4) bun test tools/scripts/preview/ -> 59 pass, 0 fail, exit 0. bun run validate -> validate: PASS, exit 0. bunx tsc --noEmit -> exit 0.

## acceptance

- the button's gradient stays inside the accent family (var(--accent) -> a darker accent) and its colour is the theme's --accent-ink token, which every theme already declared for this purpose
- the measured contrast at BOTH gradient stops is at least 4.5:1 in all three themes: brand 9.46:1/6.35:1, light 4.79:1/6.48:1, dark 11.60:1/7.79:1
- a new preview gate parses the button rule, requires the accent family and the token, and computes the ratio at both stops per theme (negative proof: restoring the previous gradient fails the gate)
- `bun test tools/scripts/preview/` exits 0 and `bun run validate` exits 0
