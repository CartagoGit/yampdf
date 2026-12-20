---
id: c09142
title: "Recolor the editor chrome of this workspace with a dark burgundy palette"
kind: chore
status: done
type: proposal
track: quality
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T13:06:06.491Z
shipped-in:
  - "744e676da19ad51da4ae1d12e354d194c24d9170"
---

# c09142 — Recolor the editor chrome of this workspace with a dark burgundy palette

## goal

The workspace editor chrome of the YamPdf repository reads as a dark burgundy (wine) instead of the previous violet, so the window matches the PDF product it hosts.

## why

The owner asked for it directly on 2026-12-20: the purple Peacock palette made the workspace look unrelated to the product. A burgundy chrome is the visual match for a PDF tool. The previous violet settings were lost because the shared checkout resets uncommitted paths; this change lands through a unit so it survives.

## non-goals

- Do not change the base VS Code color theme: workbench.colorTheme stays absent so the owner keeps whichever theme they chose.
- Do not touch the product brand palette used by the shipped surfaces.
- Do not change any build, test or runtime behavior.

## slices

- global_gate: none

### S1 — Recolor the workspace editor chrome in burgundy
- **Status**: done
- **Files**: `.vscode/settings.json`
- **Gate**: none
- **Decisions**: Only the Peacock accent and the workbench.colorCustomizations keys change; the base color theme is left to the owner.
- acceptance:
  - "Run `node -e "JSON.parse(require('fs').readFileSync('.vscode/settings.json','utf8'))"`: the file parses as JSON."
  - "Run `bun run validate`: the gate passes and the file keeps the files.associations, files.watcherExclude, search.exclude and files.exclude entries it had before."
- shipped-in: `744e676da19a`
- review-state: done
- review-implementer: minimax-m3.1-flash
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 744e676da19a, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Exact node JSON parse command exited 0 on delivered .vscode/settings.json. (2) bun run validate passed; delivered diff only adds Peacock and workbench color keys after existing files.associations, watcher, search and exclude settings. — Independent review: inspected exact delivered settings diff, verified JSON parse and validate PASS; base settings entries remain unchanged.

## acceptance

- Run `node -e "JSON.parse(require('fs').readFileSync('.vscode/settings.json','utf8'))"`: the file parses as JSON.
- Run `bun run validate`: the gate passes and the file keeps the files.associations, files.watcherExclude, search.exclude and files.exclude entries it had before.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":118773,"agent":"minimax-m3.1-flash","at":"2026-12-20T13:06:13.246Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/minimax-m3.1-flash/c09142-all/editor-theme-burgundy","wallMs":118773}
