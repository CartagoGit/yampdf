// YamPdf engine manager (roadmap S7, phase 1: verified fixed version).
// Security doc docs/planning/05-runtime-security.md: explicit policies,
// SHA-256-verified download to temporary, size cap, inter-process lock,
// atomic activation, traversal-safe extraction, honest failures.
// Phase 2 (auto/latest-compatible + signed metadata/TUF) is deferred and
// documented — this module NEVER fakes "latest" and NEVER queries the
// network under the offline policy.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, createWriteStream, createReadStream, unlinkSync, renameSync, rmSync, readFileSync, writeFileSync, openSync, closeSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { YamPdfError } from '../contract/errors.constant.ts';
import { cacheDir } from '../paths.helper.ts';

/** The pinned, verified engine (phase-1 trust anchor: exact version + SHA-256). */
export const ENGINE_PIN = {
	version: '158.0.8127.107',
	sha256: 'a471489f6d63a8bf235009d2a74f4465e9adff3c79eb8620602775a284b999af',
	url: 'https://storage.googleapis.com/chrome-for-testing-public/158.0.8127.107/linux64/chrome-headless-shell-linux64.zip',
	/** Hard cap on the download (the pinned zip is ~120MB; 512MB is generous). */
	maxBytes: 512 * 1024 * 1024,
	/** Revoked pins are NEVER activated (security doc: never return to revoked). */
	revoked: [] as string[],
} as const;

export type EnginePolicy = 'pinned' | 'offline';

export interface EngineStatus {
	available: boolean;
	path: string | null;
	version: string | null;
	policy: EnginePolicy;
}

function engineRoot(): string { return join(cacheDir(), 'engine'); }
function binPath(root = engineRoot()): string { return join(root, 'chrome-headless-shell-linux64/chrome-headless-shell'); }
function lockPath(): string { return join(engineRoot(), '.lock'); }
function versionFile(): string { return join(engineRoot(), 'engine.lock.json'); }

/** Read the recorded, verified activation (null when none). */
export function engineStatus(policy: EnginePolicy = 'pinned'): EngineStatus {
	const bin = binPath();
	if (!existsSync(bin)) return { available: false, path: null, version: null, policy };
	let version: string | null = null;
	try { version = (JSON.parse(readFileSync(versionFile(), 'utf8')) as { version: string }).version; } catch { /* pre-lockfile provisioning */ }
	if (version === null) {
		const v = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 10000 });
		version = v.status === 0 ? (v.stdout ?? '').trim() : null;
	}
	return { available: true, path: bin, version, policy };
}

/** Inter-process lock: O_EXCL create; stale locks (owner pid dead) are broken.
 * Returns a release function. Throws IO_ERROR when another live process holds it. */
function acquireLock(timeoutMs = 120000): () => void {
	mkdirSync(engineRoot(), { recursive: true });
	const lp = lockPath();
	const deadline = Date.now() + timeoutMs;
	for (;;) {
		try {
			const fd = openSync(lp, 'wx');
			writeFileSync(fd, String(process.pid));
			closeSync(fd);
			return () => { try { unlinkSync(lp); } catch { /* already gone */ } };
		} catch (e) {
			if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw new YamPdfError('IO_ERROR', 'engine', `lock failed: ${String(e)}`);
			// Stale detection: owner pid no longer alive.
			try {
				const pid = Number(readFileSync(lp, 'utf8').trim());
				if (Number.isInteger(pid) && pid > 0) {
					try { process.kill(pid, 0); }
					catch { unlinkSync(lp); continue; } // owner dead -> break stale lock
				}
			} catch { /* unreadable lock: treat as held */ }
			if (Date.now() > deadline) throw new YamPdfError('IO_ERROR', 'engine', 'another provisioning holds the lock (timeout)');
			spawnSync('sleep', ['0.2']);
		}
	}
}

/** Traversal-safe extraction: unzip to a temp dir, reject any entry escaping it. */
function safeUnzip(zip: string, dest: string): void {
	const list = spawnSync('unzip', ['-Z1', zip], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
	if (list.status !== 0) throw new YamPdfError('ENGINE_UNAVAILABLE', 'engine', `cannot list zip: ${(list.stderr ?? '').slice(0, 200)}`);
	for (const entry of (list.stdout ?? '').split('\n').filter(Boolean)) {
		if (entry.startsWith('/') || entry.split('/').includes('..')) {
			throw new YamPdfError('SECURITY_POLICY', 'engine', `zip entry escapes destination: ${entry}`);
		}
	}
	const u = spawnSync('unzip', ['-q', '-o', zip, '-d', dest], { encoding: 'utf8' });
	if (u.status !== 0) throw new YamPdfError('ENGINE_UNAVAILABLE', 'engine', `unzip failed: ${(u.stderr ?? '').slice(0, 200)}`);
	// Symlink defense: the pinned headless-shell zip contains none; reject any.
	for (const e of readdirSync(dest, { recursive: true }) as string[]) {
		const p = join(dest, e);
		try { if (statSync(p).isSymbolicLink()) throw new YamPdfError('SECURITY_POLICY', 'engine', `symlink in engine archive: ${e}`); }
		catch (err) { if (err instanceof YamPdfError) throw err; }
	}
}

/** Provision the pinned engine (policy 'pinned'). Verified download to temp,
 * size cap, lock, atomic activation, lockfile. 'offline' NEVER downloads.
 * Returns the engine binary path; throws stable YamPdfError on any failure. */
export async function ensureEngine(policy: EnginePolicy = 'pinned'): Promise<string> {
	const status = engineStatus(policy);
	if (status.available) return status.path!;
	if (policy === 'offline') {
		throw new YamPdfError('ENGINE_UNAVAILABLE', 'engine', 'offline policy: no provisioned engine and no download permitted');
	}
	if (ENGINE_PIN.revoked.includes(ENGINE_PIN.version)) {
		throw new YamPdfError('SECURITY_POLICY', 'engine', `pinned version ${ENGINE_PIN.version} is revoked`);
	}
	const release = acquireLock();
	const root = engineRoot();
	const tmp = join(root, `.tmp-${process.pid}`);
	try {
		// Re-check under the lock: another process may have activated already.
		if (existsSync(binPath())) return binPath();
		mkdirSync(tmp, { recursive: true });
		const zip = join(tmp, 'engine.zip');
		const res = await fetch(ENGINE_PIN.url);
		if (!res.ok || !res.body) throw new YamPdfError('ENGINE_UNAVAILABLE', 'engine', `download failed: HTTP ${res.status}`);
		let received = 0;
		const sink = createWriteStream(zip);
		const counted = new TransformStream<Uint8Array, Uint8Array>({
			transform(chunk, controller) {
				received += chunk.byteLength;
				if (received > ENGINE_PIN.maxBytes) {
					controller.error(new YamPdfError('SECURITY_POLICY', 'engine', `download exceeds size cap (${ENGINE_PIN.maxBytes} bytes)`));
					return;
				}
				controller.enqueue(chunk);
			},
		});
		await pipeline(Readable.fromWeb(res.body as never), counted as never, sink);
		// Streaming SHA-256 verification BEFORE extraction/execution.
		const hash = createHash('sha256');
		for await (const chunk of createReadStream(zip)) hash.update(chunk);
		const digest = hash.digest('hex');
		if (digest !== ENGINE_PIN.sha256) {
			throw new YamPdfError('ENGINE_VERSION_MISMATCH', 'engine', `checksum mismatch: expected ${ENGINE_PIN.sha256}, got ${digest} — nothing activated`);
		}
		const extract = join(tmp, 'extracted');
		mkdirSync(extract, { recursive: true });
		safeUnzip(zip, extract);
		const newBin = join(extract, 'chrome-headless-shell-linux64/chrome-headless-shell');
		if (!existsSync(newBin)) throw new YamPdfError('ENGINE_UNAVAILABLE', 'engine', 'archive does not contain the expected binary');
		const v = spawnSync(newBin, ['--version'], { encoding: 'utf8', timeout: 15000 });
		if (v.status !== 0) throw new YamPdfError('ENGINE_UNAVAILABLE', 'engine', 'provisioned binary does not run');
		// Atomic activation: rename the extracted tree into place. The previous
		// valid version (if any) was already absent here; recovery keeps the
		// last activated tree under engine.prev/ when replacing (future bumps).
		const target = join(root, 'chrome-headless-shell-linux64');
		if (existsSync(target)) {
			const prev = join(root, 'engine.prev');
			rmSync(prev, { recursive: true, force: true });
			renameSync(target, prev);
		}
		renameSync(join(extract, 'chrome-headless-shell-linux64'), target);
		writeFileSync(versionFile(), JSON.stringify({ version: ENGINE_PIN.version, sha256: digest, activatedAt: new Date().toISOString() }, null, 2));
		return binPath();
	} finally {
		rmSync(tmp, { recursive: true, force: true });
		release();
	}
}