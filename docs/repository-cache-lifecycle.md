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
before deletion. Command lines can contain long build arguments before a target
path. Inspection reads up to 256 KiB for arguments and 64 KiB each for status
and environment, with one extra byte to detect overflow. Any overflow preserves
all targets. Only relevant cache identities are retained. Inventories, diagnostics
and evidence exclude arguments, environments and secret values. Unreadable
same-user compiler records preserve targets. When Linux temporarily denies
access, each scan retries only the affected processes, including the ownership
check. Up to four delays (2, 8, 24 and 64 ms) are shared by the initial scan and its fallback together.
Observed target usage survives every retry. Persistent uncertainty still prevents
removal.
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

The all-target check invokes safe cleanup after its locked compiler command.
Cleanup failures are reported without changing a successful compiler result.
All ownership, path and retention policy is defined in
`libs/repository-cache/repository-cache.service.ts`. Explicit pruning and automatic post-check pruning share that
service. Unsupported platforms preserve cache entries; shared Cargo locking is
used only when Linux `flock` is available. Other platforms retain the existing
OS temporary directory fallback and its immediate `finally` cleanup. This is repository maintenance, not a
runtime SDK eviction policy.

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


The engine, planner, and PDF parity commands discard their own generated
fixtures on normal completion and on a failed assertion. On platforms with
repository ownership markers, they use the ordinary owned fixture directory
and dispose it after the parity work stops. An abrupt termination that leaves
child-process teardown unverified preserves the marked directory for inspection.

## Native file stress proof artifacts

The native file stress runner creates a private, uniquely owned output directory.
Its summary records the exact corpus and runtime identity, request, expectations,
output digests, independent oracle and container teardown. Successful and failed
runs automatically dispose of their generated corpus and other reproducible
artifacts when container teardown is verified. The receipt is written before
disposal and records the final retention outcome. Explicit `--retain-artifacts`
keeps the replay request, expectations, worker and output PDF for a downstream
consumer while still disposing of generated input files. Unknown ownership,
linked, writable or foreign artifacts and unverified teardown preserve the generated files.
Before creation, receipt writes and recursive cleanup, every directory ancestor
must be direct and owned by the current account or root. Group- or world-writable
ancestors are permitted only when sticky and trusted, as with a standard
Unix temporary directory. Foreign ownership or unverifiable permissions
preserve existing proof files. The proof directory and its single-link
ownership marker must retain their private identity and permissions.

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

## Release promotion control checkouts

The normal release `open` command starts a cache witness in a fresh standalone
control checkout at `.cache/yampdf/checkpoints/release-VERSION/promotion-control`.
The witness binds the checkout pathname and filesystem identity to the exact
candidate commit. Existing control checkouts with a generated target directory
and no witness remain outside this policy.

After the certified release `finish` command succeeds, the checkout records the
exact project tag and keeps the current owned Cargo fingerprint warm. Older
inactive owned targets are eligible for cleanup immediately. The promotion
witness and target selection use a stable control lock. Every deletion still
takes its individual Cargo lock and rechecks ownership, tree shape and live
process use. A failed or interrupted attempt still has its cache for retry;
an unknown current target or mismatched release tag preserves the targets.
The cleanup does not traverse the managed browser, the checkout's tracked
files, or the release receipts. Linux control checkouts opt into this behavior
by their dedicated layout. Other checkouts keep ordinary cache retention.
