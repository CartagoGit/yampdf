import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openRepositoryFixture } from '../../../cache/repository-cache.service.ts';
import { ROOT } from '../git.helper.ts';
import { inspectAlphaDocumentation, runAlphaEvidence, updateDistributionEvidenceLedger as recordEvidence } from '../record-alpha-distribution.script.ts';
import type { AlphaDistributionEvidence } from '../alpha-distribution-gate.service.ts';

const publicReceipt = { version: '0.18.2', integrity: 'test-integrity' };
const release = { tag: 'v0.48.0', commit: 'a'.repeat(40), version: '0.48.0', abiVersion: 0 };
const evidence: AlphaDistributionEvidence = {
	schemaVersion: 1, releaseTag: release.tag, releaseCommit: release.commit, matrixSha256: 'b'.repeat(64), lanes: [],
};

function fixture(projectRelease = release) {
	const owned = openRepositoryFixture(ROOT);
	const directory = join(owned.path, 'releases');
	mkdirSync(directory);
	const ledger = join(directory, 'state.json');
	const initial = { lastRelease: { tag: projectRelease.tag, revision: projectRelease.commit },
		versions: { ts: '0.18.2' }, publicationReceipts: { ts: publicReceipt } };
	writeFileSync(ledger, `${JSON.stringify(initial, null, 2)}\n`);
	const git = (...args: string[]) => execFileSync('git', args, { cwd: owned.path, encoding: 'utf8' }).trim();
	git('init', '--quiet');
	git('add', 'releases/state.json');
	git('-c', 'user.name=Evidence fixture', '-c', 'user.email=evidence@example.test', 'commit', '--quiet', '-m', 'Initial ledger');
	const plan = { schemaVersion: 1 as const, kind: 'public-distribution-plan' as const, release: projectRelease,
		ledgerCommit: git('rev-parse', 'HEAD'), complete: false as const, pendingBootstrap: [], lanes: [] };
	return { ...owned, plan, ledger, initial };
}

test('recording adds only the verified alpha evidence and is byte-idempotent on retry', () => {
	const f = fixture();
	try {
		expect(recordEvidence(f.plan, evidence, f.path)).toBe(true);
		const after = readFileSync(f.ledger, 'utf8');
		expect(JSON.parse(after)).toEqual({ ...f.initial, alphaDistributionEvidence: evidence });
		expect(recordEvidence(f.plan, evidence, f.path)).toBe(false);
		expect(readFileSync(f.ledger, 'utf8')).toBe(after);
	} finally { f.dispose(); }
});

test('recording a numeric alpha release writes the beta admission evidence key from its tagged policy', () => {
	const f = fixture();
	try {
		writeFileSync(join(f.path, 'releases/policy.json'), JSON.stringify({ versioning: { lifecycleStage: 'alpha' } }));
		const git = (...args: string[]) => execFileSync('git', args, { cwd: f.path, encoding: 'utf8' }).trim();
		git('add', 'releases/policy.json');
		git('-c', 'user.name=Evidence fixture', '-c', 'user.email=evidence@example.test', 'commit', '-qm', 'Numeric alpha release policy');
		const revision = git('rev-parse', 'HEAD');
		const plan = { ...f.plan, ledgerCommit: revision,
			release: { ...f.plan.release, tag: 'v0.60.0', version: '0.60.0', commit: revision } };
		const nextEvidence = { ...evidence, releaseTag: plan.release.tag, releaseCommit: revision };
		expect(recordEvidence(plan, nextEvidence, f.path)).toBe(true);
		expect(JSON.parse(readFileSync(f.ledger, 'utf8'))).toEqual({ ...f.initial, betaDistributionEvidence: nextEvidence });
	} finally { f.dispose(); }
});

test.each([
	['alpha', 'betaDistributionEvidence'],
	['beta', 'productionDistributionEvidence'],
] as const)('recording exact %s evidence preserves the previous alpha admission evidence', (stage, evidenceKey) => {
	const predecessor = { ...release, tag: `v0.49.0-${stage}.2`, version: `0.49.0-${stage}.2`, commit: 'c'.repeat(40) };
	const f = fixture(predecessor);
	try {
		const alphaLedger = { ...f.initial, alphaDistributionEvidence: evidence };
		writeFileSync(f.ledger, `${JSON.stringify(alphaLedger, null, 2)}\n`);
		const git = (...args: string[]) => execFileSync('git', args, { cwd: f.path, encoding: 'utf8' }).trim();
		git('-c', 'user.name=Evidence fixture', '-c', 'user.email=evidence@example.test', 'commit', '-qam', 'Prior admission');
		const plan = { ...f.plan, ledgerCommit: git('rev-parse', 'HEAD') };
		const nextEvidence = { ...evidence, releaseTag: predecessor.tag, releaseCommit: predecessor.commit };
		expect(recordEvidence(plan, nextEvidence, f.path)).toBe(true);
		expect(JSON.parse(readFileSync(f.ledger, 'utf8'))).toEqual({ ...alphaLedger, [evidenceKey]: nextEvidence });
		expect(recordEvidence(plan, nextEvidence, f.path)).toBe(false);
	} finally { f.dispose(); }
});

test('a different release, commit, concurrent lock or edited ledger blocks recording', () => {
	const f = fixture();
	const root = f.path;
	try {
		expect(() => recordEvidence(f.plan, { ...evidence, releaseTag: 'v0.47.0' }, root)).toThrow('different release');
		expect(() => recordEvidence({ ...f.plan, ledgerCommit: 'c'.repeat(40) }, evidence, root)).toThrow('commit changed');
		mkdirSync(join(root, '.cache/yampdf/locks'), { recursive: true });
		writeFileSync(join(root, '.cache/yampdf/locks/record-alpha-distribution.lock'), 'held');
		expect(() => recordEvidence(f.plan, evidence, root)).toThrow();
		expect(readFileSync(join(root, '.cache/yampdf/locks/record-alpha-distribution.lock'), 'utf8')).toBe('held');
	} finally { f.dispose(); }

	const edited = fixture();
	try {
		writeFileSync(edited.ledger, '{}\n');
		expect(() => recordEvidence(edited.plan, evidence, edited.path)).toThrow('Working release ledger differs');
		expect(readFileSync(edited.ledger, 'utf8')).toBe('{}\n');
	} finally { edited.dispose(); }
});

test('an untrusted report cannot be submitted as a ledger recording and --record requires a live run', async () => {
	await expect(runAlphaEvidence(['--tag=v0.48.0', '--matrix=claimed-report.json', '--record'])).rejects.toThrow();
	await expect(runAlphaEvidence(['--tag=v0.48.0', '--record'])).rejects.toThrow('Usage:');
});

function documentationFixture() {
	const f = fixture();
	const sources = { python: 'pypi', java: 'maven-central', ruby: 'rubygems' } as const;
	const definitions = Object.fromEntries(Object.keys(sources).map(id => [id, { kind: id, path: `sdks/${id}`, dependsOn: [] }]));
	writeFileSync(join(f.path, 'releases/components.json'), JSON.stringify({ components: definitions }));
	writeFileSync(join(f.path, 'releases/policy.json'), JSON.stringify({ versioning: { lifecycleStage: 'pre-alpha' } }));
	for (const { path } of Object.values(definitions)) {
		mkdirSync(join(f.path, path), { recursive: true });
		writeFileSync(join(f.path, path, 'README.md'), `Package documentation for ${path}\n`);
	}
	const git = (...args: string[]) => execFileSync('git', args, { cwd: f.path, encoding: 'utf8' }).trim();
	git('add', '.');
	git('-c', 'user.name=Evidence fixture', '-c', 'user.email=evidence@example.test', 'commit', '-qm', 'Tagged package documentation');
	const revision = git('rev-parse', 'HEAD');
	const lanes = Object.entries(sources).map(([id, registry]) => ({
		id, registry, packageName: 'yampdf', registryUrl: null, version: '0.1.0',
		componentTag: `${id}/v0.1.0`, componentCommit: revision, availability: 'verified-publication' as const,
		installation: null, recordedReceiptSha256: null, consumerCertification: 'pending' as const,
	}));
	return { ...f, plan: { ...f.plan, ledgerCommit: revision, lanes } };
}

test('overlaps two public documentation checks and cleans isolated copies even when one fails', async () => {
	const f = documentationFixture();
	const directories: string[] = [];
	let active = 0;
	let maximumActive = 0;
	try {
		const verification = await inspectAlphaDocumentation(f.plan, f.path, undefined, async (input, directory) => {
			directories.push(directory);
			maximumActive = Math.max(maximumActive, ++active);
			try {
				const archive = join(directory, 'documentation.tar');
				writeFileSync(archive, input.id);
				await new Promise<void>(resolve => setTimeout(resolve, input.id === 'python' ? 20 : 5));
				expect(readFileSync(archive, 'utf8')).toBe(input.id);
				if (input.id === 'java') throw new Error('Public metadata is unavailable');
				return {
					sourceSha256: createHash('sha256').update(input.sourceDocumentation).digest('hex'),
					registryProofSha256: 'b'.repeat(64),
					origin: 'https://example.test/registry', pagesUrl: 'https://example.test/docs/',
					sourceUrl: 'https://example.test/source',
				};
			} finally { active--; }
		});
		expect(maximumActive).toBe(2);
		expect(new Set(directories).size).toBe(3);
		expect(directories.every(directory => !existsSync(directory))).toBe(true);
		expect(verification.complete).toBe(false);
		expect(verification.lanes.map(({ id, status }) => [id, status])).toEqual([
			['python', 'verified'], ['java', 'failed'], ['ruby', 'verified'],
		]);
	} finally { f.dispose(); }
});

test('rejects missing mandatory candidate inputs before starting any public consumer', async () => {
	const f = documentationFixture();
	let started = false;
	try {
		await expect(runAlphaEvidence(
			['--tag=v0.48.0', '--live', `--output=${join(f.path, 'matrix.json')}`],
			f.path, () => f.plan, async () => { started = true; throw new Error('Consumer should not start'); },
		)).rejects.toThrow('Provide the exact prepared artifacts with --python-candidate and --java-candidate');
		expect(started).toBe(false);
	} finally { f.dispose(); }
});

test('live admission checks public documentation before it starts a consumer or creates its report', async () => {
	const f = documentationFixture();
	const checkpoint = join(f.path, '.cache/yampdf/checkpoints');
	mkdirSync(checkpoint, { recursive: true });
	const output = join(checkpoint, 'matrix.json');
	try {
		const result = await runAlphaEvidence([
			'--tag=v0.48.0', '--live', `--output=${output}`,
			`--python-candidate=${f.path}`, `--java-candidate=${f.path}`,
		], f.path, () => f.plan, async () => {
			throw new Error('Public consumer started despite failed documentation');
		}, async input => {
			if (input.id === 'java') throw new Error('Public SDK documentation page returned HTTP 404');
			return {
				sourceSha256: createHash('sha256').update(input.sourceDocumentation).digest('hex'),
				registryProofSha256: 'b'.repeat(64), origin: 'https://example.test/registry',
				pagesUrl: 'https://example.test/docs/', sourceUrl: 'https://example.test/source',
			};
		});
		expect(result).toMatchObject({ complete: false, matrix: null, ledgerUpdated: false, lanes: [
			{ id: 'python', status: 'verified' }, { id: 'java', status: 'failed' }, { id: 'ruby', status: 'verified' },
		] });
		expect(existsSync(output)).toBe(false);
		expect(JSON.parse(readFileSync(f.ledger, 'utf8'))).toEqual(f.initial);
	} finally { f.dispose(); }
});

test('native documentation waits for live proof while verified registry observations stay available', async () => {
	const f = documentationFixture();
	const plan = { ...f.plan, lanes: [...f.plan.lanes, { ...f.plan.lanes[0]!, id: 'c', registry: 'native-archive',
		availability: 'pending-native-distribution' as const }] };
	const observed: string[] = [];
	try {
		const observe: NonNullable<Parameters<typeof inspectAlphaDocumentation>[3]> = async input => {
			observed.push(input.id);
			return {
				sourceSha256: createHash('sha256').update(input.sourceDocumentation).digest('hex'),
				registryProofSha256: 'b'.repeat(64), origin: 'https://example.test/registry',
				pagesUrl: 'https://example.test/docs/', sourceUrl: 'https://example.test/source',
			};
		};
		const first = await inspectAlphaDocumentation(plan, f.path, undefined, observe, { deferNative: true });
		expect(first.lanes.at(-1)).toMatchObject({ id: 'c', status: 'pending-native-proof' });
		const alreadyVerified = new Map(first.lanes.flatMap(lane => lane.status === 'verified' ? [[lane.id, lane.observation] as const] : []));
		const next = await inspectAlphaDocumentation(plan, f.path, undefined, observe, { alreadyVerified });
		expect(next.lanes.slice(0, -1)).toEqual(first.lanes.slice(0, -1));
		expect(next.lanes.at(-1)).toMatchObject({ id: 'c', status: 'pending-publication' });
		expect(observed).toEqual(['python', 'java', 'ruby']);
		expect(next.complete).toBe(false);
	} finally { f.dispose(); }
});

test('live admission stops before installs if HEAD changes during documentation preflight', async () => {
	const f = documentationFixture();
	const checkpoint = join(f.path, '.cache/yampdf/checkpoints');
	mkdirSync(checkpoint, { recursive: true });
	const output = join(checkpoint, 'drift.json');
	try {
		await expect(runAlphaEvidence([
			'--tag=v0.48.0', '--live', `--output=${output}`,
			`--python-candidate=${f.path}`, `--java-candidate=${f.path}`,
		], f.path, () => f.plan, async () => {
			throw new Error('Public consumer started despite release ledger drift');
		}, async input => {
			if (input.id === 'java') execFileSync('git', ['-c', 'user.name=Evidence fixture', '-c', 'user.email=evidence@example.test',
				'commit', '--allow-empty', '--quiet', '-m', 'Concurrent change'], { cwd: f.path });
			return {
				sourceSha256: createHash('sha256').update(input.sourceDocumentation).digest('hex'),
				registryProofSha256: 'b'.repeat(64), origin: 'https://example.test/registry',
				pagesUrl: 'https://example.test/docs/', sourceUrl: 'https://example.test/source',
			};
		})).rejects.toThrow('Release ledger commit changed during public documentation preflight');
		expect(existsSync(output)).toBe(false);
	} finally { f.dispose(); }
});
