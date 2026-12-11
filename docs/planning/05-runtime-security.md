# 05 — Runtime, cache, privacy and updates

## Engine policy

The toolbox verifies its pinned Dart Sass and Node archives against the
publishers' SHA-256 values before extraction. It retries transient HTTP
failures within a bounded window. The pins and hashes live in
`docker/toolbox/Dockerfile` and must be updated together.
The CSS specification is not executable. The engine implements the real capabilities. Updates must select the latest compatible and validated version, never download and run the latest arbitrary version without control. Core/wrapper versions are not self-replaced behind the dependency manager's back.

Modes: `auto` (proposed default, latest approved, check at render start if TTL expired); strict `latest-compatible` (check before the job, download and validate if applicable); `pinned` (exact version + lock and pinned resources); `offline` (no queries/downloads). Explicit configuration, respect corporate policies and proxies. Proposed TTL 24h, configurable; do not make a network call per label. Short timeout for metadata. A job pins its version at start. No resident update processes. The first download may be slow and is not part of the warm benchmark. Allow pre-provisioning via a library function or optional tool.

Phased implementation: first a verified fixed version; then a compatibility manifest and an updater based on TUF or an audited library. CI validates the upstream candidate (visual PDF, sizes, security, installation) and publishes signed metadata with hashes, sizes, platform, version and expiration. Inter-process locks, download to temporary, size limit, verification before extraction/execution, defense against traversal/symlinks, atomic activation; keep the previous valid version for recovery according to the security policy, never return to a revoked version. If the manifest is expired or the signature is wrong, do not install; documented policy for using a previously verified, non-revoked local runtime or failing. Do not fake 'latest version' when offline. Test interrupted, concurrent download, wrong signature and incompatible version. Do not claim that passing tests equals demonstrated security.

## Cache
```
.cache/yampdf/
  .gitignore
  styles/   # only if persistent cache is enabled
  assets/   # opt-in and with limits
  tmp/      # private permissions, cleanup on completion
  preview/  # development temporaries
  logs/     # redacted, opt-in
```
Create an internal `.gitignore` with `*` and `!.gitignore` when creating the cache; recommend or apply with permission `/.cache/yampdf/` at the root. Do not modify Git configuration silently. Detect already-tracked files and warn (ignore does not remove them). If there is no project/write access, use a private system temporary or configured path and clean up. User data/HTML/PDF is not persisted automatically; when an engine needs temporaries, best-effort deletion, no guarantee against crash/forensics. Quotas, TTL, locks, orphan cleanup and do not delete active jobs. Large runtimes in a user cache separate from the project cache (XDG/LocalAppData/Library Caches), sharing only between equivalent trust scopes.

## Threat model
HTML/templates/CSS/JS, existing PDFs, fonts and resources may be malicious. Chrome for Testing and headless-shell are intended for trusted content according to Chromium; the MVP declares exclusively trusted documents. Business data must be escaped in the host language. Even trusted content can reference unexpected URLs. For third-party HTML, do not expand support until there is a validated patching, isolation and auditing strategy.

By default: document JS and network disabled unless authorized; local resources limited to explicit roots; validate URLs/redirects, SSRF, private DNS/IP/cloud metadata and file://; prevent exfiltration via CSS, images and fonts. Use process/OS isolation and a real sandbox, do not rely only on CDP network interception. Restrict inherited environment and permissions, avoid credential exposure, non-public remote debugging (prefer local pipe), unique profiles. Limit time, memory, size, page count, depth and decompression. Clean up the process tree on success/error/cancel, with specific Windows/Linux/macOS tests. No shell interpolation. No telemetry or document upload by default.

How the two "unless authorized" halves are met today: JavaScript is disabled unless the job sets `js: true`, and the NETWORK is disabled unless the job sets `network: true`. With the network disabled the renderer blocks the network schemes (http, https, ws, wss, ftp) through the DevTools protocol before the document is navigated to, so a reference to an external URL fails to load instead of being fetched; the local schemes keep working, because the document itself is navigated to as a file and a `data:` resource is part of the document rather than of the network. `waitForNetwork` keeps its own meaning — whether to WAIT for the network to settle — and it only matters once the network is authorized. The rest of this paragraph is not yet met: the local resources are not limited to explicit roots, the URLs are not validated against redirects and private addresses, and the process/OS isolation is not in place. The network blocking above is the CDP half of the promise, not a substitute for that isolation.

### Preview server projection boundary

Server TypeScript, JavaScript, Python and PHP projection source is imported code execution, not a trusted in-process adapter call. The S1 policy in `apps/preview/src/server/projection-boundary.model.ts` is the source of truth for the later runtime implementation: every one of those runtimes requires the one YamPdf toolbox container. An absent, unavailable or unsafe toolbox reports `RUNTIME_UNAVAILABLE`; it never falls back to a same-user host interpreter. Browser TypeScript and JavaScript remain browser-local and are not covered by this server-runtime policy.

The pure environment transformation starts from an allowlist, not from `process.env` inheritance. It retains the documented YamPdf keys `YAMPDF_WORKER`, `YAMPDF_CHROME` and `YAMPDF_TOOLBOX_IMAGE`; locale keys `LANG`, `LC_ALL`, `LC_CTYPE` and `TZ`; and the runtime key `PATH`. Every other variable, including synthetic cloud, CI or application secrets, is omitted. `PATH` is only launcher compatibility: S2 must still invoke the approved container command by an absolute path and must not use an inherited path to select a host projection interpreter.

| Projection control | Declared finite policy |
|---|---|
| Serialized input | 2,000,000 bytes maximum, including the request |
| Projection source | 50,000 UTF-8 bytes maximum; blank or omitted source is invalid |
| Runtime stdout | 16 MiB maximum, drained incrementally |
| Runtime stderr | 64 KiB maximum, drained incrementally |
| Decoded PDF output | 12 MiB maximum |
| Wall time | 15,000 ms maximum |
| Container memory | 256 MiB maximum |
| Container process count | 64 maximum |
| Container CPU | 1.0 CPU maximum |
| Network | `none`, with zero connections |

The declared mount/process policy is also explicit: a 0700 per-run directory outside the repository, a read-only container root, read-only repository/worker/engine mounts and one writable per-run mount. S2 must enforce these values with process/container controls, bound and close stdin, incrementally bound stdout/stderr, use a unique container identity and remove the process tree, container and owned directory on success, failure, timeout or cancellation.

S1 declares and validates this policy only; it does not spawn a process, use Docker or the filesystem, and it does not claim that the current projection service already enforces it. S2 is the enforcement boundary. In particular, the pre-S2 same-user host paths remain a known implementation risk until S2 removes them.

These Docker process, network, mount and output controls are not an OS sandbox. A projection still runs on the same Linux kernel and host as the approved container daemon and can observe data intentionally exposed through the approved input and read-only mounts. Container or kernel vulnerabilities, a compromised daemon, a malicious approved image or dependency, unsafe device access and supply-chain substitution remain same-host compromise risks. Read-only mounts prevent normal writes; they do not hide the approved contents and do not prove resistance to container escape. `network=none` blocks normal container networking, not every possible timing, storage, kernel or side channel. CPU, memory, process and output ceilings reduce exhaustion risk but do not guarantee host availability. This policy therefore claims a finite, fail-closed container boundary, not strong same-UID isolation, host-kernel confidentiality or container-escape resistance.

## Licenses
License inventory of Chromium/Skia, upstream binaries, Sass, qpdf, fonts and any dependency. Record provenance and SBOM; review redistribution obligations, notices and trademark names. Project license (proposed MIT or Apache-2.0) requires approval. Do not assume the source code license equals the terms of any distributed binary.
