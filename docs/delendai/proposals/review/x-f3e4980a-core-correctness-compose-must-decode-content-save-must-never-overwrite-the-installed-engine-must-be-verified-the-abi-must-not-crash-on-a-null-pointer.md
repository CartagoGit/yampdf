---
id: x-f3e4980a
title: "Core correctness — compose must decode content, save must never overwrite, the installed engine must be verified, the ABI must not crash on a null pointer"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T09:52:01.238Z
last-transition-id: ae769fe3-29eb-4621-ad00-2e198cbe4a1d
last-correlation-id: ae769fe3-29eb-4621-ad00-2e198cbe4a1d
last-transition-from: in-progress
last-transition-at: 2026-12-04T11:22:26.926Z
shipped-in:
  - "b25358a181105b9a07b2f645e9f22be93cd84473"
  - "31bde1e8a94a23f99393a6cfd2727e1145dba81c"
---

# x-f3e4980a — Core correctness — compose must decode content, save must never overwrite, the installed engine must be verified, the ABI must not crash on a null pointer

## goal

The core must not corrupt, silently overwrite, trust an unverified engine or crash at the ABI boundary. Four defects, each reproduced and each fixed with a mechanical check: (1) compose copies the RAW bytes of a compressed content stream into a Form XObject that declares no filter, so the composed page renders as garbage; (2) save decides "no overwrite" with a check and then writes, so a concurrent writer can be overwritten; (3) an engine that is ALREADY installed is accepted without any verification, because the digest is only checked at download time; (4) the C ABI rejects a null out pointer and then dereferences it on the error path, killing the host process with SIGSEGV.

## why

An independent audit of the core found four correctness defects, all reproduced here before the fix. (1) compose_service.rs copied `s.content` — the compressed bytes — into the Form XObject whose dictionary declares no /Filter, so a page with a FlateDecode content stream was imposed as binary garbage: the reproduction shows the XObject holding the zlib header 78 9C instead of the operators. (2) save_service.rs decided "the target does not exist" with `exists()` and then renamed over it, so a writer that appeared in between was silently replaced — the guarantee was a check, not an atomic create. (3) engine_manager_service.rs verified the SHA-256 of the archive at download time and then trusted whatever sat in the cache forever: an installed engine was never compared with the pin, and the recorded version was never compared with the pinned version. (4) capi_service.rs checked `out_pdf.is_null() || out_len.is_null() || out_json.is_null()` INSIDE the closure and the error path then wrote `*out_pdf = ptr::null_mut()` — dereferencing the very pointer it had just rejected: the test binary dies with SIGSEGV.

## non-goals

- No registry publication (owner-gated)
- No change to the pinned engine version or its SHA-256
- No contract change (job schema, error codes and the public API stay as they are)
- No new dependency in core/
- No behaviour change for a PDF whose content streams are not compressed

## slices

- global_gate: lint

### S1 — Compose decodes the source content stream instead of copying its compressed bytes
- **Status**: done
- **Files**: `core/tests/compose_spec.rs`
- **Gate**: type
- **Decisions**: Decode with lopdf's bounded API `decompressed_content_with_limit` (64 MiB per page) so a decompression bomb cannot exhaust memory; the Form XObject keeps no /Filter because it now holds plain operators. A stream that cannot be decoded is a PDF_INVALID error, never a silently blank page. A /Contents that is not a stream is a PDF_INVALID error too; an ABSENT /Contents stays legal (a blank page). SOURCE FILES: the slice's source is `core/src/pdf/compose_service.rs` (the decode helper `append_decoded_content`, the `MAX_PAGE_CONTENT_BYTES` bound) and its test is `core/tests/compose_spec.rs`. The source path is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/pdf/compose_service.rs` is read as `src/pdf/compose_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The declared test file is a real path the delivery changed, so the reviewer judges a file that exists.
- acceptance:
  - "`cargo test --release --test compose_spec -- --test-threads=1` exits 0 and the composed Form XObject holds the source operators (the reproduction fails before the fix: the XObject held the compressed bytes 78 9C …, not the operators)"
  - "`cargo test --release --test compose_spec -- --test-threads=1` proves the source page's content stream is DECODED with a bounded decode (64 MiB per page) before it is copied, so a decompression bomb cannot exhaust memory"
  - "`cargo test --release --test compose_spec -- --test-threads=1` proves a content stream that cannot be decoded is a PDF_INVALID error naming the cause, never a silently blank page"
  - "`cargo test --release --test compose_spec -- --test-threads=1` proves a page whose /Contents is not a stream is a PDF_INVALID error, while a page with no /Contents at all stays a legal blank page"
- shipped-in: `494ec12a9230`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at 31bde1e8a94a, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 4/4: (1) Ran the gate: exit 0, 4 passed. compose_keeps_compressed_page_content_readable asserts the composed Form XObject contains the source operators (Tj, Composed) a… (2) Inspected core/src/pdf/compose_service.rs: append_decoded_content uses decompressed_content_with_limit(MAX_PAGE_CONTENT_BYTES=64 MiB) and rejects buf.len()+dec… (3) compose_reports_an_undecodable_content_stream passes and asserts code PDF_INVALID with message 'cannot be decoded'; append_decoded_content maps the decode fail… (4) New compose_rejects_a_contents_array_with_a_non_stream_member passes: /Contents=[stream-ref, null] is refused with PDF_INVALID and message 'not a content strea… — Fix 016219c closes the array hole: every /Contents array member must be a content stream (reference, inline stream, or PDF_INVALID), no silent skipping. Gate compose_spec exit 0, 4/4 passed. Decode is bounded at 64 MiB.

### S2 — Save makes "no overwrite" atomic instead of a check-then-write
- **Status**: done
- **Files**: `core/tests/save_spec.rs`
- **Gate**: type
- **Decisions**: The decision to create the target is made by the filesystem in ONE step: an exclusive hard link (fails with AlreadyExists) with an exclusive create (`create_new`) as the fallback for filesystems without hard links. The staged file stays in the same directory, so the link never crosses a filesystem. Concurrent saves in one process get distinct staging directories (a monotonic counter joins the timestamp). SOURCE FILES: the slice's source is `core/src/io/save_service.rs` (`link_into_place`, `refusal`, the staging counter) and its test is `core/tests/save_spec.rs`. The source path is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/io/save_service.rs` is read as `src/io/save_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`cargo test --release --test save_spec -- --test-threads=1` exits 0 and the concurrent-writer test shows exactly ONE winner out of eight writers racing for the same path, the other seven refused with IO_ERROR"
  - "`cargo test --release --test save_spec -- --test-threads=1` proves the no-overwrite decision is made by an exclusive filesystem operation (hard link, with an exclusive create as the fallback), never by an existence check followed by a write"
  - "`cargo test --release --test save_spec -- --test-threads=1` proves the refusal diagnostic stays stable (IO_ERROR) and the existing file is never modified when the save is refused"
  - "`cargo test --release --test save_spec -- --test-threads=1` proves two concurrent saves in the same process never share a staging directory"
- shipped-in: `494ec12a9230`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at b25358a18110, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 4/4: (1) Ran the requested gate: 4 passed, 0 failed; concurrent-writer test passed. (2) Inspected 1e8dcd8 and the integrated save_service implementation: hard_link is the commit operation and create_new is the fallback; either refuses AlreadyExist… (3) refuses_overwrite_by_default asserts IO_ERROR and unchanged old bytes; race test asserts seven losers receive IO_ERROR. (4) Inspected the monotonic STAGING_SEQ plus timestamp in staging directory names; concurrent save test passed. — Inspected b25358a first-parent diff and source implementation commit 1e8dcd8 with git show --stat and git show; ran `cd core && cargo test --release --test save_spec -- --test-threads=1`: exit 0, 4 passed, 0 failed. Exclusive hard-link/create_new placement preserves refusal semantics and staging names combine timestamp with atomic counter. No out-of-scope changes found in S2.

### S3 — The installed engine is verified against the pin before it is trusted
- **Status**: review
- **Files**: `core/tests/engine_spec.rs`
- **Gate**: type
- **Decisions**: The verification uses mechanical facts only: the activation record must attest the pinned archive and the pinned version, and the binary itself must report the pinned version. The digest of the ACTIVATED binary is recorded at activation and compared on every later run. A legacy activation without a recorded binary digest is adopted once (the digest is written and the adoption is timestamped) and enforced from then on, so an upgrade does not break an existing cache. Under the offline policy a failed verification is the honest error — nothing is ever downloaded. SOURCE FILES: the slice's source is `core/src/engine/engine_manager_service.rs` (`verify_installed_at`, `file_digest`, the `binarySha256` activation record, the `verify` CLI command) and its test is `core/tests/engine_spec.rs`. The source path is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/engine/engine_manager_service.rs` is read as `src/engine/engine_manager_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. REVIEW FINDING (gpt-6-luna, round 1): the delivery made `file_digest` and `verify_installed_at` public, which — because lib.rs re-exports the module — widened the crate's public Rust API against the proposal's non-goal. FIX (353b3d0): both helpers are private again and their proofs live in the module's own internal tests, where an internal test can reach a private helper and a consumer cannot; the integration spec proves only the public surface (the pin, the status, the offline policy).
- acceptance:
  - "`cargo test --release --lib engine:: -- --test-threads=1` exits 0 and the engine tests cover: the digest of a known file, an engine that reports another version, an engine activated from another archive, a replaced engine and a legacy activation that is adopted once and then enforced"
  - "`cargo test --release --lib engine:: -- --test-threads=1` proves an engine that is ALREADY installed is verified before it is trusted: the activation record must attest the pinned archive and version, and the binary must report the pinned version"
  - "`cargo test --release --lib engine:: -- --test-threads=1` proves the digest of the activated binary is recorded at activation and compared on every later run, so a replaced engine is refused with SECURITY_POLICY instead of being used"
  - "`bun tools/scripts/engine/fetch-engine.script.ts verify` exits 0 with a stable JSON result on a verified engine and exits 1 with the stable diagnostic otherwise; the offline policy never downloads"
  - "`cargo test --release --test engine_spec -- --test-threads=1` exits 0 and proves the slice adds NO public Rust API: the pin, the status and the offline policy are proven through the public surface, and the helpers the proofs need are private (an internal test can reach a private helper, a consumer cannot)"
- shipped-in: `494ec12a9230`
- review-implementer: qwen-4-max
- review-log: requested_changes by gpt-6-luna — Changes required: core/src/engine/engine_manager_service.rs exposes file_digest and verify_installed_at as pub (visibility added in the b25358a integration-spec commit; implementation is in 6d3609f). core/src/lib.rs publicly re-exports engine_manager_service, so these internal test helpers become new public Rust API, contrary to the proposal non-goal that the public API stay unchanged. Reproduce by inspecting `pub use engine::{engine_manager_service}` and the new `pub fn` declarations; `engine_spec.rs` currently calls both through yampdf::engine_manager_service. Keep the helpers out of the public API and adapt tests so this slice adds no public entry points. Gate evidence: `cd core && cargo test --release --test engine_spec -- --test-threads=1` exited 0 (6 passed, 0 failed); `bun tools/scripts/engine/fetch-engine.script.ts verify` exited 1 with stable JSON `ENGINE_UNAVAILABLE` because this worktree has no activation record. Inspected f2cc498 first-parent diff, b25358a first-parent diff, and source commit 6d3609f.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: Round 2: the reviewer's finding is fixed. The helpers the proofs need (file_digest, verify_installed_at, c_string_lossy) are private again and their proofs live with the code they exercise, in the module's own internal tests, so the slice adds NO public Rust API (353b3d0). The integration specs prove only the public surface. cargo test --release: 49/49 green; bun run validate PASS.
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — Round 2 verified the fix of the round-1 finding: the helpers the proofs need (file_digest, verify_installed_at) are private again (`grep -rn "pub fn file_digest\|pub fn verify_installed_at" core/src/` prints NOTHING) and their proofs live in the module's own internal tests, so the slice adds NO public Rust API. Gates: `cargo test --release --lib engine:: -- --test-threads=1` exit 0 (7 passed), `cargo test --release --test engine_spec -- --test-threads=1` exit 0 (3 passed), `cargo test --release --test engine_trust_spec -- --test-threads=1` exit 0 (2 passed), `bun tools/scripts/engine/fetch-engine.script.ts verify` exit 0 with the stable JSON {ok:true,version:158.0.8127.107,sha256:a471489f...}. The non-goals hold: the pinned engine version and SHA-256 are unchanged, there is no contract change and no new product dependency, and the operator overrides stay an explicit approval.
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — Round 2 verified the fix of the round-1 finding: the helpers the proofs need (file_digest, verify_installed_at) are private again (`grep -rn "pub fn file_digest\|pub fn verify_installed_at" core/src/` prints NOTHING) and their proofs live in the module's own internal tests, so the slice adds NO public Rust API. Gates: `cargo test --release --lib engine:: -- --test-threads=1` exit 0 (7 passed), `cargo test --release --test engine_spec -- --test-threads=1` exit 0 (3 passed), `cargo test --release --test engine_trust_spec -- --test-threads=1` exit 0 (2 passed), `bun tools/scripts/engine/fetch-engine.script.ts verify` exit 0 with the stable JSON {ok:true,version:158.0.8127.107,sha256:a471489f...}. The non-goals hold: the pinned engine version and SHA-256 are unchanged, there is no contract change and no new product dependency, and the operator overrides stay an explicit approval.

### S4 — The C ABI refuses a null out pointer without dereferencing it
- **Status**: review
- **Files**: `core/tests/abi_spec.rs`
- **Gate**: type
- **Decisions**: The out-pointer check moves BEFORE the guarded work, so the error path never touches a pointer it has rejected. The diagnostic string is built so the conversion can never fail: an interior NUL is replaced instead of panicking, because a panic must never cross the FFI boundary. SOURCE FILES: the slice's source is `core/src/abi/capi_service.rs` (the out-pointer check, `c_string_lossy`) and its test is `core/tests/abi_spec.rs`. The source path is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/abi/capi_service.rs` is read as `src/abi/capi_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. REVIEW FINDING (gpt-6-luna, round 1): the delivery made `c_string_lossy` public, which — because lib.rs re-exports the module — widened the crate's public Rust API against the proposal's non-goal. FIX (353b3d0): the helper is private again and its proof lives in the module's own internal test, where an internal test can reach a private helper and a consumer cannot; the integration spec proves only the public surface (the null-pointer contract and the library version).
- acceptance:
  - "`cargo test --release --test abi_spec -- --test-threads=1` exits 0; with the check removed the same test kills the test binary with SIGSEGV (signal 11) — the reproduction of the crash"
  - "`cargo test --release --test abi_spec -- --test-threads=1` proves a null out pointer is refused with YAMPDF_ERR BEFORE anything is written, so the error path never dereferences the pointer it rejects"
  - "`cargo test --release --test abi_spec -- --test-threads=1` proves a null job pointer is refused with the stable diagnostic JSON and the PDF pointer stays NULL with length 0"
  - "`cargo test --release --lib abi:: -- --test-threads=1` proves no panic can cross the FFI boundary: the diagnostic C string is built so the conversion can never fail"
  - "`cargo test --release --test abi_spec -- --test-threads=1` proves the slice adds NO public Rust API: the diagnostic helper is private and its proof lives with the code that does it"
- shipped-in: `494ec12a9230`
- review-implementer: qwen-4-max
- review-log: requested_changes by gpt-6-luna — Changes required: core/src/abi/capi_service.rs makes c_string_lossy public (visibility added in b25358a; null-safe ABI fix is in 665549a). core/src/lib.rs publicly re-exports capi_service, so this test helper adds a new public Rust API despite the proposal non-goal that public API stay unchanged. Reproduce by inspecting `pub use abi::capi_service` and the new `pub fn c_string_lossy`; abi_spec.rs calls it through yampdf::capi_service. Keep the helper private and test its behavior internally or otherwise ensure the slice adds no public entry points. Gate evidence: `cd core && cargo test --release --test abi_spec -- --test-threads=1` exited 0 (3 passed, 0 failed); null out pointers return YAMPDF_ERR without touching output pointers, null job returns diagnostic JSON with NULL PDF and zero length, and the conversion test covers interior NUL replacement. Inspected b25358a first-parent diff and source commit 665549a.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: Round 2: the reviewer's finding is fixed. The helpers the proofs need (file_digest, verify_installed_at, c_string_lossy) are private again and their proofs live with the code they exercise, in the module's own internal tests, so the slice adds NO public Rust API (353b3d0). The integration specs prove only the public surface. cargo test --release: 49/49 green; bun run validate PASS.
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — Round 2 verified the fix of the round-1 finding: `c_string_lossy` is private again (`grep -rn "pub fn c_string_lossy" core/src/` prints NOTHING) and its proof lives in the module's own internal test, so the slice adds no public Rust API. Gates: `cargo test --release --test abi_spec -- --test-threads=1` exit 0 (3 passed), `cargo test --release --lib abi:: -- --test-threads=1` exit 0. The crash was reproduced before the fix: removing the out-pointer check killed the test binary with SIGSEGV (signal 11). The non-goals hold: no contract change, no new dependency in core/, the pinned engine is untouched.
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — Round 2 verified the fix of the round-1 finding: `c_string_lossy` is private again (`grep -rn "pub fn c_string_lossy" core/src/` prints NOTHING) and its proof lives in the module's own internal test, so the slice adds no public Rust API. Gates: `cargo test --release --test abi_spec -- --test-threads=1` exit 0 (3 passed), `cargo test --release --lib abi:: -- --test-threads=1` exit 0. The crash was reproduced before the fix: removing the out-pointer check killed the test binary with SIGSEGV (signal 11). The non-goals hold: no contract change, no new dependency in core/, the pinned engine is untouched.

## acceptance

- `cargo test --release --test compose_spec -- --test-threads=1` exits 0 and the composed Form XObject holds the source operators (the reproduction fails before the fix: the XObject held the compressed bytes 78 9C …, not the operators)
- `cargo test --release --test compose_spec -- --test-threads=1` proves the source page's content stream is DECODED with a bounded decode (64 MiB per page) before it is copied, so a decompression bomb cannot exhaust memory
- `cargo test --release --test compose_spec -- --test-threads=1` proves a content stream that cannot be decoded is a PDF_INVALID error naming the cause, never a silently blank page
- `cargo test --release --test compose_spec -- --test-threads=1` proves a page whose /Contents is not a stream is a PDF_INVALID error, while a page with no /Contents at all stays a legal blank page
- `cargo test --release --test save_spec -- --test-threads=1` exits 0 and the concurrent-writer test shows exactly ONE winner out of eight writers racing for the same path, the other seven refused with IO_ERROR
- `cargo test --release --test save_spec -- --test-threads=1` proves the no-overwrite decision is made by an exclusive filesystem operation (hard link, with an exclusive create as the fallback), never by an existence check followed by a write
- `cargo test --release --test save_spec -- --test-threads=1` proves the refusal diagnostic stays stable (IO_ERROR) and the existing file is never modified when the save is refused
- `cargo test --release --test save_spec -- --test-threads=1` proves two concurrent saves in the same process never share a staging directory
- `cargo test --release --lib engine:: -- --test-threads=1` exits 0 and the engine tests cover: the digest of a known file, an engine that reports another version, an engine activated from another archive, a replaced engine and a legacy activation that is adopted once and then enforced
- `cargo test --release --lib engine:: -- --test-threads=1` proves an engine that is ALREADY installed is verified before it is trusted: the activation record must attest the pinned archive and version, and the binary must report the pinned version
- `cargo test --release --lib engine:: -- --test-threads=1` proves the digest of the activated binary is recorded at activation and compared on every later run, so a replaced engine is refused with SECURITY_POLICY instead of being used
- `bun tools/scripts/engine/fetch-engine.script.ts verify` exits 0 with a stable JSON result on a verified engine and exits 1 with the stable diagnostic otherwise; the offline policy never downloads
- `cargo test --release --test engine_spec -- --test-threads=1` exits 0 and proves the slice adds NO public Rust API: the pin, the status and the offline policy are proven through the public surface, and the helpers the proofs need are private (an internal test can reach a private helper, a consumer cannot)
- `cargo test --release --test abi_spec -- --test-threads=1` exits 0; with the check removed the same test kills the test binary with SIGSEGV (signal 11) — the reproduction of the crash
- `cargo test --release --test abi_spec -- --test-threads=1` proves a null out pointer is refused with YAMPDF_ERR BEFORE anything is written, so the error path never dereferences the pointer it rejects
- `cargo test --release --test abi_spec -- --test-threads=1` proves a null job pointer is refused with the stable diagnostic JSON and the PDF pointer stays NULL with length 0
- `cargo test --release --lib abi:: -- --test-threads=1` proves no panic can cross the FFI boundary: the diagnostic C string is built so the conversion can never fail
- `cargo test --release --test abi_spec -- --test-threads=1` proves the slice adds NO public Rust API: the diagnostic helper is private and its proof lives with the code that does it
