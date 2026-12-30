# Browser inspection smoke test

The browser smoke helper now applies UTF-8 output encoding after the caller's spawn options. This preserves the declared string result and fixes the TypeScript error in [the earlier certification run](https://github.com/CartagoGit/yampdf/actions/runs/52639512200).

The first fix at `59d7c894d` and the resumed fix at `ff80febde` have identical Git trees. The resumed unit passed type checking, repository validation and inspection of the single-page fixture in the pinned browser before integration at `7b9685fc5`. The smoke test covers page counting through the in-memory Rust adapter. It does not exercise HTML printing.

The former tip `5f8515385` differed from the integration only in proposal status. The reconciliation retains both histories and verifies that the merge tree equals its first parent, preserving the review state of `x-45369cd9`. Reproduce the checks with `bun run typecheck`, `bun run validate` and `bun tools/scripts/wasm/browser-inspect.script.ts`.
