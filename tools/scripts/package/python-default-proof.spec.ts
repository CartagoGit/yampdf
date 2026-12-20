import { afterEach, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ROOT } from '../release/engine/git.helper.ts';
import { runPythonDefaultProof } from './python-default-proof.script.ts';
import { proveInstalledPython, pythonProducerInputsSha256, type AdmittedPythonCandidate, type PythonProofDependencies } from './python-consumer-proof.service.ts';
import { validatePythonConsumerReceipt, type PythonConsumerExpectation } from './public-consumer-receipt.service.ts';

const sha = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
const owned: string[] = [];
afterEach(() => { for (const path of owned.splice(0)) rmSync(path, { recursive: true, force: true }); });
function fixture(options: { mismatch?: string; cleanupFailure?: boolean } = {}) {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-python-proof-')); owned.push(root);
	const directory = join(root, 'archives'); mkdirSync(directory);
	const scratch = join(root, 'scratch');
	const archives = ['yampdf-0.99.0-py3-none-any.whl', 'yampdf-0.99.0.tar.gz'].map(file => {
		const data = Buffer.from(`synthetic archive ${file}`); writeFileSync(join(directory, file), data);
		return { file, bytes: data.length, sha256: sha(data) };
	});
	const workerBytes = Buffer.from('synthetic official worker');
	const engineBytes = Buffer.from('synthetic official engine');
	const worker = JSON.parse(readFileSync(join(ROOT, 'product/yampdf/bindings/php/src/worker-assets.json'), 'utf8'));
	Object.assign(worker, { releaseTag: 'v0.99.0', revision: 'a'.repeat(40) });
	const asset = worker.assets.find((asset: { target: string }) => asset.target === 'linux-x64-glibc');
	Object.assign(asset, { bytes: workerBytes.length, sha256: sha(workerBytes) });
	const manifestBytes = Buffer.from(JSON.stringify(worker));
	const enginePin = { version: '158.0.0.1', targets: { 'linux-x64-glibc': { sha256: 'b'.repeat(64), archiveRoot: 'browser', executable: 'chrome' } } };
	const candidate: AdmittedPythonCandidate = { directory, version: '0.99.0', commit: 'a'.repeat(40), tag: 'python/v0.99.0',
		promotion: 1, certifiedCandidate: 'c'.repeat(40), archives, receiptSha256: 'd'.repeat(64), manifestBytes, worker, enginePin };
	const calls: { command: string[]; network: boolean }[] = [];
	const put = (path: string, value: string | Buffer | object) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, typeof value === 'string' || value instanceof Buffer ? value : JSON.stringify(value)); };
	const deps: PythonProofDependencies = {
		plan: async () => { throw new Error('proof executor must not bypass admission'); }, git: () => { throw new Error('unexpected Git'); },
		readManifest: async () => manifestBytes,
		async read(url, request) {
			expect(request.credentials).toBe('omit'); expect(new Headers(request.headers).has('authorization')).toBe(false);
			if (url.includes('/json')) return Response.json({ info: { name: 'yampdf', version: candidate.version }, urls: archives.map((archive, index) => ({
				filename: archive.file, size: archive.bytes, digests: { sha256: archive.sha256 }, yanked: false,
				packagetype: index === 0 ? 'bdist_wheel' : 'sdist', url: `https://files.pythonhosted.org/packages/aa/bb/${archive.file}`,
			})) });
			const archive = archives.find(archive => url.endsWith('/' + archive.file))!;
			return new Response(readFileSync(join(directory, archive.file)));
		},
		fixture: () => { mkdirSync(scratch); return scratch; },
		remove: path => { if (!options.cleanupFailure) rmSync(path, { recursive: true, force: true }); },
		toolbox(path, command, network) {
			calls.push({ command, network }); expect(path).toBe(scratch);
			if (command.includes('--report')) {
				put(join(path, 'consumer/install-report.json'), { install: [{ metadata: { name: 'yampdf', version: candidate.version },
					download_info: { url: `https://files.pythonhosted.org/packages/aa/bb/${archives[0]!.file}`, archive_info: { hashes: { sha256: options.mismatch === 'pip' ? 'f'.repeat(64) : archives[0]!.sha256 } } } }] });
			}
			if (command.includes('-c')) {
				put(join(path, 'consumer/venv/site-packages/yampdf/worker-assets.json'), manifestBytes);
				return Buffer.from(JSON.stringify({ version: candidate.version, module: '/proof/consumer/venv/site-packages/yampdf/__init__.py', runtime: '3.11.2' }));
			}
			if (command.includes('consumer.py')) {
				const mode = command.at(-2)!;
				put(join(path, 'consumer', mode + '.pdf'), '%PDF-synthetic oracle fixture');
				put(join(path, 'consumer', mode + '-merged.pdf'), '%PDF-synthetic merged fixture');
				put(join(path, 'home/.cache/yampdf/workers', worker.releaseTag, asset.sha256, asset.filename), workerBytes);
				const engine = join(path, 'runtime-cache/yampdf/engine', enginePin.version, 'linux-x64-glibc');
				put(join(engine, 'browser/chrome'), engineBytes);
				put(join(engine, 'engine.lock.json'), { version: enginePin.version, sha256: enginePin.targets['linux-x64-glibc'].sha256,
					binarySha256: options.mismatch === 'engine' ? 'f'.repeat(64) : sha(engineBytes) });
				return Buffer.from(JSON.stringify({ milliseconds: 1, version: { bindingVersion: candidate.version, coreVersion: worker.coreVersion },
					noWorkerProcessRemained: options.mismatch !== 'process' }));
			}
			if (command[0] === 'pdfinfo') return Buffer.from('Pages: 1\nPage size: 419.53 x 595.28 pts (A5)\n');
			if (command[0] === 'pdftotext') return Buffer.from(`YamPdf ${calls.some(call => call.command.includes('--report')) ? 'public' : 'candidate'} python installed default render`);
			if (command.includes('--show-npages')) return Buffer.from('2\n');
			return Buffer.from('');
		},
	};
	const expectation = (origin: 'candidate' | 'public'): PythonConsumerExpectation => ({ kind: 'python', origin, version: candidate.version,
		commit: candidate.commit, archives, worker, engine: { version: enginePin.version, archiveSha256: enginePin.targets['linux-x64-glibc'].sha256 },
		producerInputsSha256: pythonProducerInputsSha256(), workerManifestSha256: sha(manifestBytes), receiptSha256: candidate.receiptSha256 });
	return { root, directory, candidate, deps, scratch, calls, expectation };
}

test('candidate and public executors emit distinct validated evidence with real-path cleanup and disconnected warm command', async () => {
	for (const origin of ['candidate', 'public'] as const) {
		const item = fixture();
		const proof = await proveInstalledPython(origin, item.candidate, item.root, item.deps);
		expect(proof.result).toBe('passed');
		expect(validatePythonConsumerReceipt(proof, item.expectation(origin)).protocol).toBe(`python-${origin}-installed-default-render-v1`);
		expect(() => validatePythonConsumerReceipt(proof, item.expectation(origin === 'public' ? 'candidate' : 'public'))).toThrow();
		expect(item.calls.find(call => call.command.includes('warm'))?.network).toBe(false);
		expect(item.calls.find(call => call.command.includes('cold'))?.network).toBe(true);
		expect(existsSync(item.scratch)).toBe(false);
		if (origin === 'public') expect(item.calls.some(call => call.command.includes('https://pypi.org/simple') && call.command.includes('--require-hashes'))).toBe(true);
	}
});
test('actual install source, engine, process and cleanup failures are never successful receipts', async () => {
	for (const mismatch of ['pip', 'engine', 'process', 'cleanup']) {
		const item = fixture({ mismatch, cleanupFailure: mismatch === 'cleanup' });
		const proof = await proveInstalledPython('public', item.candidate, item.root, item.deps);
		expect(proof.result).toBe('failed');
		expect(() => validatePythonConsumerReceipt(proof, item.expectation('public'))).toThrow();
		if (mismatch !== 'cleanup') expect(existsSync(item.scratch)).toBe(false);
	}
});
test('CLI help/default plan is inert and invalid opt-in cannot call candidate admission', async () => {
	const item = fixture();
	const output = join(item.root, '.cache/yampdf/checkpoints/proof.json'); mkdirSync(dirname(output), { recursive: true });
	expect(await runPythonDefaultProof(['--help'], item.root, item.deps)).toHaveProperty('help');
	expect(await runPythonDefaultProof(['--candidate=' + item.directory, '--tag=python/v0.99.0', '--promotion=1', '--output=' + output], item.root, item.deps)).toHaveProperty('mode', 'read-only-plan');
	await expect(runPythonDefaultProof(['--candidate=' + item.directory, '--tag=python/v0.99.0', '--promotion=0', '--output=' + output, '--live'], item.root, item.deps)).rejects.toThrow();
	expect(item.calls).toHaveLength(0); expect(existsSync(output)).toBe(false);
});
