import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareNpmCandidate } from './prepare-npm-candidate.script.ts';
import { preparePreviewNpmCandidate, stageWorkerEngine } from './prepare-preview-npm-candidate.script.ts';

function withWorkerInputs(run: () => void): void {
	const before = process.env.YAMPDF_RELEASE_WORKER_DIR;
	process.env.YAMPDF_RELEASE_WORKER_DIR = '/synthetic/verified-release-workers';
	try { run(); } finally {
		if (before === undefined) delete process.env.YAMPDF_RELEASE_WORKER_DIR;
		else process.env.YAMPDF_RELEASE_WORKER_DIR = before;
	}
}

test('native activation is verified after ensure and before preparing a TS candidate receipt', () => withWorkerInputs(() => {
	const calls: string[][] = [];
	expect(prepareNpmCandidate((command, args) => { calls.push([command, ...args]); return { status: 0 }; })).toBe(0);
	expect(calls[1]).toEqual(['cargo', 'build', '--locked', '--release', '--manifest-path', 'product/yampdf/core/Cargo.toml', '--bin', 'yampdf-engine']);
	const ensure = calls.findIndex(args => args.join(' ') === 'bun run fetch-engine');
	const verify = calls.findIndex(args => args.join(' ') === 'bun run fetch-engine verify');
	const receipt = calls.findIndex(args => args.includes('--prepare-component=ts'));
	expect(ensure).toBeGreaterThan(-1);
	expect(verify).toBe(ensure + 1);
	expect(receipt).toBe(verify + 1);
}));

test('a rejected native activation stops before candidate packaging and preserves the failure status', () => withWorkerInputs(() => {
	const calls: string[][] = [];
	const result = prepareNpmCandidate((command, args) => {
		calls.push([command, ...args]);
		return { status: args.includes('verify') ? 7 : 0 };
	});
	expect(result).toBe(7);
	expect(calls.some(args => args.includes('--prepare-component=ts'))).toBe(false);
}));

test('missing verified worker inputs start no install, compiler or download command', () => {
	const before = process.env.YAMPDF_RELEASE_WORKER_DIR;
	delete process.env.YAMPDF_RELEASE_WORKER_DIR;
	let calls = 0;
	try {
		expect(() => prepareNpmCandidate(() => { calls++; return { status: 0 }; })).toThrow('verified worker assets');
		expect(calls).toBe(0);
	} finally { if (before !== undefined) process.env.YAMPDF_RELEASE_WORKER_DIR = before; }
});

test('a failed verification process does not become a package receipt', () => withWorkerInputs(() => {
	let packaged = false;
	expect(() => prepareNpmCandidate((_command, args) => {
		if (args.includes('verify')) return { status: null, error: new Error('synthetic process failure') };
		packaged ||= args.includes('--prepare-component=ts');
		return { status: 0 };
	})).toThrow('synthetic process failure');
	expect(packaged).toBe(false);
}));

test('staged exact engine skips Cargo but still verifies Chromium before preparing the receipt', () => withWorkerInputs(() => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-npm-staged-engine-'));
	try {
		const release = join(root, 'core', 'target', 'release');
		const binary = join(release, process.platform === 'win32' ? 'yampdf-engine.exe' : 'yampdf-engine');
		mkdirSync(release, { recursive: true });
		mkdirSync(join(root, 'releases'));
		writeFileSync(join(root, 'releases', 'components.json'), JSON.stringify({ components: {
			core: { path: 'core' }, ts: { path: 'ts' }, python: { path: 'python' }, php: { path: 'php' },
		} }));
		const contents = 'synthetic exact build output';
		const digest = createHash('sha256').update(contents).digest('hex');
		const calls: string[] = [];
		const execute = (command: string, args: readonly string[]) => {
			calls.push([command, ...args].join(' '));
			return { status: 0 };
		};
		expect(() => preparePreviewNpmCandidate(digest, execute, root)).toThrow('does not match');
		writeFileSync(binary, contents);
		expect(() => preparePreviewNpmCandidate('a'.repeat(64), execute, root)).toThrow('does not match');
		expect(calls).toEqual([]);
		if (process.platform !== 'win32') {
			const aliasTarget = binary + '-real';
			writeFileSync(aliasTarget, contents);
			rmSync(binary);
			symlinkSync(aliasTarget, binary);
			expect(() => preparePreviewNpmCandidate(digest, execute, root)).toThrow('does not match');
			rmSync(binary);
			writeFileSync(binary, contents);
		}
		expect(preparePreviewNpmCandidate(digest, execute, root)).toBe(0);
		expect(calls).toEqual([
			'bun install --frozen-lockfile',
			'bun run fetch-engine',
			'bun run fetch-engine verify',
			'bun tools/scripts/package/registry-candidate.script.ts --prepare-component=ts',
		]);
	} finally {
		rmSync(root, { force: true, recursive: true });
	}
}));


test('admits only a regular engine with an exact same-attempt native receipt', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-npm-worker-engine-'));
	try {
		const artifact = join(root, 'artifact');
		mkdirSync(artifact);
		mkdirSync(join(root, 'releases'));
		writeFileSync(join(root, 'releases', 'components.json'), JSON.stringify({ components: {
			core: { path: 'core' }, ts: { path: 'ts' }, python: { path: 'python' }, php: { path: 'php' },
		} }));
		const artifactBinary = join(artifact, 'yampdf-engine');
		const receiptPath = join(artifact, 'receipt.json');
		const contents = 'synthetic native engine manager';
		const digest = createHash('sha256').update(contents).digest('hex');
		const identity = { commit: 'a'.repeat(40), projectTag: 'v0.60.0', tsTag: 'ts/v0.18.6', promotion: '23', run: '52400000001', attempt: '2' };
		const receipt = { schemaVersion: 1, ...identity, target: 'linux-x64-glibc', sha256: digest };
		writeFileSync(artifactBinary, contents);
		for (const override of [
			{ run: '52400000000' }, { attempt: '1' }, { commit: 'b'.repeat(40) }, { promotion: '22' },
			{ projectTag: 'v0.59.0' }, { tsTag: 'ts/v0.18.5' }, { target: undefined }, { target: 'linux-x64-musl' },
		]) {
			writeFileSync(receiptPath, JSON.stringify({ ...receipt, ...override }));
			expect(() => stageWorkerEngine(artifact, identity, root)).toThrow('does not match the exact release and run attempt');
		}
		writeFileSync(receiptPath, JSON.stringify({ ...receipt, sha256: 'b'.repeat(64) }));
		expect(() => stageWorkerEngine(artifact, identity, root)).toThrow('digest does not match');
		writeFileSync(receiptPath, JSON.stringify(receipt));
		if (process.platform !== 'win32') {
			rmSync(artifactBinary);
			writeFileSync(artifactBinary + '-real', contents);
			symlinkSync(artifactBinary + '-real', artifactBinary);
			expect(() => stageWorkerEngine(artifact, identity, root)).toThrow('digest does not match');
			rmSync(artifactBinary);
			writeFileSync(artifactBinary, contents);
		}
		expect(stageWorkerEngine(artifact, identity, root)).toBe(digest);
		const staged = join(root, 'core', 'target', 'release', process.platform === 'win32' ? 'yampdf-engine.exe' : 'yampdf-engine');
		expect(readFileSync(staged, 'utf8')).toBe(contents);
		expect(() => stageWorkerEngine(artifact, identity, root)).toThrow('EEXIST');
	} finally {
		rmSync(root, { force: true, recursive: true });
	}
});
