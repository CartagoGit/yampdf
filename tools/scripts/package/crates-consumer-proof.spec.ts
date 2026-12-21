import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertCratesLock, proveCratesConsumer, type CratesConsumerDependencies } from './crates-consumer-proof.service.ts';
import { cratesWorkflowIdentity, parseCratesConsumerArgs } from './crates-consumer-proof.script.ts';

const identity = { version: '0.15.0', commit: 'a'.repeat(40), archiveSha256: 'b'.repeat(64) };
const lock = `[[package]]\nname = "yampdf"\nversion = "${identity.version}"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\nchecksum = "${identity.archiveSha256}"\n`;
const pin = { version: '158.0.8127.107', targets: { 'linux-x64-glibc': { sha256: 'c'.repeat(64), archiveRoot: 'browser', executable: 'chrome' } } };
const image = `sha256:${'d'.repeat(64)}`;
const binary = 'synthetic browser';
const binarySha = createHash('sha256').update(binary).digest('hex');

test('Cargo lock must resolve exactly one version and checksum from the public registry', () => {
	expect(() => assertCratesLock(lock, identity)).not.toThrow();
	for (const value of [lock.replace('registry+https://github.com/rust-lang/crates.io-index', 'git+https://example.com'), lock.replace(identity.archiveSha256, 'f'.repeat(64)), lock.replace(identity.version, '0.0.0'), lock + lock])
		expect(() => assertCratesLock(value, identity)).toThrow('not the exact public crate');
});

function fixture(mode: 'valid' | 'lock' | 'engine' | 'warm-no-output' | 'warm-engine' | 'public-missing' | 'wrong-tag' | 'unclean' = 'valid') {
	const events: { command: string[]; network: boolean }[] = [];
	let scratch = '';
	let time = 0;
	const deps: CratesConsumerDependencies = {
		git: args => args[0] === 'cat-file' ? 'tag\n' : args[0] === 'rev-parse' ? (mode === 'wrong-tag' ? 'bad' : identity.commit) : args[0] === 'show' ? JSON.stringify(pin) : '',
		observe: async () => ({ exists: true, matching: mode !== 'public-missing' }), image: () => image,
		fixture: () => (scratch = mkdtempSync(join(tmpdir(), 'yampdf-crates-proof-test-'))),
		remove: path => { if (mode !== 'unclean') rmSync(path, { recursive: true, force: true }); }, clock: () => ++time,
		toolbox: (path, command, network, options) => {
			expect(options?.image).toBe(image);
			const args = command.slice(4);
			events.push({ command: args, network });
			const consumer = join(path, 'consumer');
			const engine = join(path, 'cache/yampdf/engine', pin.version, 'linux-x64-glibc');
			if (args[0] === 'cargo' && args[1] === 'generate-lockfile') writeFileSync(join(consumer, 'Cargo.lock'), mode === 'lock' ? lock.replace(identity.archiveSha256, 'f'.repeat(64)) : lock);
			if (args[0] === 'cargo' && args[1] === 'run') {
				expect(network).toBe(true);
				mkdirSync(join(engine, 'browser'), { recursive: true });
				writeFileSync(join(engine, 'browser/chrome'), binary);
				writeFileSync(join(engine, 'engine.lock.json'), JSON.stringify({ version: pin.version, sha256: pin.targets['linux-x64-glibc'].sha256, binarySha256: mode === 'engine' ? 'bad' : binarySha }));
				for (const file of ['proof.pdf', 'merged.pdf']) writeFileSync(join(consumer, file), 'cold synthetic pdf');
			}
			if (args.includes('--offline')) {
				expect(network).toBe(false);
				expect(args).toContain('YAMPDF_OFFLINE=1');
				expect(existsSync(join(consumer, 'proof.pdf'))).toBe(false);
				if (mode !== 'warm-no-output') for (const file of ['proof.pdf', 'merged.pdf']) writeFileSync(join(consumer, file), 'warm synthetic pdf');
				if (mode === 'warm-engine') writeFileSync(join(engine, 'browser/chrome'), 'changed browser');
			}
			if (args[0] === 'pdfinfo') return Buffer.from('Pages: 1\nPage size: 419.5 x 595.3 pts (A5)\n');
			if (args[0] === 'pdftotext') return Buffer.from('Public crates.io YamPdf proof');
			if (args[0] === 'qpdf' && args[1] === '--show-npages') return Buffer.from(args[2] === 'merged.pdf' ? '2' : '1');
			return Buffer.alloc(0);
		},
	};
	return { deps, events, scratch: () => scratch, dispose: () => { if (scratch) rmSync(scratch, { recursive: true, force: true }); } };
}

test('shared Cargo measurement admits source, verifies actual outputs and removes its isolated fixture', async () => {
	const { deps, events, scratch, dispose } = fixture();
	try {
		const proof = await proveCratesConsumer(identity, '/fixture', deps);
		expect(proof).toMatchObject({ ...identity, cleanup: true, warmNetwork: 'none', save: true, inspectPages: 1, mergedPages: 2, engineBinarySha256: binarySha });
		expect(events.filter(({ command }) => command.includes('cargo'))).toEqual([
			{ command: ['cargo', 'generate-lockfile'], network: true }, { command: ['cargo', 'run', '--locked'], network: true },
			{ command: ['env', 'YAMPDF_OFFLINE=1', 'cargo', 'run', '--locked', '--offline'], network: false },
		]);
		expect(existsSync(scratch())).toBe(false);
	} finally { dispose(); }
});

for (const mode of ['lock', 'engine', 'warm-no-output', 'warm-engine', 'public-missing', 'wrong-tag', 'unclean'] as const) test(`shared Cargo proof rejects ${mode}`, async () => {
	const { deps, scratch, dispose } = fixture(mode);
	try {
		await expect(proveCratesConsumer(identity, '/fixture', deps)).rejects.toThrow();
		if (mode !== 'unclean') expect(existsSync(scratch())).toBe(false);
	} finally { dispose(); }
});

test('hosted CLI requires explicit live identity and exact canonical workflow, not a local invocation', () => {
	expect(parseCratesConsumerArgs(['--live', '--candidate=/fixture', '--tag=core/v0.15.0', '--promotion=75'])).toEqual({ directory: '/fixture', tag: 'core/v0.15.0', promotion: 75 });
	expect(() => parseCratesConsumerArgs(['--candidate=/fixture', '--tag=core/v0.15.0', '--promotion=75'])).toThrow();
	expect(() => cratesWorkflowIdentity({})).toThrow();
	const env = { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'CartagoGit/yampdf', GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: 'CartagoGit/yampdf/.github/workflows/publish-crates.yml@refs/heads/main', GITHUB_SHA: identity.commit, GITHUB_RUN_ID: '12', GITHUB_RUN_ATTEMPT: '2' };
	expect(cratesWorkflowIdentity(env)).toEqual({ workflowCommit: identity.commit, run: 12, attempt: 2 });
	expect(() => cratesWorkflowIdentity({ ...env, GITHUB_REF: 'refs/heads/develop' })).toThrow();
});
