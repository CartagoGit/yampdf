import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { CACHE_FIXTURE_SOURCES } from '../cache/repository-cache-fixture.helper.ts';
import {
	decodeNativeImageEvidenceResult, NativeError, NATIVE_AUX_MONITOR_FLAG, NATIVE_AUX_OUTPUT_BYTES, NATIVE_WORKER_INSPECTION_OUTPUT_BYTES,
	runNativeAuxiliary, runNativeAuxiliaryAsync,
	WINDOWS_PROCESS_EVIDENCE_SCRIPT, windowsProcessNameFilter,
} from '../../../libs/native/native.helper.ts';

function frame(header: Record<string, unknown>, payload: Buffer): Buffer {
	const encoded = Buffer.from(JSON.stringify({ ...header, payloadLength: payload.byteLength }));
	const length = Buffer.alloc(4);
	length.writeUInt32BE(encoded.byteLength);
	return Buffer.concat([length, encoded, payload]);
}

const imagePlacement = {
	placementId: 'img-000001',
	pageIndex: 2,
	source: { kind: 'inline-data', mime: 'image/png', sha256: 'a'.repeat(64), pixelSha256: 'b'.repeat(64), byteLength: 16 },
	natural: { widthPx: 720, heightPx: 480 },
	printed: { cssWidthPx: 960, cssHeightPx: 640, widthPt: 720, heightPt: 480 },
	embedded: { status: 'exact-pixels', widthPx: 720, heightPx: 480, colorComponents: 3, retainedPixelRatio: 1, psnrDb: null },
};

function imageEvidenceFramePair(value: unknown, pdf = Buffer.from('%PDF-test')): Buffer {
	return Buffer.concat([
		frame({ ok: true, kind: 'pdf' }, pdf),
		frame({ ok: true, kind: 'json' }, Buffer.from(JSON.stringify(value))),
	]);
}

function projectionWithPlacement(placement: unknown = imagePlacement) {
	return {
		schemaVersion: 1,
		documents: [{ sourceOrdinal: 1, evidence: { schemaVersion: 1, complete: true, truncated: false, omittedPlacementCount: 0, placements: [placement] } }],
	};
}

describe('native image evidence frames', () => {
	test('preserves a worker compile error frame when image evidence was requested', () => {
		const error = frame({ ok: false, code: 'COMPILE_FAILED', operation: 'styles', message: 'Undefined variable.' }, Buffer.alloc(0));
		expect(() => decodeNativeImageEvidenceResult(error)).toThrow(NativeError);
		expect(() => decodeNativeImageEvidenceResult(error)).toThrow('[COMPILE_FAILED] styles: Undefined variable.');
	});

	test('decodes an unchanged PDF frame and typed source metadata frame', () => {
		const pdf = Buffer.from('%PDF-test');
		const result = decodeNativeImageEvidenceResult(imageEvidenceFramePair(projectionWithPlacement(), pdf));
		expect(result.pdf).toEqual(pdf);
		expect(result.imageEvidence.schemaVersion).toBe(1);
		if ('documents' in result.imageEvidence) {
			expect(result.imageEvidence.documents[0]?.sourceOrdinal).toBe(1);
			expect(result.imageEvidence.documents[0]?.evidence?.placements[0]?.pageIndex).toBe(2);
		}
	});

	test('rejects URLs and unknown fields at the native frame boundary', () => {
		const url = 'https://example.invalid/synthetic-source.png';
		const omitted = { schemaVersion: 1, available: false, reason: 'metadataLimit' } as const;
		expect(decodeNativeImageEvidenceResult(imageEvidenceFramePair(omitted)).imageEvidence).toEqual(omitted);

		for (const value of [
			{ ...projectionWithPlacement(), debug: url },
			projectionWithPlacement({ ...imagePlacement, source: { ...imagePlacement.source, url } }),
			projectionWithPlacement({ ...imagePlacement, printed: { ...imagePlacement.printed, note: url } }),
			projectionWithPlacement({ ...imagePlacement, placementId: url }),
			{ ...omitted, debug: url },
		]) {
			expect(() => decodeNativeImageEvidenceResult(imageEvidenceFramePair(value))).toThrow('invalid metadata shape');
		}
	});

	test('rejects truncated or URL-bearing metadata with a stable diagnostic', () => {
		const pdf = frame({ ok: true, kind: 'pdf' }, Buffer.from('pdf'));
		const urlMetadata = Buffer.from('{"schemaVersion":1,"documents":[],"debug":"data:image/png;base64,secret"}');
		const urlFrame = frame({ ok: true, kind: 'json' }, urlMetadata);
		expect(() => decodeNativeImageEvidenceResult(Buffer.concat([pdf, urlFrame.subarray(0, urlFrame.length - 1)]))).toThrow(NativeError);
		expect(() => decodeNativeImageEvidenceResult(Buffer.concat([pdf, urlFrame]))).toThrow('invalid metadata shape');
	});
});

describe('Windows native process evidence query', () => {
	test('escapes WQL string literals before constructing the process-name filter', () => {
		expect(windowsProcessNameFilter(String.raw`worker\runner'name.exe`)).toBe(String.raw`Name = 'worker\\runner\'name.exe'`);
		expect(() => windowsProcessNameFilter('')).toThrow('non-empty process name');
	});

	test('filters Win32_Process server-side and retains only exact-path evidence properties', () => {
		expect(WINDOWS_PROCESS_EVIDENCE_SCRIPT).toContain('Get-CimInstance -ClassName Win32_Process -Filter $env:YAMPDF_SMOKE_PROCESS_FILTER -Property ProcessId,ExecutablePath');
		expect(WINDOWS_PROCESS_EVIDENCE_SCRIPT).toContain('[System.StringComparer]::OrdinalIgnoreCase.Equals($_.ExecutablePath, $expected)');
	});
});

test('native monitor returns the child payload through both request clients', async () => {
	const payload = 'native auxiliary monitor proof';
	const args = ['-e', `process.stdout.write(${JSON.stringify(payload)})`];
	const options = { timeoutMs: 5_000 };
	const sync = runNativeAuxiliary('proof.resolve', process.execPath, args, options);
	const asynchronous = await runNativeAuxiliaryAsync('proof.resolve', process.execPath, args, options);
	expect(sync.stdout.toString('utf8')).toBe(payload);
	expect(asynchronous.stdout.toString('utf8')).toBe(payload);
}, 15_000);

async function checkSiblingIsolation(churn: boolean): Promise<void> {
	const ownerMarker = crypto.randomUUID();
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-monitor-'));
	// Inject a marker collision. A process alive before spawn is never part of the new tree.
	const sibling = Bun.spawn(['/bin/sleep', '15'], { env: { YAMPDF_AUX_OWNER: ownerMarker } });
	const marker = join(directory, 'detached.pid');
	try {
		// The separate session drops the environment marker. The live parent is its only ownership proof.
		const request = {
			program: '/bin/sh', args: ['-c', 'setsid env -i /bin/sleep 15 & echo $! > "$1"; wait', 'monitor-test', marker],
			ownerMarker, inputBase64: '', cwd: directory, timeoutMs: 2_000, outputBytes: NATIVE_AUX_OUTPUT_BYTES,
		};
		const preload = join(directory, 'procfs-churn.ts');
		const observed = join(directory, 'churn-observed');
		if (churn) {
			// Only the monitor sees a changed inode. Keep the PID and birth time real.
			writeFileSync(preload, `
				import { mock } from 'bun:test';
				import * as fs from 'node:fs';
				const stat = fs.statSync;
				let reads = 0;
				mock.module('node:fs', () => ({ ...fs, statSync(path, ...args) {
					const info = stat(path, ...args);
					if (path !== '/proc/${sibling.pid}' || ++reads === 1) return info;
					if (reads === 2) fs.writeFileSync(${JSON.stringify(observed)}, 'changed');
					return { ...info, ino: info.ino + 1 };
				} }));
			`);
		}
		const result = spawnSync(process.execPath, [...(churn ? ['--preload', preload] : []),
			join(import.meta.dir, 'native-auxiliary-monitor.script.ts'), NATIVE_AUX_MONITOR_FLAG],
			{ input: JSON.stringify(request), encoding: 'utf8', timeout: 5_000 });
		expect(result.status).toBe(0);
		if (churn) expect(existsSync(observed)).toBe(true);
		expect(JSON.parse(result.stdout)).toMatchObject({ timedOut: true, cleanupFailed: false });
		const pid = Number(readFileSync(marker, 'utf8').trim());
		expect(Number.isSafeInteger(pid) && pid > 0).toBe(true);
		const status = `/proc/${pid}/status`;
		const state = await Bun.file(status).text().catch((error: NodeJS.ErrnoException) => {
			if (error.code !== 'ENOENT') throw error;
			return null;
		});
		if (state !== null) expect(state).toMatch(/^State:\s+Z/m);
		const siblingState = /^State:\s+(\w)/m.exec(readFileSync(`/proc/${sibling.pid}/status`, 'utf8'))?.[1];
		expect(siblingState).toBeDefined();
		expect(siblingState).not.toBe('Z');
	} finally {
		sibling.kill();
		await sibling.exited;
		rmSync(directory, { recursive: true, force: true });
	}
}

test.skipIf(process.platform !== 'linux')('native cleanup isolates an existing sibling from a new detached child without a marker',
	() => checkSiblingIsolation(false), 8_000);
test.skipIf(process.platform !== 'linux')('native cleanup preserves an existing sibling after a procfs inode change',
	() => checkSiblingIsolation(true), 8_000);

test('inspection capture carries page geometry beyond the generic limit and stops either oversized stream', async () => {
	const options = {
		timeoutMs: 8_000,
		outputBytes: NATIVE_WORKER_INSPECTION_OUTPUT_BYTES,
		stderrBytes: NATIVE_AUX_OUTPUT_BYTES,
	};
	const write = (stream: 'stdout' | 'stderr', size: number, stayOpen = false) => [
		'-e',
		`process.${stream}.write(Buffer.alloc(${size}, 65));${stayOpen ? 'setTimeout(() => {}, 30_000)' : ''}`,
	];
	const payloadSize = NATIVE_AUX_OUTPUT_BYTES + 1;
	const allowed = await runNativeAuxiliaryAsync('worker.inspect', process.execPath, write('stdout', payloadSize), options);
	expect(allowed.stdout.byteLength).toBe(payloadSize);
	for (const [stream, limit] of [
		['stdout', NATIVE_WORKER_INSPECTION_OUTPUT_BYTES],
		['stderr', NATIVE_AUX_OUTPUT_BYTES],
	] as const) {
		const refusal = runNativeAuxiliaryAsync('worker.inspect', process.execPath, write(stream, limit + 1, true), options);
		await expect(refusal).rejects.toMatchObject({
			diagnostic: { code: 'RUNTIME_OUTPUT_LIMIT', message: `worker inspect ${stream} exceeded ${limit} bytes` },
		});
	}
}, 30_000);

/** Keep every generated artifact and compiler process in a throwaway checkout. */
function previewArtifactFixture() {
	const source = join(import.meta.dir, '../../..');
	const root = mkdtempSync(join(tmpdir(), 'preview-native-route-'));
	const crate = join(root, 'product/yampdf/core');
	const bin = join(root, 'bin');
	const release = join(crate, 'target/release');
	for (const file of [
		'releases/components.json', 'docker/toolbox/Dockerfile', 'product/yampdf/core/contract/job.schema.json',
		'product/yampdf/core/toolchain/chrome-headless-shell.json', 'libs/native/native.helper.ts',
		'libs/native/image-evidence.model.ts', 'libs/native/product-path.helper.ts', 'libs/native/chrome-toolchain.helper.ts',
		'libs/native/platform-package.service.ts', 'libs/native/java-toolchain.helper.ts',
		...CACHE_FIXTURE_SOURCES,
		'tools/scripts/ci/rust-all-targets.script.ts', 'tools/scripts/toolbox/toolbox.script.ts',
		'tools/scripts/rust/native-auxiliary-monitor.script.ts', 'tools/scripts/rust/cargo-cache.service.ts',
		'tools/scripts/rust/cargo-route.service.ts',
	]) {
		mkdirSync(dirname(join(root, file)), { recursive: true });
		copyFileSync(join(source, file), join(root, file));
	}
	mkdirSync(bin);
	symlinkSync(Bun.which('git')!, join(bin, 'git'));
	function run(code: string, extra: NodeJS.ProcessEnv = {}) {
		return spawnSync(process.execPath, ['-e', `import * as native from './libs/native/native.helper.ts'; ${code}`], {
			cwd: root, encoding: 'utf8', timeout: 60_000,
			env: { PATH: bin, CARGO_NET_OFFLINE: 'true', CARGO_TARGET_DIR: join(root, 'cache'), ...extra },
		});
	}
	return { root, crate, bin, release, run, dispose: () => rmSync(root, { force: true, recursive: true }) };
}

test.skipIf(process.platform !== 'linux')('explicit Preview artifacts fail closed and never invoke the compiler on a bad override', () => {
	const fixture = previewArtifactFixture();
	try {
		const log = join(fixture.root, 'build.log');
		writeFileSync(join(fixture.bin, 'cargo'), `#!/bin/sh\necho build >> "${log}"\nexit 1\n`, { mode: 0o700 });
		for (const [variable, call] of [['YAMPDF_NATIVE', 'nativeVersion'], ['YAMPDF_WORKER', 'prepareNativeWorker']] as const) {
			for (const path of ['relative', fixture.root, join(fixture.root, 'missing')]) {
				const result = fixture.run(`native.${call}()`, { [variable]: path });
				expect(result.status).toBe(1);
				expect(result.stderr).toContain(`${variable} must name an existing absolute file`);
			}
		}
		expect(existsSync(log)).toBe(false);
	} finally { fixture.dispose(); }
}, 15_000);

test.skipIf(process.platform !== 'linux')('cold Preview worker builds respect cancellation and timeout without leaving compiler children', () => {
	const fixture = previewArtifactFixture();
	try {
		const marker = join(fixture.root, 'compiler.pid');
		writeFileSync(join(fixture.bin, 'cargo'), `#!/bin/sh\necho $$ > "${marker}"\nexec /bin/sleep 15\n`, { mode: 0o700 });
		const cancelled = fixture.run(`
			const controller = new AbortController();
			const timer = setInterval(() => {
				if (Bun.file('compiler.pid').size > 0) controller.abort();
			}, 10);
			try { await native.nativeInspectAsync('unused.pdf', controller.signal); }
			catch (error) { console.log(error.diagnostic.code, error.diagnostic.operation); }
			finally { clearInterval(timer); }
		`, { YAMPDF_NATIVE_WORKER_TIMEOUT_MS: '5000' });
		expect(cancelled.stdout.trim()).toBe('RUNTIME_CANCELLED worker.build');
		expect(() => process.kill(Number(readFileSync(marker, 'utf8')), 0)).toThrow();
		rmSync(marker);
		const timedOut = fixture.run('native.prepareNativeWorker()', { YAMPDF_NATIVE_WORKER_TIMEOUT_MS: '1500' });
		expect(timedOut.stderr).toContain('worker build exceeded 1500 ms');
		expect(() => process.kill(Number(readFileSync(marker, 'utf8')), 0)).toThrow();
		expect(existsSync(fixture.release)).toBe(false);
	} finally { fixture.dispose(); }
}, 20_000);

test.skipIf(process.env.YAMPDF_TEST_CARGO_TOOLBOX !== '1')('Preview builds just the missing artifact offline, reuses prebuilt files and respects explicit paths', () => {
	const fixture = previewArtifactFixture();
	try {
		const { crate, release, run } = fixture;
		mkdirSync(join(crate, 'src/bin'), { recursive: true });
		writeFileSync(join(crate, 'Cargo.toml'), '[package]\nname = "yampdf"\nversion = "1.0.0"\nedition = "2021"\n[lib]\ncrate-type = ["cdylib"]\n');
		writeFileSync(join(crate, 'Cargo.lock'), 'version = 4\n\n[[package]]\nname = "yampdf"\nversion = "1.0.0"\n');
		writeFileSync(join(crate, 'src/lib.rs'), `
			#[no_mangle] pub extern "C" fn yampdf_version() -> *const u8 { b"fixture\\0".as_ptr() }
			#[no_mangle] pub extern "C" fn yampdf_free() {}
			#[no_mangle] pub extern "C" fn yampdf_render_json() -> i32 { -1 }
		`);
		const probe = frame({ ok: false, code: 'INVALID_INPUT', operation: 'inspect' }, Buffer.alloc(0));
		writeFileSync(join(crate, 'src/bin/yampdf-worker.rs'), `use std::io::Write; fn main(){std::io::stdout().write_all(&[${[...probe]}]).unwrap();}`);
		writeFileSync(join(crate, 'src/bin/yampdf-engine.rs'), 'fn main(){println!("{}", r#"{"state":"missing","available":false}"#);}');
		const lib = join(release, 'libyampdf.so');
		const worker = join(release, 'yampdf-worker');
		const manager = join(release, 'yampdf-engine');
		const version = run('console.log(native.nativeVersion())');
		if (version.status) throw new Error(version.stderr);
		expect(version.stdout.trim()).toBe('fixture');
		expect(existsSync(worker)).toBe(false);
		expect(existsSync(manager)).toBe(false);
		expect(run('native.prepareNativeWorker()').status).toBe(0);
		expect(existsSync(worker)).toBe(true);
		expect(existsSync(manager)).toBe(false);
		expect(run('console.log((await native.nativeEngineStatusAsync(new AbortController().signal)).state)').stdout.trim()).toBe('missing');
		rmSync(manager);
		expect(run('console.log(native.nativeEngineStatus().state)').stdout.trim()).toBe('missing');

		const warm = 'native.prepareNativeWorker(); console.log(native.nativeVersion(), native.nativeEngineStatus().state)';
		expect(run(warm, { YAMPDF_TOOLCHAIN: 'host' }).stdout.trim()).toBe('fixture missing');
		const explicit = { YAMPDF_TOOLCHAIN: 'host', YAMPDF_NATIVE: join(fixture.root, 'library'), YAMPDF_WORKER: join(fixture.root, 'worker') };
		copyFileSync(lib, explicit.YAMPDF_NATIVE);
		copyFileSync(worker, explicit.YAMPDF_WORKER);
		rmSync(lib);
		rmSync(worker);
		expect(run(warm, explicit).stdout.trim()).toBe('fixture missing');
		expect(existsSync(lib) || existsSync(worker)).toBe(false);

		// Abort only after the actual build container has started its Rust build script.
		writeFileSync(join(crate, 'build.rs'), `fn main() {
			let cache = std::path::PathBuf::from(std::env::var_os("CARGO_HOME").unwrap());
			std::fs::write(cache.parent().unwrap().join("started"), std::env::var("HOSTNAME").unwrap()).unwrap();
			std::thread::sleep(std::time::Duration::from_secs(20));
		}`);
		rmSync(manager);
		const cancelled = run(`
			import { readdirSync, readFileSync, existsSync } from 'node:fs';
			const controller = new AbortController();
			const marker = 'cache/' + readdirSync('cache').find(dir => dir.startsWith('toolbox-')) + '/started';
			const timer = setInterval(() => {
				if (existsSync(marker)) controller.abort();
			}, 25);
			try { await native.nativeEngineStatusAsync(controller.signal); }
			catch (error) { console.log(error.diagnostic.code, error.diagnostic.operation, readFileSync(marker, 'utf8')); }
			finally { clearInterval(timer); }
		`);
		expect(cancelled.stdout.trim()).toMatch(/^RUNTIME_CANCELLED engine\.build [a-f0-9]{12}$/u);
		const id = cancelled.stdout.trim().split(' ')[2]!;
		const container = spawnSync('/usr/bin/docker', ['container', 'inspect', id], { encoding: 'utf8', timeout: 2_000 });
		expect(container.stderr).toMatch(/No such (?:container|object)/iu);
		expect(existsSync(manager)).toBe(false);
	} finally { fixture.dispose(); }
}, 90_000);
