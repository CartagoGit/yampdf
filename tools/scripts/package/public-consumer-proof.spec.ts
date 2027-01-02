import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { ROOT } from '../release/engine/git.helper.ts';
import { COMPOSER_METADATA } from '../release/engine/composer-metadata.service.ts';
import { assertPublicProofOutput, parsePublicConsumerProofArgs, runPublicConsumerProof, type PublicProofDependencies } from './public-consumer-proof.script.ts';
import { validatePublicConsumerReceipt } from './public-consumer-receipt.service.ts';

const digest = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
const version = '0.99.0';
const commit = 'a'.repeat(40);
const npmTarball = `https://registry.npmjs.org/yampdf/-/yampdf-${version}.tgz`;
function fixture(kind: 'npm' | 'php' = 'npm', options: { mismatch?: string; cleanupFailure?: boolean; tarballStatuses?: readonly number[] } = {}) {
	const owned = createRepositoryFixture(ROOT);
	const root = join(owned, 'repo');
	const output = join(root, '.cache/yampdf/checkpoints/proof.json');
	mkdirSync(dirname(output), { recursive: true });
	const scratch = join(owned, 'consumer-scratch');
	const workerBytes = Buffer.from('synthetic official worker');
	const engineBytes = Buffer.from('synthetic official browser');
	const manifest = JSON.parse(readFileSync(join(ROOT, 'product/yampdf/bindings/php/src/worker-assets.json'), 'utf8'));
	Object.assign(manifest, { releaseTag: 'v0.99.0', revision: commit });
	const asset = manifest.assets.find((entry: { target: string }) => entry.target === 'linux-x64-glibc');
	Object.assign(asset, { bytes: workerBytes.length, sha256: digest(workerBytes) });
	const manifestBytes = Buffer.from(JSON.stringify(manifest));
	const pin = { version: '158.0.0.1', revoked: [], targets: { 'linux-x64-glibc': { sha256: 'b'.repeat(64), archiveRoot: 'browser', executable: 'chrome-headless-shell' } } };
	const integrity = 'sha512-YQ==';
	const calls: Array<{ command: string[]; network: boolean }> = [];
	const urls: string[] = [];
	const delays: number[] = [];
	let tarballProbes = 0;
	const put = (path: string, value: Uint8Array | string | object) => {
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, typeof value === 'string' || value instanceof Uint8Array ? value : JSON.stringify(value));
	};
	const source = { type: 'git', url: 'https://github.com/CartagoGit/yampdf.git', reference: commit };
	const dist = { type: 'zip', reference: commit, url: `https://api.github.com/repos/CartagoGit/yampdf/zipball/${commit}` };
	const deps: PublicProofDependencies = {
		git(args) {
			if (args[0] === 'cat-file') return options.mismatch === 'tag' ? 'commit' : 'tag';
			if (args[0] === 'show') return JSON.stringify(args[1]!.endsWith('worker-assets.json') ? manifest : pin);
			if (args[0] === 'merge-base') return '';
			return commit;
		},
		async read(url, request) {
			urls.push(url);
			expect(request.credentials).toBe('omit');
			expect(new Headers(request.headers).has('authorization')).toBe(false);
			let document: unknown;
			if (url === COMPOSER_METADATA) document = { packages: { 'yampdf/yampdf': [{ name: 'yampdf/yampdf', version, version_normalized: `${version}.0`, source, dist }] } };
			else if (url.includes('dist-tags')) document = { latest: version };
			else if (url.startsWith('https://registry.npmjs.org/')) document = { name: 'yampdf', version, gitHead: commit, dist: { integrity, tarball: options.mismatch === 'tarball' ? 'https://other.invalid/file.tgz' : npmTarball } };
			else if (url.startsWith('https://api.github.com/')) document = { tag_name: manifest.releaseTag, draft: false, assets: [
				{ name: asset.filename, size: asset.bytes, digest: `sha256:${options.mismatch === 'official-worker' ? 'f'.repeat(64) : asset.sha256}` },
				{ name: 'worker-assets.json', size: manifestBytes.length, digest: `sha256:${digest(manifestBytes)}` },
			] };
			else return new Response(options.mismatch === 'official-manifest' ? '{}' : manifestBytes);
			return new Response(JSON.stringify(document), { headers: { date: new Date().toUTCString(), ...(options.mismatch === 'stale' ? { age: '301' } : {}) } });
		},
		createFixture() { mkdirSync(scratch); return scratch; },
		removeFixture(path) {
			if (options.cleanupFailure) throw new Error('synthetic credential must never escape');
			rmSync(path, { recursive: true, force: true });
		},
		async wait(milliseconds) { delays.push(milliseconds); },
		toolbox(path, command, network) {
			calls.push({ command, network });
			if (command[0] === 'node' && command[1] === '--input-type=module') {
				expect(command.at(-2)).toBe(npmTarball);
				expect(network).toBe(true);
				const index = tarballProbes++;
				return Buffer.from(String(options.tarballStatuses?.[index] ?? options.tarballStatuses?.at(-1) ?? 200));
			}
			if (command[0] === 'npm') {
				put(join(path, 'consumer/node_modules/yampdf/package.json'), { version });
				put(join(path, 'consumer/node_modules/yampdf/dist/worker-assets.json'), manifestBytes);
				put(join(path, 'consumer/package-lock.json'), { packages: { 'node_modules/yampdf': { version, integrity: options.mismatch === 'lock' ? 'wrong' : integrity } } });
			} else if (command.includes('composer')) {
				put(join(path, 'consumer/vendor/yampdf/yampdf/composer.json'), { version });
				put(join(path, 'consumer/vendor/yampdf/yampdf/product/yampdf/bindings/php/src/worker-assets.json'), manifestBytes);
				put(join(path, 'consumer/composer.lock'), { packages: [{ name: 'yampdf/yampdf', version, source, dist: options.mismatch === 'lock' ? { ...dist, reference: 'f'.repeat(40) } : dist }] });
			} else if (command.includes('-e') && options.mismatch === 'import') {
				mkdirSync(join(path, 'runtime-cache/yampdf'), { recursive: true });
			} else if (command.includes('probe.cjs') || command.includes('probe.php')) {
				const warm = command.includes('warm');
				if (warm) expect(network).toBe(false);
				const workerCache = kind === 'npm' ? 'home/.cache/yampdf/workers' : 'runtime-cache/yampdf/workers';
				put(join(path, workerCache, manifest.releaseTag, asset.sha256, asset.filename), workerBytes);
				const engineRoot = join(path, 'runtime-cache/yampdf/engine', pin.version, 'linux-x64-glibc');
				put(join(engineRoot, 'browser/chrome-headless-shell'), engineBytes);
				put(join(engineRoot, 'engine.lock.json'), { version: pin.version, sha256: options.mismatch === 'engine' ? 'f'.repeat(64) : pin.targets['linux-x64-glibc'].sha256, binarySha256: digest(engineBytes) });
				put(join(path, 'consumer', warm ? 'warm.pdf' : 'cold.pdf'), '%PDF synthetic oracle fixture');
				return Buffer.from(JSON.stringify({ version: { bindingVersion: version, coreVersion: manifest.coreVersion, ...(options.mismatch === 'receipt-bound' ? { extra: 'x'.repeat(70 * 1024) } : {}) }, pages: 1, noWorkerProcessRemained: options.mismatch !== 'process' }));
			} else if (command[0] === 'qpdf' && options.mismatch === 'qpdf') throw new Error('secret-bearing tool stderr');
			else if (command[0] === 'pdfinfo') return Buffer.from('Pages: 1\nPage size: 419.528 x 595.276 pts\n');
			else if (command[0] === 'pdftotext') return Buffer.from(`YamPdf public ${kind} installed default render`);
			else if (command.includes('--version')) return Buffer.from('v24.0.0');
			else if (command.includes('echo PHP_VERSION;')) return Buffer.from('8.2.0');
			return Buffer.from('');
		},
	};
	const args = [kind, version, commit, `--output=${output}`];
	return { root, output, scratch, calls, urls, delays, deps, args, manifest, pin, cleanup: () => rmSync(owned, { recursive: true, force: true }) };
}

test('import/help/default plan and malformed CLI perform no network, Git, toolbox or installation', async () => {
	const f = fixture();
	try {
		const inert = new Proxy({}, { get() { throw new Error('No dependency may be touched by an inert plan'); } }) as PublicProofDependencies;
		expect(await runPublicConsumerProof(['--help'], f.root, inert)).toHaveProperty('help');
		expect(await runPublicConsumerProof(f.args, f.root, inert)).toMatchObject({ mode: 'read-only-plan', consumerNetwork: { cold: 'bridge', warm: 'none' } });
		expect(existsSync(f.output)).toBe(false);
		for (const args of [[], ['npm', version, commit, '--exact', `--output=${f.output}`], [...f.args, '--live=1'], [...f.args, '--live', '--live'], [...f.args, '--unknown']]) {
			expect(() => parsePublicConsumerProofArgs(args)).toThrow();
		}
	} finally { f.cleanup(); }
});
test('new receipt outputs cannot replace old proofs or traverse symlinks/outside roots', () => {
	const f = fixture();
	try {
		writeFileSync(f.output, 'old proof');
		expect(() => assertPublicProofOutput(f.root, f.output)).toThrow();
		expect(readFileSync(f.output, 'utf8')).toBe('old proof');
		expect(() => assertPublicProofOutput(f.root, join(f.root, 'outside.json'))).toThrow();
		symlinkSync(dirname(f.output), join(dirname(f.output), 'link'));
		expect(() => assertPublicProofOutput(f.root, join(dirname(f.output), 'link/new.json'))).toThrow();
		expect(() => assertPublicProofOutput(f.root, dirname(f.output) + '/link/../new.json')).toThrow();
	} finally { f.cleanup(); }
});
test('ordinary npm and exact/default Composer measured paths emit durable compatible proofs without live tools', async () => {
	for (const kind of ['npm', 'php'] as const) for (const exact of kind === 'php' ? [false, true] : [false]) {
		const f = fixture(kind);
		try {
			const proof = await runPublicConsumerProof([...f.args, '--live', ...(exact ? ['--exact'] : [])], f.root, f.deps);
			expect(proof).toMatchObject({ schemaVersion: 1, protocol: 'public-installed-default-render-v1', result: 'passed', exactConstraint: exact, scratchRemoved: true });
			expect(existsSync(f.scratch)).toBe(false);
			expect(JSON.parse(readFileSync(f.output, 'utf8'))).toEqual(proof);
			expect(f.calls.find(call => call.command.includes('warm'))).toMatchObject({ network: false });
			expect(f.calls.filter(call => call.command[0] === 'qpdf')).toHaveLength(2);
			if (kind === 'npm') expect(f.calls.find(call => call.command[0] === 'npm')?.command).toEqual(['npm', 'install', 'yampdf', '--no-audit', '--no-fund']);
			else expect(f.calls[0]?.command).toContain(exact ? `yampdf/yampdf:${version}` : 'yampdf/yampdf');
			const integrity = kind === 'npm' ? { npmIntegrity: 'sha512-YQ==' } : {};
			const expectation = { kind, version, commit, worker: f.manifest, engine: { version: f.pin.version, archiveSha256: f.pin.targets['linux-x64-glibc'].sha256 }, exactConstraint: exact, ...integrity };
			expect(validatePublicConsumerReceipt(proof, expectation).protocol).toBe('public-installed-default-render-v1');
			for (const mutation of [
				{ schemaVersion: 99 }, { protocol: 'unknown' }, { producerSourceSha256: 'missing' },
				{ network: { cold: 'bridge', warm: 'bridge' } }, { finishedAt: '2000-01-01T00:00:00Z' },
				{ cold: { ...(proof as Record<string, Record<string, unknown>>).cold, qpdf: undefined } },
			]) expect(() => validatePublicConsumerReceipt({ ...proof, ...mutation }, expectation)).toThrow();
		} finally { f.cleanup(); }
	}
});

test('npm and Composer proof durations stay nonnegative integer milliseconds when the wall clock moves backwards', async () => {
	for (const kind of ['npm', 'php'] as const) {
		const f = fixture(kind);
		const originalNow = Date.now;
		let wallTime = originalNow();
		let elapsed = 0;
		const toolbox = f.deps.toolbox;
		f.deps.monotonicNow = () => elapsed;
		f.deps.toolbox = (path, command, network) => {
			const output = toolbox(path, command, network);
			if (command[0] === 'npm' || command.includes('composer')) {
				elapsed += 11.6;
				wallTime -= 730;
			} else if (command.includes('probe.cjs') || command.includes('probe.php')) {
				elapsed += command.includes('warm') ? 9.7 : 7.3;
				wallTime -= 730;
			}
			return output;
		};
		Date.now = () => wallTime;
		try {
			const proof = await runPublicConsumerProof([...f.args, '--live'], f.root, f.deps);
			const utc = expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u);
			expect(proof).toMatchObject({ result: 'passed', installMilliseconds: 12,
				cold: { milliseconds: 7 }, warm: { milliseconds: 10 }, startedAt: utc, finishedAt: utc });
			expect(f.calls.find(call => call.command.includes('warm'))).toMatchObject({ network: false });
		} finally {
			Date.now = originalNow;
			f.cleanup();
		}
	}
});

test('npm waits for a temporarily unpropagated exact archive and keeps the ordinary install', async () => {
	const f = fixture('npm', { tarballStatuses: [404, 200] });
	try {
		const proof = await runPublicConsumerProof([...f.args, '--live'], f.root, f.deps);
		expect(proof).toMatchObject({ result: 'passed', scratchRemoved: true });
		expect(f.calls.slice(0, 3).map(({command}) => command[0])).toEqual(['node', 'node', 'npm']);
		expect(f.delays).toHaveLength(1);
		expect(f.delays[0]).toBeLessThanOrEqual(15_000);
	} finally { f.cleanup(); }
});

test('npm readiness respects the remaining monotonic budget after a late wake and clock rollback', async () => {
	const f = fixture('npm', { tarballStatuses: [404] });
	const originalNow = Date.now;
	let wallTime = originalNow();
	let elapsed = 0.25;
	const wait = f.deps.wait!;
	f.deps.monotonicNow = () => elapsed;
	f.deps.wait = async milliseconds => {
		await wait(milliseconds);
		elapsed += f.delays.length === 1 ? 299_992.4 : milliseconds;
		wallTime -= 730;
	};
	Date.now = () => wallTime;
	try {
		const proof = await runPublicConsumerProof([...f.args, '--live'], f.root, f.deps);
		expect(proof).toMatchObject({ result: 'failed', scratchRemoved: true,
			error: 'Public npm tarball remained unavailable after the propagation window (HTTP 404)' });
		expect(f.calls.map(({ command }) => [command[0], command.at(-1)])).toEqual([['node', '15000'], ['node', '7']]);
		expect(f.delays).toEqual([15_000, 7]);
	} finally {
		Date.now = originalNow;
		f.cleanup();
	}
});

test('npm readiness fails closed on a persistent 404, a nonretryable status or an unapproved tarball', async () => {
	const cases = [
		{ options: { tarballStatuses: [404] }, probes: 21, delays: 20, error: 'Public npm tarball remained unavailable after the propagation window (HTTP 404)' },
		{ options: { tarballStatuses: [403] }, probes: 1, delays: 0, error: 'Public npm tarball readiness probe failed (HTTP 403)' },
		{ options: { tarballStatuses: [302] }, probes: 1, delays: 0, error: 'Public npm tarball readiness probe failed (HTTP 302)' },
		{ options: { mismatch: 'tarball' }, probes: 0, delays: 0, error: 'Public registry installation or managed default-render verification failed' },
	];
	for (const { options, probes, delays, error } of cases) {
		const f = fixture('npm', options);
		try {
			const proof = await runPublicConsumerProof([...f.args, '--live'], f.root, f.deps);
			expect(proof).toMatchObject({ result: 'failed', scratchRemoved: true, error });
			expect(f.calls.map(({command}) => command[0])).toEqual(Array(probes).fill('node'));
			expect(f.delays).toHaveLength(delays);
		} finally { f.cleanup(); }
	}
});

test('source, lock, official assets, engine, oracle, process and cleanup failures never become passing evidence', async () => {
	for (const mismatch of ['tag', 'lock', 'official-worker', 'official-manifest', 'engine', 'qpdf', 'process', 'cleanup', 'import', 'stale', 'receipt-bound']) {
		const f = fixture('npm', { mismatch, cleanupFailure: mismatch === 'cleanup' });
		try {
			if (mismatch === 'tag') {
				await expect(runPublicConsumerProof([...f.args, '--live'], f.root, f.deps)).rejects.toThrow();
				expect(f.urls).toHaveLength(0); expect(f.calls).toHaveLength(0);
			} else {
				const proof = await runPublicConsumerProof([...f.args, '--live'], f.root, f.deps);
				expect(proof).toMatchObject({ result: 'failed' });
				expect(JSON.stringify(proof)).not.toContain('secret-bearing');
				expect(JSON.stringify(proof)).not.toContain('synthetic credential');
			}
		} finally { f.cleanup(); }
	}
});


test('partial scratch creation failure emits failed bounded evidence without claiming cleanup', async () => {
	const f = fixture();
	try {
		f.deps.createFixture = () => { mkdirSync(f.scratch); throw new Error('injected partial creation'); };
		expect(await runPublicConsumerProof([...f.args, '--live'], f.root, f.deps)).toMatchObject({ result: 'failed', scratchRemoved: false });
		expect(f.urls).toHaveLength(0); expect(f.calls).toHaveLength(0);
		expect(JSON.parse(readFileSync(f.output, 'utf8')).result).toBe('failed');
	} finally { f.cleanup(); }
});
