# Repository test cache lifecycle

`bun run cache:inventory` reports repository cache entries without changing them.
`bun run cache:prune` removes only eligible entries owned by this mechanism.
Neither command scans or deletes product worker/Chromium/Sass caches, release
receipts, checkpoints, package archives, DelendAI worktrees or arbitrary `/tmp`
files. Legacy unmarked Cargo output remains untouched.

The shared Git repository determines the root. Only these immediate namespaces
are eligible:

- `.cache/yampdf/all-targets/<64-hex-input-fingerprint>`
- `.cache/yampdf/generated-test-tmp/fixture-<UUID>`

Each entry requires an exact bounded `.yampdf-cache-owner.json` record matching
its repository, kind, key and current user. Unknown entries, symlinks, foreign
ownership, special files and trees exceeding inspection limits are preserved.
Inspection never follows a symlink. Unsafe roots cause refusal. Inventory order
and retention tie-breaking are deterministic.

The current Rust fingerprint and one most recent owned fingerprint are retained;
other fingerprints require at least 24 hours since their last use before removal.
Recent fixtures receive the same grace. Active fixture process identity includes
Linux process start time, protecting against PID reuse. Missing activity proof
preserves entries. Fixtures created by this helper are for bounded synchronous
tests; they must not launch detached children that outlive their owning test.

On Linux, stable kernel lock files live outside deletable entries under
`.cache/yampdf/repository-cache-locks`. Cargo checks hold an exclusive lock for
the entire command; pruning takes the same lock nonblocking and rechecks the
policy under it. A busy target is preserved even if its owner record looks dead.
An independent bounded scan of same-user Linux process arguments also protects
a target still used by an orphaned Cargo/compiler process. Unavailable process
proof preserves the target. The small lock files remain to avoid replacing an inode still held by a caller.
A clean tracked Rust input fingerprint shares its target; dirty inputs, unavailable
locks, and legacy unmarked targets use owned disposable fixture directories.
These are removed in `finally` on normal completion, with abandoned directories
eligible for later cleanup. No automatic adoption of pre-existing caches occurs.

The all-target check invokes safe cleanup after its locked compiler command.
Cleanup failures are reported without changing a successful compiler result.
All ownership, path and retention policy is defined in
`tools/scripts/cache/repository-cache.service.ts`, rather than duplicated in
release scripts. Explicit pruning and automatic post-check pruning share that
service. Unsupported platforms preserve cache entries; shared Cargo locking is
used only when Linux `flock` is available. Other platforms retain the existing
OS temporary directory fallback and its immediate `finally` cleanup. This is repository maintenance, not a
runtime SDK eviction policy.
