# 05 — Runtime, cache, privacy and updates

## Engine policy

The toolbox verifies its pinned Dart Sass and Node archives against the
publishers' SHA-256 values before extraction. It retries transient HTTP
failures within a bounded window. The consumer Dart Sass pins live in the
Rust-owned `product/yampdf/core/toolchain/dart-sass.json`; the toolbox and slim
Linux package read their Linux x64 projection from that manifest.
The CSS specification is not executable. The engine implements the real capabilities. Updates must select the latest compatible and validated version, never download and run the latest arbitrary version without control. Core/wrapper versions are not self-replaced behind the dependency manager's back.

Modes: `auto` (proposed default, latest approved, check at render start if TTL expired); strict `latest-compatible` (check before the job, download and validate if applicable); `pinned` (exact version + lock and pinned resources); `offline` (no queries/downloads). Explicit configuration, respect corporate policies and proxies. Proposed TTL 24h, configurable; do not make a network call per label. Short timeout for metadata. A job pins its version at start. No resident update processes. The first download may be slow and is not part of the warm benchmark. Allow pre-provisioning via a library function or optional tool.

Managed engine downloads use a 120-second request budget for headers and the full response body. Set `YAMPDF_ENGINE_DOWNLOAD_TIMEOUT_MS` to a positive millisecond value to shorten it. The TCP connection has a separate budget of at most 30 seconds, capped by the request budget. The body budget covers the whole transfer, including pauses between chunks.

Verified native runtime downloads honor the explicit uppercase environment
settings `HTTPS_PROXY`, `HTTP_PROXY`, and `ALL_PROXY`. HTTPS and HTTP use their
scheme-specific setting first, then `ALL_PROXY`; lowercase aliases and implicit
proxy discovery are not used. `NO_PROXY` is a comma- or whitespace-separated
list of exact IP/host names or domain suffixes, optionally with a port; `*`
bypasses the proxy for every target. Bypass matching is repeated after each
redirect. HTTP proxy endpoints are supported; HTTPS targets use the standard
CONNECT tunnel, while SOCKS proxy schemes are not enabled. Invalid configured
proxy values fail the download without echoing their value, which may contain
credentials. Redirects remain bounded to five hops; credential-bearing targets
and HTTPS-to-HTTP downgrades are rejected. Proxy settings apply only to the
engine and Sass runtime downloader, not to document rendering.

`SSL_CERT_FILE` and `SSL_CERT_DIR` add PEM certificates to ureq's bundled
Mozilla roots; they do not replace the bundled roots or disable verification.
The file is bounded to 4 MiB. The directory is limited to 1,024 entries and
16 MiB total, with individual files bounded to 4 MiB; reachable regular files
that contain PEM certificates are loaded. Unreadable, empty or invalid
configured trust stores fail before the request with a redacted diagnostic.
When neither setting is present, ureq's existing bundled-root behavior is
unchanged. The downloader keeps its request and connect deadlines, response
size and manifest digest checks, and removes staged bytes on any failed
verification.

Dart Sass is provisioned only when an SCSS or Sass style needs a compiler.
Plain CSS never invokes the Sass provisioner. A consumer downloads only its
manifest-pinned OS/architecture/libc archive into the per-user cache
(absolute `XDG_CACHE_HOME` or `~/.cache` on Linux, `~/Library/Caches` on macOS, and
`LOCALAPPDATA` on Windows). The archive length and SHA-256, strict ZIP or tar.gz
entry/type/expansion bounds, and the runtime, snapshot and license member
lengths and hashes must pass before atomic activation. Concurrent callers share
the kernel-backed provision lock. A verified cache is rechecked before reuse.
Activation records must be regular files of at most 4 KiB.
`enginePolicy: offline` and `YAMPDF_OFFLINE=1` use only that verified cache, an
approved compiler override, or the existing Linux slim bundle; a cache miss or
corruption fails without a request. The operator override `YAMPDF_SASS_COMPILER`
continues to take precedence.

On Unix, the Sass cache, version/target directories and lock directories must
belong to the current user. Existing user-owned cache directories with broader
permissions are tightened to mode `0700`; an unowned or symlinked cache or lock
path fails with an actionable diagnostic before lock acquisition. The Rust
runtime does not inspect Windows ACL entries; Windows cache directories rely
on the inherited per-user ACL under `LOCALAPPDATA`.

In the pinned HTTP client, TCP timeout takes precedence during connection setup, including after redirects. TLS negotiation uses socket timeouts, and system DNS resolution can outlast the request budget. YamPdf rejects late results once control returns from the client. [ureq 2.12.1 request timeouts](https://github.com/algesten/ureq/blob/2.12.1/src/agent.rs#L405) · [ureq 2.12.1 TLS setup](https://github.com/algesten/ureq/blob/2.12.1/src/rtls.rs#L89).

Provisioning discards timed-out archives, removes their temporary directories, and releases the lock for a new attempt. The archive size and checksum still gate extraction. Offline provisioning makes no request.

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

The TypeScript SDK applies a separate allowlist to its installer, supervisor probe and worker. Python and PHP use the same worker policy. PHP reads locally configured environment values for the allowlist. The [core policy](../../product/yampdf/core/toolchain/worker-environment.json) provides the TypeScript lists and generates the Python and PHP projections. The repository validator checks those projections. The installer receives cache, offline, proxy and certificate settings. The probe receives only operating-system prerequisites. Workers receive documented home, engine, Sass, temporary, locale and offline controls. A top-level `signPdf` job is required for `YAMPDF_SIGNER_CONFIG`. Preview may provide explicit `TMPDIR`, `TMP` and `TEMP` overrides for its isolated workspace. Development-only engine lifecycle controls are forwarded only from a source checkout.

How the two "unless authorized" halves are met today: JavaScript is disabled unless the job sets `js: true`, and the NETWORK is disabled unless the job sets `network: true`. With the network disabled the renderer blocks the network schemes (http, https, ws, wss, ftp) through the DevTools protocol before the document is navigated to, so a reference to an external URL fails to load instead of being fetched; the local schemes keep working, because the document itself is navigated to as a file and a `data:` resource is part of the document rather than of the network. `waitForNetwork` keeps its own meaning — whether to WAIT for the network to settle — and it only matters once the network is authorized. The rest of this paragraph is not yet met: the local resources are not limited to explicit roots, the URLs are not validated against redirects and private addresses, and the process/OS isolation is not in place. The network blocking above is the CDP half of the promise, not a substitute for that isolation.

### Render source budget

The [render source limits](03-api-contract.md#render-source-limits) apply before
document staging. Local HTML and CSS file reads reject oversized sources and
limit the bytes read from the open file. Sass and SCSS explicit source lengths
are checked before starting the compiler and compiler output capture is
bounded. The renderer accounts for the CSS it stages, caps local stylesheet
URL rebasing and bounds each private snapshot read before Base64 encoding
for Chromium. Browser resources, compiler module discovery and total process
memory have their own execution boundaries.

### Preview server projection boundary

Server TypeScript, JavaScript, Python and PHP run inside the YamPdf toolbox container. The policy in [projection-boundary.model.ts](../../apps/preview/src/server/projection-boundary.model.ts) supplies the runtime allowlist, environment, resource limits and mount layout. If the toolbox is unavailable, the request returns a diagnostic and leaves host interpreter execution disabled. Browser projections use the browser runtime.

The pure environment transformation starts from an allowlist, not from `process.env` inheritance. It retains the documented YamPdf keys `YAMPDF_WORKER`, `YAMPDF_CHROME` and `YAMPDF_TOOLBOX_IMAGE`; locale keys `LANG`, `LC_ALL`, `LC_CTYPE` and `TZ`; and the runtime key `PATH`. Every other variable, including synthetic cloud, CI or application secrets, is omitted. `PATH` is only launcher compatibility: The toolbox launcher invokes every server interpreter by its absolute in-image path.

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

The container receives read-only bind mounts for the generated source and data files, the approved native worker, and the engine when required. Its only writable workspace is `/tmp`, a no-exec tmpfs bounded by the existing container memory limit; no writable host directory is mounted. The server validates exact canonical sources and destinations before Docker starts. The repository and home directories stay outside the mount plan.

The projection HTTP request starts one monotonic deadline before reading its bounded JSON body. Source execution, render, inspect, stage and commit use that same budget; the isolated runner reserves time for container and host run-directory cleanup. Expiry and client cancellation terminate owned work and discard its output, and a final snapshot is not published after the budget expires. Render and inspection run in bounded owned worker processes so cancellation reaches the native process tree. The projection HTTP budget is tracked by slice S3 of proposal `x-e38df7dd`.

These Docker process, network, mount and output controls are not an OS sandbox. A projection still runs on the same Linux kernel and host as the approved container daemon and can observe data intentionally exposed through the approved input and read-only mounts. Container or kernel vulnerabilities, a compromised daemon, a malicious approved image or dependency, unsafe device access and supply-chain substitution remain same-host compromise risks. Read-only mounts prevent normal writes; they do not hide the approved contents and do not prove resistance to container escape. `network=none` blocks normal container networking, not every possible timing, storage, kernel or side channel. CPU, memory, process and output ceilings reduce exhaustion risk but do not guarantee host availability. This policy therefore claims a finite, fail-closed container boundary, not strong same-UID isolation, host-kernel confidentiality or container-escape resistance.

## Licenses
License inventory of Chromium/Skia, upstream binaries, Sass, qpdf, fonts and any dependency. Record provenance and SBOM; review redistribution obligations, notices and trademark names. YamPdf uses the [BSD 3-Clause license](../../LICENSE). Verify the separate terms and notices for each distributed third-party component.
