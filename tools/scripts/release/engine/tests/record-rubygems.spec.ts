import { expect, test } from 'bun:test';
import {
	buildRubyPublicationReceipt, updateRubyLedger, validateRubyAttestationOutput,
	validateRubyPrivatePublicMatch, validateRubyPublicationRun, validateRubyPublishJobs, parseRubyRecorderArgs,
	validateRubyGemsRegistryBundles,
} from '../record-rubygems.script.ts';

import { readRubyPublicationScope } from '../../../package/ruby-publication-scope.service.ts';

const commit = 'a'.repeat(40);
const sha = (letter: string) => letter.repeat(64);
const run = 501;
const attempt = 2;
const invocation = `https://github.com/CartagoGit/yampdf/actions/runs/${run}/attempts/${attempt}`;
const archive = { name: 'yampdf-0.1.3.gem', bytes: 13_824, sha256: sha('b') };
const privateConsumer = {
	schemaVersion: 1,
	kind: 'ruby-private-managed-consumer',
	version: '0.1.3',
	commit,
	origin: 'private-qualified-gem',
	packageSha256: archive.sha256,
	manifestSha256: sha('c'),
	worker: { sha256: sha('d'), releaseTag: 'v0.45.0', revision: 'e'.repeat(40) },
	browser: { version: '158.0.8127.107', archiveSha256: sha('f'), binarySha256: sha('1') },
};
const publicArchive = { ...archive, url: 'https://rubygems.org/gems/yampdf-0.1.3.gem' };
const publicConsumer = {
	schemaVersion: 1,
	kind: 'ruby-public-managed-consumer',
	version: '0.1.3',
	commit,
	origin: 'https://rubygems.org',
	packageSha256: archive.sha256,
	scratchRemoved: true,
	manifestSha256: privateConsumer.manifestSha256,
	worker: privateConsumer.worker,
	browser: privateConsumer.browser,
	publicMetadata: {
		sha256: archive.sha256,
		url: 'https://rubygems.org/api/v2/rubygems/yampdf/versions/0.1.3.json?platform=ruby',
		source: `https://github.com/CartagoGit/yampdf/tree/${commit}/product/yampdf/bindings/ruby`,
		metadataSha256: sha('2'),
	},
	acquisition: { network: 'bridge' },
	install: { network: 'none' },
	importProof: { network: 'none', stdout: 'Import did not provision assets' },
	phases: ['cold', 'warm'].map((phase, index) => ({
		phase, network: index === 0 ? 'bridge' : 'none', runtime: index === 0 ? '4.1.0' : '3.1.2',
		stdout: 'Installed YamPdf 0.1.3 passed render, repeat, renderBatch, merge, inspect',
		documents: [
			{ file: 'render.pdf', pages: 1, sha256: sha('3') },
			{ file: 'repeat.pdf', pages: 3, sha256: sha('4') },
			{ file: 'batch.pdf', pages: 2, sha256: sha('5') },
			{ file: 'merge.pdf', pages: 4, sha256: sha('6') },
		],
	})),
};
const receiptInput = () => ({
	componentCommit: commit,
	projectTag: 'v0.52.0',
	promotion: 97,
	workflowCommit: '7'.repeat(40),
	run,
	attempt,
	candidateArtifact: { run, attempt, id: 700, sha256: sha('7') },
	authorizedScope: { componentTag: 'ruby/v0.1.3', promotion: 97, workerTag: 'v0.45.0', gemSha256: archive.sha256 },
	privateArchive: archive,
	publicArchive,
	privateProofSha256: sha('8'),
	privateConsumer,
	publicConsumer,
	attestationBundleSha256: { gem: sha('9'), sbom: sha('a') },
});
const receipt = () => buildRubyPublicationReceipt(receiptInput());

test('requires an exact tag, promotion, and workflow attempt', () => {
	const base = ['--tag=ruby/v0.1.3', '--promotion=97', '--run=52380485801', '--attempt=1'];
	expect(parseRubyRecorderArgs(base).record).toBe(false);
	expect(parseRubyRecorderArgs([...base, '--record']).record).toBe(true);
	expect(parseRubyRecorderArgs([...base, '--tag=ruby/v0.1.4', '--promotion=102']).tag).toBe('ruby/v0.1.4');
	expect(() => parseRubyRecorderArgs([...base, '--tag=ruby/latest'])).toThrow();
	expect(() => parseRubyRecorderArgs([...base, '--record=true'])).toThrow();
});

function attestation(overrides: {
	certificateInvocation?: string;
	predicateInvocation?: string;
	filename?: string;
	sha256?: string;
} = {}) {
	return [{ verificationResult: {
		signature: { certificate: { runInvocationURI: overrides.certificateInvocation ?? invocation } },
		statement: {
			predicateType: 'https://slsa.dev/provenance/v1',
			subject: [{ name: overrides.filename ?? archive.name, digest: { sha256: overrides.sha256 ?? archive.sha256 } }],
			predicate: { runDetails: { metadata: { invocationId: overrides.predicateInvocation ?? invocation } } },
		},
	} }];
}

test('accepts only the exact successful canonical main RubyGems attempt and publish steps', () => {
	const workflow = {
		id: run, run_attempt: attempt, path: '.github/workflows/publish-rubygems.yml', event: 'workflow_dispatch',
		status: 'completed', conclusion: 'success', head_branch: 'main', head_sha: '7'.repeat(40),
		repository: { full_name: 'CartagoGit/yampdf' }, head_repository: { full_name: 'CartagoGit/yampdf' },
	};
	expect(validateRubyPublicationRun(run, attempt, workflow)).toEqual({ commit: '7'.repeat(40), run, attempt });
	for (const change of [{ head_branch: 'develop' }, { conclusion: 'failure' }, { run_attempt: attempt + 1 },
		{ path: '.github/workflows/other.yml' }, { repository: { full_name: 'other/repository' } }]) {
		expect(() => validateRubyPublicationRun(run, attempt, { ...workflow, ...change })).toThrow();
	}
	const names = [
		'Verify the same-run gem and its publication authority', 'Attest the exact gem for RubyGems',
		'Attest the SBOM and certified source admission', 'Push the already qualified gem',
	];
	const jobs = { total_count: 2, jobs: [
		{ name: 'rehearse', conclusion: 'success', steps: [] },
		{ name: 'publish', conclusion: 'success', steps: names.map(name => ({ name, conclusion: 'success' })) },
	] };
	expect(() => validateRubyPublishJobs(jobs)).not.toThrow();
	expect(() => validateRubyPublishJobs({ ...jobs, jobs: [...jobs.jobs, jobs.jobs[1]] })).toThrow();
	expect(() => validateRubyPublishJobs({ ...jobs, jobs: [jobs.jobs[0], { ...jobs.jobs[1], conclusion: 'failure' }] })).toThrow();
	expect(() => validateRubyPublishJobs({ ...jobs, jobs: [jobs.jobs[0], { ...jobs.jobs[1], steps: [] }] })).toThrow();
});

test('authorizes only the exact bootstrap tag, promotion, worker and gem digest', () => {
	const catalog = { publishers: { ruby: { mode: 'trusted-publisher', registryWriteAuthorized: true,
		workflow: 'publish-rubygems.yml', environment: 'publish-rubygems',
		bootstrap: { componentTag: 'ruby/v0.1.3', promotion: 97, workerTag: 'v0.45.0', gemSha256: archive.sha256 },
	} } };
	const expected = { componentTag: 'ruby/v0.1.3', promotion: 97, workerTag: 'v0.45.0' };
	expect(readRubyPublicationScope(catalog, expected, true).gemSha256).toBe(archive.sha256);
	for (const change of [{ registryWriteAuthorized: false }, { workflow: 'other.yml' },
		{ bootstrap: { ...catalog.publishers.ruby.bootstrap, promotion: 98 } },
		{ bootstrap: { ...catalog.publishers.ruby.bootstrap, gemSha256: 'invalid' } }]) {
		expect(() => readRubyPublicationScope({ publishers: { ruby: { ...catalog.publishers.ruby, ...change } } }, expected, true)).toThrow();
	}
});

test('binds both signed workflow run identities to exact gem and SBOM subjects', () => {
	const expected = { file: archive.name, sha256: archive.sha256, workflowCommit: '7'.repeat(40), run, attempt };
	expect(() => validateRubyAttestationOutput(attestation(), expected)).not.toThrow();
	expect(() => validateRubyAttestationOutput(attestation({ filename: 'yampdf-ruby.cdx.json', sha256: sha('c') }),
		{ ...expected, file: 'yampdf-ruby.cdx.json', sha256: sha('c') })).not.toThrow();
	expect(() => validateRubyAttestationOutput(attestation({ certificateInvocation: `${invocation}/3` }), expected)).toThrow();
	expect(() => validateRubyAttestationOutput(attestation({ predicateInvocation: `${invocation}/3` }), expected)).toThrow();
	expect(() => validateRubyAttestationOutput(attestation({ filename: 'different.gem' }), expected)).toThrow();
	expect(() => validateRubyAttestationOutput(attestation({ sha256: sha('0') }), expected)).toThrow();
});

test('accepts the registry native Sigstore DSSE bundle shape and refuses incomplete bundles', () => {
	const bundle = { mediaType: 'application/vnd.dev.sigstore.bundle.v0.3+json',
		dsseEnvelope: { payloadType: 'application/vnd.in-toto+json', payload: 'eyJzdWJqZWN0IjpbXX0=', signatures: [{ sig: 'AQ==' }] },
		verificationMaterial: { tlogEntries: [{ logIndex: '1' }] } };
	expect(validateRubyGemsRegistryBundles([bundle])).toEqual([bundle]);
	expect(() => validateRubyGemsRegistryBundles([{ ...bundle, dsseEnvelope: undefined }])).toThrow();
	expect(() => validateRubyGemsRegistryBundles([{ ...bundle, mediaType: 'application/json' }])).toThrow();
	expect(() => validateRubyGemsRegistryBundles([])).toThrow();
});

test('matches public Ruby installed proof to the private archive and provenance', () => {
	expect(() => validateRubyPrivatePublicMatch({
		version: '0.1.3', componentCommit: commit, privateArchive: archive, publicArchive, privateConsumer, publicConsumer,
	})).not.toThrow();
	expect(() => validateRubyPrivatePublicMatch({
		version: '0.1.3', componentCommit: commit, privateArchive: archive, publicArchive, privateConsumer,
		publicConsumer: { ...publicConsumer, packageSha256: sha('0') },
	})).toThrow();
	expect(() => validateRubyPrivatePublicMatch({
		version: '0.1.3', componentCommit: commit, privateArchive: archive, publicArchive, privateConsumer,
		publicConsumer: { ...publicConsumer, worker: { ...privateConsumer.worker, sha256: sha('0') } },
	})).toThrow();
	expect(() => buildRubyPublicationReceipt({ ...receiptInput(), publicArchive: { ...publicArchive, sha256: sha('0') } })).toThrow();
});

test('records only the exact current Ruby release and preserves immutable receipts', () => {
	const current = receipt();
	const ledger = {
		components: { ruby: { releasedVersion: '0.1.3', releasedCommit: commit, publishedVersion: null }, ts: { publishedVersion: '0.18.4' } },
		published: { ts: '0.18.4' }, publicationReceipts: { ts: { version: '0.18.4' } },
	};
	const raw = JSON.stringify(ledger);
	const updated = updateRubyLedger(raw, current);
	expect(JSON.parse(updated)).toEqual({
		...ledger,
		components: { ...ledger.components, ruby: { ...ledger.components.ruby, publishedVersion: '0.1.3' } },
		published: { ts: '0.18.4', ruby: '0.1.3' },
		publicationReceipts: { ...ledger.publicationReceipts, ruby: current },
		publicationHistory: { ruby: { '0.1.3': current } },
	});
	expect(updateRubyLedger(updated, current)).toBe(updated);
	expect(() => updateRubyLedger(raw, { ...current, commit: 'f'.repeat(40) })).toThrow('independently released component');
	expect(() => updateRubyLedger(raw, { ...current, publicProofSha256: sha('0') })).toThrow('missing exact public proof');
	expect(() => updateRubyLedger(raw, { ...current, attestationBundleSha256: { ...current.attestationBundleSha256, gem: 'missing' } })).toThrow('missing exact public proof');
	expect(() => updateRubyLedger(updated, { ...current, attestationBundleSha256: { ...current.attestationBundleSha256, gem: sha('0') } }))
		.toThrow('Immutable RubyGems receipt conflict');
	expect(() => updateRubyLedger(JSON.stringify({ ...ledger,
		components: { ...ledger.components, ruby: { ...ledger.components.ruby, publishedVersion: '0.1.3' } },
	}), current)).toThrow('already recorded without its immutable receipt');
});


test('records an exact later gem while retaining the bootstrap receipt', () => {
	const previous = receipt();
	const version = '0.1.4-alpha.1';
	const gemVersion = '0.1.4.alpha.1';
	const componentCommit = 'f'.repeat(40);
	const digest = sha('5');
	const worker = { ...privateConsumer.worker, releaseTag: 'v0.53.0' };
	const [newPrivateProof, newPublicProof] = [privateConsumer, publicConsumer].map(proof => ({
		...proof, commit: componentCommit, version: gemVersion, packageSha256: digest, worker,
	}));
	const newInput = {
		...receiptInput(), componentCommit, promotion: 102,
		authorizedScope: { componentTag: `ruby/v${version}`, promotion: 102, workerTag: worker.releaseTag, gemSha256: digest },
		privateArchive: { ...archive, name: `yampdf-${gemVersion}.gem`, sha256: digest },
		publicArchive: { ...publicArchive, name: `yampdf-${gemVersion}.gem`, sha256: digest, url: `https://rubygems.org/gems/yampdf-${gemVersion}.gem` },
		privateConsumer: newPrivateProof!,
		publicConsumer: { ...newPublicProof!,
			publicMetadata: { ...publicConsumer.publicMetadata, sha256: digest,
				url: `https://rubygems.org/api/v2/rubygems/yampdf/versions/${gemVersion}.json?platform=ruby`,
				source: `https://github.com/CartagoGit/yampdf/tree/${componentCommit}/product/yampdf/bindings/ruby`,
			},
			phases: publicConsumer.phases.map(phase => ({ ...phase, stdout: phase.stdout.replace('0.1.3', gemVersion) })),
		},
	};
	const current = buildRubyPublicationReceipt(newInput);
	const ledger = { components: { ruby: { releasedVersion: version, releasedCommit: componentCommit, publishedVersion: '0.1.3' } },
		published: { ruby: '0.1.3' }, publicationReceipts: { ruby: previous }, publicationHistory: { ruby: { '0.1.3': previous } } };
	const updated = updateRubyLedger(JSON.stringify(ledger), current);
	expect(JSON.parse(updated)).toMatchObject({
		components: { ruby: { publishedVersion: version } }, published: { ruby: version },
		publicationReceipts: { ruby: current }, publicationHistory: { ruby: { '0.1.3': previous, [version]: current } },
	});
	expect(updateRubyLedger(updated, current)).toBe(updated);
	expect(() => updateRubyLedger(JSON.stringify({ ...ledger, publicationHistory: {} }), current)).toThrow('publication history');
	expect(() => updateRubyLedger(JSON.stringify({ ...ledger, publicationReceipts: {} }), current)).toThrow('first receipt');
	expect(() => buildRubyPublicationReceipt({ ...newInput, authorizedScope: { ...newInput.authorizedScope, workerTag: 'v0.45.0' } })).toThrow('worker differs');
});
