import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { expect, test } from 'bun:test';
import { openRepositoryFixture } from '../../../cache/repository-cache.service.ts';
import { git, ROOT } from '../git.helper.ts';
import { alphaDistributionBlockers, assertLifecyclePublicDistributionAt, projectAlphaDistributionEvidence, releaseLifecycleStage, type AlphaDistributionEvidence } from '../alpha-distribution-gate.service.ts';
import { planPublicDistribution } from '../../../package/public-distribution-matrix.script.ts';

const digest = 'a'.repeat(64);
const commit = 'b'.repeat(40);
const laneIds = ['ts', 'php', 'python', 'core', 'go', 'dotnet', 'java', 'ruby', 'c', 'cpp'];
const docs = Object.fromEntries(laneIds.map(id => [id, digest]));
const plan = {
	schemaVersion: 1,
	kind: 'public-distribution-plan',
	release: { tag: 'v0.46.0', commit, version: '0.46.0', abiVersion: 0 },
	ledgerCommit: commit,
	complete: false,
	pendingBootstrap: [],
	lanes: laneIds.map(id => ({
		id,
		version: '0.3.0',
		componentTag: `${id}/v0.3.0`,
		componentCommit: commit,
		registry: id === 'c' || id === 'cpp' ? 'native-archive' : id,
		packageName: id,
		registryUrl: 'https://example.test/registry',
		installation: null,
		recordedReceiptSha256: id === 'c' || id === 'cpp' ? null : digest,
		availability: id === 'c' || id === 'cpp' ? 'pending-native-distribution' : 'verified-publication',
		consumerCertification: 'pending',
	} as const)),
} as const;

const evidence: AlphaDistributionEvidence = {
	schemaVersion: 1,
	releaseTag: plan.release.tag,
	releaseCommit: commit,
	matrixSha256: digest,
	lanes: plan.lanes.map(lane => ({
		...lane,
		recordedReceiptSha256: digest,
		publicConsumerProofSha256: digest,
		registryDocumentationProofSha256: digest,
		sourceDocumentationSha256: digest,
	})),
};

test('accepts a reviewed exact receipt across the complete public distribution and documentation matrix', () => {
	expect(alphaDistributionBlockers(plan, docs, evidence)).toEqual([]);
});

test('numeric releases use the exact tagged lifecycle policy and old tags retain the version fallback', () => {
	const fixture = openRepositoryFixture(ROOT);
	const run = (...args: string[]) => git(args, fixture.path).trim();
	try {
		run('init', '-b', 'develop');
		mkdirSync(join(fixture.path, 'releases'), { recursive: true });
		writeFileSync(join(fixture.path, 'releases/policy.json'), JSON.stringify({ versioning: { lifecycleStage: 'pre-alpha' } }));
		run('add', '.');
		run('-c', 'user.name=Lifecycle fixture', '-c', 'user.email=lifecycle@example.test', 'commit', '-m', 'Legacy numeric lifecycle');
		const legacyRevision = run('rev-parse', 'HEAD');
		writeFileSync(join(fixture.path, 'releases/policy.json'), JSON.stringify({ versioning: { lifecycleStage: 'alpha' } }));
		run('add', '.');
		run('-c', 'user.name=Lifecycle fixture', '-c', 'user.email=lifecycle@example.test', 'commit', '-m', 'Numeric alpha lifecycle');
		const alphaRevision = run('rev-parse', 'HEAD');
		const numeric = { ...plan, release: { tag: 'v0.60.0', commit: alphaRevision, version: '0.60.0', abiVersion: 0 } };
		const exactEvidence = { ...evidence, releaseTag: numeric.release.tag, releaseCommit: alphaRevision };
		expect(releaseLifecycleStage(legacyRevision, '0.59.0', fixture.path)).toBe('pre-alpha');
		expect(releaseLifecycleStage(alphaRevision, '0.60.0', fixture.path)).toBe('alpha');
		expect(alphaDistributionBlockers(numeric, docs, exactEvidence, fixture.path)).toEqual([]);
		expect(alphaDistributionBlockers(numeric, docs, { ...exactEvidence, releaseTag: 'v0.59.0' }, fixture.path)).toEqual([
			'Missing verified distribution evidence for the exact alpha release',
		]);
	} finally { fixture.dispose(); }
});

test('requires the committed native publication digest when both lanes have exact receipts', () => {
	const recorded = {
		...plan,
		lanes: plan.lanes.map(lane => lane.registry === 'native-archive'
			? { ...lane, availability: 'verified-publication' as const, recordedReceiptSha256: digest }
			: lane),
	};
	const substituted = {
		...evidence,
		lanes: evidence.lanes.map(lane => lane.registry === 'native-archive'
			? { ...lane, recordedReceiptSha256: 'c'.repeat(64) }
			: lane),
	};
	expect(alphaDistributionBlockers(recorded, docs, evidence)).toEqual([]);
	expect(alphaDistributionBlockers(recorded, docs, substituted)).toEqual([
		'Missing exact ordinary public consumer evidence for c',
		'Missing exact ordinary public consumer evidence for cpp',
	]);
	expect(() => projectAlphaDistributionEvidence(recorded, {
		...consumerRun,
		lanes: consumerRun.lanes.map(lane => lane.registry === 'native-archive'
			? { ...lane, recordedReceiptSha256: 'c'.repeat(64) }
			: lane),
	}, docs, documentation)).toThrow('Missing exact ordinary public consumer evidence for c');
});

test('requires shared evidence for C and C++ discovered before the receipt is recorded', () => {
	const split = {
		...evidence,
		lanes: evidence.lanes.map(lane => lane.id === 'cpp' ? { ...lane, recordedReceiptSha256: 'c'.repeat(64) } : lane),
	};
	expect(alphaDistributionBlockers(plan, docs, split)).toEqual(['C and C++ must share the same native publication evidence']);
});

test('rejects missing Ruby registration, unpublished Java, and missing first consumer proof', () => {
	const missing = {
		...plan,
		lanes: plan.lanes.filter(lane => lane.id !== 'ruby').map(lane =>
			lane.id === 'java' ? { ...lane, availability: 'pending-publication' as const } : lane),
	};
	const resultingEvidence = { ...evidence, lanes: evidence.lanes.filter(lane => lane.id !== 'java' && lane.id !== 'ruby') };
	expect(alphaDistributionBlockers(missing, docs, resultingEvidence)).toEqual([
		'Missing public distribution lane for ruby',
		'No verified publication for java 0.3.0',
		'Missing exact ordinary public consumer evidence for java',
		'Missing current public documentation evidence for java',
	]);
});

test('rejects stale exact source, missing installation evidence, and stale candidate documentation', () => {
	const changed = evidence.lanes.map(lane => {
		if (lane.id === 'python') return { ...lane, componentCommit: 'c'.repeat(40) };
		if (lane.id === 'core') return { ...lane, publicConsumerProofSha256: '' };
		if (lane.id === 'go') return { ...lane, recordedReceiptSha256: 'c'.repeat(64) };
		if (lane.id === 'cpp') return { ...lane, recordedReceiptSha256: null };
		return lane;
	});
	expect(alphaDistributionBlockers(plan, { ...docs, ts: 'd'.repeat(64) }, { ...evidence, lanes: changed })).toEqual([
		'Missing current public documentation evidence for ts',
		'Missing exact ordinary public consumer evidence for python',
		'Missing exact ordinary public consumer evidence for core',
		'Missing exact ordinary public consumer evidence for go',
		'Missing exact ordinary public consumer evidence for cpp',
	]);
});

test('fails closed for the wrong release and duplicated or extra proof lanes', () => {
	expect(alphaDistributionBlockers(plan, docs, { ...evidence, releaseTag: 'v0.45.0' })).toEqual([
		'Missing verified distribution evidence for the exact pre-alpha release',
	]);
	expect(alphaDistributionBlockers(plan, docs, {
		...evidence,
		lanes: [...evidence.lanes, evidence.lanes[0]!, { ...evidence.lanes[0]!, id: 'foreign' }],
	})).toEqual([
		'Unexpected or duplicate public distribution evidence lane',
		'Unexpected or duplicate public distribution evidence lane',
	]);
});

test('production requires evidence for the exact beta, even if alpha evidence is complete', () => {
	const beta = { ...plan, release: { ...plan.release, tag: 'v0.49.0-beta.2', version: '0.49.0-beta.2' } };
	expect(alphaDistributionBlockers(beta, docs, evidence)).toEqual([
		'Missing verified distribution evidence for the exact beta release',
	]);
	expect(alphaDistributionBlockers(beta, docs, { ...evidence, releaseTag: beta.release.tag })).toEqual([]);
});

const documentation = Object.fromEntries(laneIds.map(id => [id, {
	sourceSha256: digest,
	registryProofSha256: digest,
}]));
const consumerRun = {
	...plan,
	kind: 'public-distribution-consumer-run',
	startedAt: '2026-12-27T18:00:00Z',
	finishedAt: '2026-12-27T18:10:00Z',
	complete: true,
	lanes: plan.lanes.map(lane => {
		const proof = { consumer: lane.id, source: commit, result: 'passed' };
		return {
			...lane, recordedReceiptSha256: digest, availability: 'verified-publication' as const,
			consumerCertification: 'passed' as const, proof,
			proofSha256: createHash('sha256').update(JSON.stringify(proof)).digest('hex'),
		};
	}),
};

test('projects exact verified installation and documentation evidence without changing the report', () => {
	const receipt = projectAlphaDistributionEvidence(plan, consumerRun, docs, documentation);
	expect(receipt.matrixSha256).toBe(createHash('sha256').update(JSON.stringify(consumerRun)).digest('hex'));
	expect(receipt.lanes).toHaveLength(laneIds.length);
	expect(alphaDistributionBlockers(plan, docs, receipt)).toEqual([]);
});

test('rejects partial, stale or edited matrix runs and missing public documentation observations', () => {
	expect(() => projectAlphaDistributionEvidence(plan, { ...consumerRun, complete: false }, docs, documentation))
		.toThrow('complete consumer run');
	const editedRun = {
		...consumerRun,
		lanes: consumerRun.lanes.map(lane => lane.id === 'java' ? { ...lane, proof: { ...lane.proof, result: 'failed' } } : lane),
	};
	expect(() => projectAlphaDistributionEvidence(plan, editedRun, docs, documentation))
		.toThrow('mismatched public consumer proof for java');
	expect(() => projectAlphaDistributionEvidence(plan, consumerRun, { ...docs, ruby: 'd'.repeat(64) }, documentation))
		.toThrow('Missing current public documentation evidence for ruby');
	const { java: _omitted, ...incompleteDocumentation } = documentation;
	expect(() => projectAlphaDistributionEvidence(plan, consumerRun, docs, incompleteDocumentation))
		.toThrow('Missing public documentation observation for java');
});

test.each([
	['0.49.0', 'beta', null, 'beta admission requires a recorded alpha release', null],
	['0.49.0-alpha.2', 'beta', null, 'Missing verified distribution evidence for the exact alpha release', null],
	['0.49.0-alpha.2', 'beta', 'c', 'No public consumer evidence for new distribution lane c', null],
	['0.49.0-beta.2', 'beta', null, null, null],
	['0.49.0', 'production', null, 'production admission requires a recorded beta release', null],
	['0.49.0-beta.2', 'production', null, 'Missing verified distribution evidence for the exact beta release', null],
	['0.49.0-beta.2', 'production', 'c', 'No public consumer evidence for new distribution lane c', null],
	['0.49.0', 'alpha', 'cpp', 'No public consumer evidence for new distribution lane cpp', null],
	['1.0.0', 'production', null, null, null],
	['0.49.0', 'beta', null, 'Missing verified distribution evidence for the exact alpha release', 'alpha'],
] as const)('checks the recorded predecessor v%s before %s with new native lane %s', (version, stage, native, failure, taggedStage) => {
	const fixture = openRepositoryFixture(ROOT);
	const run = (...args: string[]) => git(args, fixture.path).trim();
	const put = (path: string, value: object) => {
		const target = join(fixture.path, path);
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, JSON.stringify(value));
	};
	const save = (subject: string) => {
		run('add', '.');
		run('-c', 'user.name=Admission fixture', '-c', 'user.email=admission@example.test', 'commit', '-m', subject);
		return run('rev-parse', 'HEAD');
	};
	try {
		run('init', '-b', 'develop');
		put('package.json', { version });
		put('sdk/package.json', { name: 'yampdf', repository: 'https://github.com/CartagoGit/yampdf.git' });
		put('releases/components.json', { components: { ts: {
			title: 'JS', path: 'sdk', kind: 'typescript', manifest: 'sdk/package.json', registry: 'npm',
			tagPrefix: 'ts/v', publishable: true, dependsOn: [], publicApi: [], validations: [],
		} } });
		put('releases/compatibility.json', { abiVersion: 0, components: { ts: { version: '0.7.0' } } });
		put('releases/distribution.json', { publishers: {}, candidateFormats: { ts: { format: 'npm-tarball' } } });
		put('docs/planning/support-matrix.json', { bindings: [] });
		if (taggedStage) put('releases/policy.json', { versioning: { lifecycleStage: taggedStage } });
		const previous = save('Certified preceding release');
		const tag = `v${version}`;
		for (const name of [tag, 'ts/v0.7.0']) {
			run('-c', 'user.name=Admission fixture', '-c', 'user.email=admission@example.test', 'tag', '-a', name, '-m', name);
		}
		run('update-ref', 'refs/remotes/origin/main', previous);
		put('releases/state.json', {
			lastRelease: { tag, revision: previous }, versions: { ts: '0.7.0' }, published: {},
			components: { ts: { releasedVersion: '0.7.0', releasedCommit: previous } },
			alphaDistributionEvidence: evidence,
		});
		if (native) put('docs/planning/support-matrix.json', { bindings: [{ id: native, registry: 'native-archive' }] });
		const candidate = save('Prepare lifecycle candidate');
		if (taggedStage) {
			const sourcePlan = planPublicDistribution(tag, fixture.path, candidate);
			expect(sourcePlan.release.commit).toBe(previous);
			expect(releaseLifecycleStage(sourcePlan.release.commit, version, fixture.path)).toBe(taggedStage);
		}
		const check = () => assertLifecyclePublicDistributionAt(candidate, stage, fixture.path);
		if (failure === null) expect(check).not.toThrow();
		else expect(check).toThrow(failure);
	} finally { fixture.dispose(); }
});
