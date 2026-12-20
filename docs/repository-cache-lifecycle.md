# Repository test cache lifecycle

`bun run cache:inventory` reports repository cache entries without changing them.
`bun run cache:prune` removes only eligible entries owned by this mechanism.
Neither command scans or deletes product worker/Chromium/Sass caches,
DelendAI worktrees or arbitrary `/tmp` files. Historical checkpoints are inventoried
read-only. Only explicitly owned proof scratch with verified teardown and exact
registry candidate archives with publication evidence can be compacted. Release
receipts, unique historical proofs and legacy unmarked Cargo output remain untouched.

The shared Git repository determines the root. The ordinary Cargo and generated
test cache mechanism owns these immediate namespaces:

- `.cache/yampdf/all-targets/<64-hex-input-fingerprint>`
- `.cache/yampdf/generated-test-tmp/fixture-<UUID>`

Each entry requires an exact bounded `.yampdf-cache-owner.json` record matching
its repository, kind, key and current user. Unknown entries, symlinks, foreign
ownership, special files and trees exceeding inspection limits are preserved.
Inspection never follows a symlink. Unsafe roots cause refusal. Inventory order
and retention tie-breaking are deterministic.

The current Rust fingerprint and one most recent owned fingerprint are retained;
other safe inactive Cargo fingerprints are eligible immediately after their
owning command ends. Recent fixtures retain a separate 24-hour grace because
abandoned test evidence/process teardown can still need it. Active fixture process identity includes
Linux process start time, protecting against PID reuse. Missing activity proof
preserves entries. Fixtures created by this helper are for bounded synchronous
tests; they must not launch detached children that outlive their owning test.

On Linux, stable kernel lock files live outside deletable entries under
`.cache/yampdf/repository-cache-locks`. Cargo checks hold an exclusive lock for
the entire command; pruning takes the same lock nonblocking and rechecks the
policy under it. A busy target is preserved even if its owner record looks dead.
One bounded Linux process snapshot per inventory protects targets used by
orphaned Cargo/compiler processes through either arguments or `CARGO_TARGET_DIR`,
including split/joined `--target-dir` arguments and relative paths resolved
against that process’s working directory. The under-lock policy check takes a
fresh snapshot; a final fresh process snapshot follows tree preflight immediately
before deletion. Only relevant
cache identities are retained; environments, other keys and secret values are
never included in inventory, diagnostics or evidence. Unreadable or oversized
same-user compiler records preserve targets rather than implying inactivity.
Known noncompiler services denying environment access do not veto every cache;
zombie processes are ignored. Unknown command identity remains conservative.

Prunable marked entry directories must remain private (`0700`) and owned by
the invoking UID. Broader permissions or mixed ownership preserve the entry.
Process UID is read from bounded process status, including nondumpable processes
whose procfs directory ownership can differ. Other users’ environments are not
inspected. This is a single-owner repository cache policy: it does not claim to
coordinate privileged processes running as another UID. Shared multi-user trees
are ineligible for automatic pruning. The small lock files remain to avoid replacing an inode still held by a caller.
A clean tracked Rust input fingerprint shares its target; dirty inputs, unavailable
locks, and legacy unmarked targets use owned disposable fixture directories.
These are removed in `finally` on normal completion, with abandoned directories
eligible for later cleanup. No automatic adoption of pre-existing caches occurs.

Ordinary Rust build, test and parity entrypoints use the same owned target
namespace. A cache key combines clean tracked Rust inputs, host platform and
architecture, Cargo/rustc identity, profile and output-affecting build
environment and the relevant Cargo configuration bytes, including ancestor
and user configuration outside the tracked repository. Cargo serializes feature
variants under that key and keeps its normal fingerprints. The library, worker
and engine are staged from a successful build, then replaced at their existing
`product/yampdf/core/target/<profile>` paths under an independent canonical
profile lock, so different target fingerprints cannot interleave publication.
Every replacement is staged before the first rename. A rename failure restores
the previous output set; a failed rollback preserves its backup evidence. Engine
and image-corpus builds use the same route; package, candidate and signing
outputs keep their own lifecycle.

Dirty Rust inputs, an unsafe or unmarked cache, unavailable Linux `flock`,
custom toolchain configuration and non-Linux hosts use owned disposable targets
(the same OS-private temporary directory fallback as the all-target check on
non-Linux hosts). Explicit caller-configured target directories remain caller
owned; they are neither copied into the canonical target nor pruned. A cross
target without an explicit directory uses disposable storage and stages only
declared artifacts to its canonical target-triple profile. Completed disposable
runs remove generated build data; uncertain process teardown preserves its
fixture. Linux canonical publication uses a stable kernel lock. Without this
facility, an exclusive per-profile file prevents simultaneous publication and
is removed on normal completion; an interrupted lock is preserved rather than
adopted without proof. All ownership, path and retention policy remains in
`tools/scripts/cache/repository-cache.service.ts`, rather than being duplicated
in release scripts. This is repository maintenance, not a runtime SDK eviction
policy.

Registry candidate preparation and verification share a commit-scoped lock on
Linux. New candidate roots use the same private repository ownership marker;
legacy unmarked candidates remain outside automatic deletion. Successful candidate
preparation and release recording sweep historical candidates under nonblocking
locks. The current commit, latest released component source and candidates without
an exact verified publication remain protected. For npm and Composer, compaction
retains the original candidate receipt and an atomic publication witness before
removing only the verified archive files. Resume after an interrupted deletion
requires the same receipt and publication identity and rechecks every remaining
archive digest. A malformed receipt, changed digest, unsafe path or unavailable
lock preserves the data. Other platforms preserve candidate output until a safe
shared lock implementation is available.

The npm recorder invokes compaction after the verified publication record is
written, including programmatic callers. Regression fixtures exercise normal
candidate preparation, Git release recording, and the npm recorder with
synthetic historical evidence in isolated repositories. They observe acquisition
of the kernel lock before checking contention and preserve current and pending
candidates. Actual offline PHP candidate preparation and verification also
confirmed that the owned marker is inactive when preparation finishes, including
on a failed attempt. These lifecycle checks do not publish registry packages.


## Native file stress proof artifacts

The native file stress runner creates a private, uniquely owned output directory.
Its summary records the exact corpus and runtime identity, request, expectations,
output digests, independent oracle and container teardown. Successful and failed
runs automatically dispose of their generated corpus and other reproducible
artifacts when container teardown is verified. The receipt is written before
disposal and records the final retention outcome. Explicit `--retain-artifacts`
keeps the replay request, expectations, worker and output PDF for a downstream
consumer while still disposing of generated input files. Unknown ownership,
linked or foreign artifacts and unverified teardown preserve the generated files.

The next native stress run retries interrupted default proof disposal only
when the original process identity is demonstrably inactive and an atomic
receipt attests successful container teardown. Maintenance uses the same
stable external kernel lock and rechecks ownership, process identity and the
receipt under lock. A busy lock, unverified receipt, incomplete summary,
unverified container teardown or unknown owner preserves the proof. This
shares the repository's existing Linux process identity mechanism.

`bun run cache:inventory` also reports bounded, read-only historical
checkpoint totals and verified byte-identical expectation files. Partial
entries identify their inspection failure. Historical unmarked paths are
preserved, including duplicate content whose ownership or durable replay
reference cannot be established. `bun run cache:prune` retries eligible
marked interrupted proofs in the checkpoint inventory and default benchmark
directory; it does not infer deletion authority from duplicate bytes alone.
