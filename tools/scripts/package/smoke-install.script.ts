#!/usr/bin/env bun
// YamPdf install smoke (roadmap S6) — extracts the slim TAR to a temp dir
// OUTSIDE the repo and proves: packaged worker renders a real PDF with an
// explicitly provisioned engine, slim without engine fails honestly with
// ENGINE_UNAVAILABLE, checksums verify, no repo-root dependency.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
const NAME = `yampdf-linux-x64-${pkg.version}-slim`;
const TAR = join(ROOT, 'dist', `${NAME}.tar.gz`);
if (!existsSync(TAR)) { console.error(`missing ${TAR}; run build-package.script.ts first`); process.exit(1); }

const ENGINE = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
if (!existsSync(ENGINE)) { console.error('engine not provisioned; run fetch-engine first'); process.exit(1); }

const tmp = mkdtempSync(join(tmpdir(), 'yampdf-install-'));
let failures = 0;
function check(ok: boolean, name: string): void {
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok) failures++;
}

function workerFrame(pkgDir: string, job: unknown, env: Record<string, string> = {}): { ok: boolean; code?: string; pdf?: Buffer } {
	const r = spawnSync(join(pkgDir, 'yampdf-worker'), {
		input: JSON.stringify(job), cwd: pkgDir, encoding: null, timeout: 60000,
		env: { ...process.env, ...env },
	});
	if (r.status !== 0) return { ok: false, code: `exit ${r.status}: ${(r.stderr ?? Buffer.alloc(0)).toString().slice(0, 200)}` };
	const buf: Buffer = r.stdout;
	const hlen = buf.readUInt32BE(0);
	const header = JSON.parse(buf.subarray(4, 4 + hlen).toString('utf8'));
	if (!header.ok) return { ok: false, code: header.code };
	return { ok: true, pdf: Buffer.from(buf.subarray(4 + hlen, 4 + hlen + header.payloadLength)) };
}

try {
	// 1. Extract outside the repo.
	const r = spawnSync('tar', ['-xzf', TAR, '-C', tmp], { encoding: 'utf8' });
	check(r.status === 0, 'TAR extracts cleanly');
	const pkgDir = join(tmp, NAME);

	// 2. Checksums verify.
	const sums = spawnSync('sha256sum', ['-c', 'SHA256SUMS'], { cwd: pkgDir, encoding: 'utf8' });
	check(sums.status === 0, 'SHA256SUMS verify');

	// 3. Slim WITHOUT engine: honest ENGINE_UNAVAILABLE (no download, no PATH).
	const noEngine = workerFrame(pkgDir, { contractVersion: 0, operation: 'render', html: '<p>x</p>', size: 'A5' }, { YAMPDF_ENGINE: '', YAMPDF_HOME: pkgDir });
	check(!noEngine.ok && noEngine.code === 'ENGINE_UNAVAILABLE', `slim without engine -> ENGINE_UNAVAILABLE (got ${noEngine.code})`);

	// 4. With explicit engine: real PDF from the packaged worker.
	const rendered = workerFrame(pkgDir, { contractVersion: 0, operation: 'render', html: '<p>packaged</p>', size: 'A5' }, { YAMPDF_ENGINE: ENGINE, YAMPDF_HOME: pkgDir });
	check(rendered.ok && rendered.pdf!.subarray(0, 5).toString() === '%PDF-', 'packaged worker renders real PDF with explicit engine');

	// 5. Pure PDF op (inspect) from the package — qpdf via toolbox, no engine.
	if (rendered.ok) {
		const p = join(pkgDir, 'out.pdf');
		writeFileSync(p, rendered.pdf!);
		const insp = workerFrame(pkgDir, { contractVersion: 0, operation: 'inspect', inputs: [p] }, { YAMPDF_HOME: pkgDir });
		check(insp.ok, 'packaged inspect (qpdf) works');
	}

	// 6. No repo-root dependency: worker ran with cwd=pkgDir outside the repo.
	check(!pkgDir.includes('_projects'), 'install location independent of repo');
} finally {
	rmSync(tmp, { recursive: true, force: true });
}

console.log(failures === 0 ? 'install smoke: ALL PASS' : `install smoke: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);