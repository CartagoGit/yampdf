import { afterEach, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { ROOT } from '../release/engine/git.helper.ts';
import { registryEvidenceSha256 } from '../release/engine/registry-workflow-artifact.service.ts';
import { admitRubyBundle, authorizeRubyPublication } from './ruby-registry-admission.script.ts';
import { rubyCandidateSbom, stagedRubyPublisher } from './ruby-registry-candidate.script.ts';

const directories: string[] = [];
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }); });

function fixture() {
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-ruby-admission-'));
	directories.push(directory);
	const write = (name: string, value: unknown) => writeFileSync(join(directory, name), JSON.stringify(value));
	const version = '0.1.0';
	const commit = 'a'.repeat(40);
	const provenance = { schemaVersion: 1 as const, component: 'ruby', version, commit, tag: `ruby/v${version}`, pullRequest: 90, certifiedCandidate: 'b'.repeat(40) };
	const raw = readFileSync(join(ROOT, 'product/yampdf/bindings/ruby/lib/yampdf/worker-assets.json'), 'utf8');
	const manifest = parseWorkerAssetManifest(JSON.parse(raw));
	const asset = manifest.assets.find(asset => asset.target === 'linux-x64-glibc')!;
	const worker = { ...asset, releaseTag: manifest.releaseTag, revision: manifest.revision };
	const manifestSha256 = registryEvidenceSha256(raw);
	const browserPin = { version: '158.0.8127.107', sha256: 'c'.repeat(64) };
	const binarySha256 = 'd'.repeat(64);
	const gemName = `yampdf-${version}.gem`;
	const gem = Buffer.from('synthetic archive identity');
	const sha256 = registryEvidenceSha256(gem);
	const sbom = JSON.stringify(rubyCandidateSbom(version, sha256, manifest, asset));
	const receipt = { schemaVersion: 1, kind: 'local-ruby-gem-rehearsal', version, commit, publisher: stagedRubyPublisher, offline: true,
		archive: { name: gemName, bytes: gem.length, sha256 },
		sbom: { name: 'yampdf-ruby.cdx.json', bytes: Buffer.byteLength(sbom), sha256: registryEvidenceSha256(sbom) },
		worker: { ...worker, coreVersion: manifest.coreVersion, manifestSha256 }, browser: { ...browserPin, binarySha256 } };
	const documents = [ ['render.pdf', 1], ['repeat.pdf', 3], ['batch.pdf', 2], ['merge.pdf', 4] ]
		.map(([file, pages]) => ({ file, pages, sha256 }));
	const proof = { schemaVersion: 1, kind: 'ruby-private-managed-consumer', origin: 'private-qualified-gem',
		version, commit, packageSha256: sha256, manifestSha256, worker,
		browser: { version: browserPin.version, archiveSha256: browserPin.sha256, binarySha256 },
		scratchRemoved: true, acquisition: null, publicMetadata: null, install: { network: 'none' }, importProof: { network: 'none' },
		phases: [{ phase: 'cold', runtime: '4.1.0', network: 'bridge', milliseconds: 50, documents },
			{ phase: 'warm', runtime: '3.1.2', network: 'none', milliseconds: 20, documents }] };
	write('provenance.json', provenance);
	write('receipt.json', receipt);
	write('managed-consumer.json', proof);
	writeFileSync(join(directory, gemName), gem);
	writeFileSync(join(directory, 'yampdf-ruby.cdx.json'), sbom);
	return { directory, provenance, receipt, proof, write, gemName, verify: () => admitRubyBundle(directory, provenance, raw, browserPin) };
}

test('admits only a private bundle tied to the same exact release, archive, inventory and PDF proof', () => {
	const data = fixture();
	expect(data.verify()).toMatchObject({ kind: 'verified-private-ruby-candidate', archive: data.receipt.archive,
		sbom: data.receipt.sbom, provenance: data.provenance, registryWrites: 0 });
	data.write('provenance.json', { ...data.provenance, pullRequest: 91 });
	expect(data.verify).toThrow('release provenance differs');
});

test('rejects altered gem bytes and inventory even when a receipt is supplied', () => {
	const archive = fixture();
	writeFileSync(join(archive.directory, archive.gemName), 'synthetic archive IDENTiTY');
	expect(archive.verify).toThrow('candidate archive differs');
	const inventory = fixture();
	const forged = '{"forged":true}';
	writeFileSync(join(inventory.directory, 'yampdf-ruby.cdx.json'), forged);
	inventory.write('receipt.json', { ...inventory.receipt, sbom: { ...inventory.receipt.sbom, bytes: forged.length, sha256: registryEvidenceSha256(forged) } });
	expect(inventory.verify).toThrow('candidate inventory differs');
});

test('rejects proof with the wrong source, a connected warm phase or duplicate PDF observations', () => {
	const data = fixture();
	data.write('managed-consumer.json', { ...data.proof, commit: 'e'.repeat(40) });
	expect(data.verify).toThrow('consumer proof differs');
	const [cold, warm] = data.proof.phases;
	data.write('managed-consumer.json', { ...data.proof, phases: [cold, { ...warm, network: 'bridge' }] });
	expect(data.verify).toThrow('consumer proof differs');
	data.write('managed-consumer.json', { ...data.proof, phases: [cold, { ...warm, documents: [warm!.documents[0], ...warm!.documents.slice(0, 3)] }] });
	expect(data.verify).toThrow('consumer proof differs');
});


test('bundle admission uses the stipulated source descriptor and rejects a writer-enabled substitute', () => {
	const data = fixture();
	data.write('receipt.json', { ...data.receipt, publisher: { ...data.receipt.publisher, registryWriteAuthorized: true } });
	expect(data.verify).toThrow('receipt identity differs');
});

test('publishing scope requires the canonical main workflow and exact certified catalog authorization', () => {
	const commit = 'a'.repeat(40);
	const environment = {
		GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'CartagoGit/yampdf', GITHUB_REF: 'refs/heads/main',
		GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_SHA: commit,
		GITHUB_WORKFLOW_REF: 'CartagoGit/yampdf/.github/workflows/publish-rubygems.yml@refs/heads/main',
		CANDIDATE_TAG: 'ruby/v0.1.3', CANDIDATE_PR: '97', WORKER_TAG: 'v0.45.0', BOOTSTRAP: 'true',
	};
	const gemSha256 = 'c'.repeat(64);
	const read = (revision: string, file: string) => {
		expect([revision, file]).toEqual([commit, 'releases/distribution.json']);
		return JSON.stringify({ publishers: { ruby: {
			mode: 'trusted-publisher', workflow: 'publish-rubygems.yml', environment: 'publish-rubygems', registryWriteAuthorized: true,
			bootstrap: {
			componentTag: 'ruby/v0.1.3', promotion: 97, workerTag: 'v0.45.0', gemSha256,
		} } } });
	};
	const authority = { commit, promotion: 92, certifiedCandidate: 'b'.repeat(40), authorized: false };
	const verify = (...identity: [string, string, string, string]) => {
		expect(identity).toEqual([commit, 'ruby', 'publish-rubygems.yml', 'publish-rubygems']);
		return authority;
	};
	const reject = () => { throw new Error('must reject before inspecting authorization'); };
	expect(() => authorizeRubyPublication({}, reject)).toThrow('canonical main workflow dispatch');
	expect(() => authorizeRubyPublication({ ...environment, GITHUB_REF: 'refs/heads/develop' }, reject))
		.toThrow('canonical main workflow dispatch');
	expect(() => authorizeRubyPublication({ ...environment, GITHUB_EVENT_NAME: 'schedule' }, reject))
		.toThrow('canonical main workflow dispatch');
	expect(() => authorizeRubyPublication({ ...environment, GITHUB_WORKFLOW_REF: 'another-workflow.yml' }, reject))
		.toThrow('canonical main workflow dispatch');
	expect(() => authorizeRubyPublication(environment, verify)).toThrow('lack certified owner authorization');
	authority.authorized = true;
	expect(authorizeRubyPublication(environment, verify, read)).toEqual({ ...authority, gemSha256 });
	for (const mismatch of [{ CANDIDATE_TAG: 'ruby/v0.1.4' }, { CANDIDATE_PR: '98' },
		{ WORKER_TAG: 'v0.52.0' }, { BOOTSTRAP: 'false' }]) {
		expect(() => authorizeRubyPublication({ ...environment, ...mismatch }, verify, read))
			.toThrow('RubyGems publication');
	}
	expect(() => authorizeRubyPublication(environment, verify, () => '{}'))
		.toThrow('differs from the authorized first upload');
});


test('only an exact catalog update can authorize a non-bootstrap RubyGems dispatch', () => {
	const commitment = 'a'.repeat(40);
	const environment = {
		GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'CartagoGit/yampdf', GITHUB_REF: 'refs/heads/main',
		GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_SHA: commitment,
		GITHUB_WORKFLOW_REF: 'CartagoGit/yampdf/.github/workflows/publish-rubygems.yml@refs/heads/main',
		CANDIDATE_TAG: 'ruby/v0.1.4', CANDIDATE_PR: '102', WORKER_TAG: 'v0.53.0', BOOTSTRAP: 'false',
	};
	const authority = { commit: commitment, promotion: 111, certifiedCandidate: 'b'.repeat(40), authorized: true };
	const verify = () => authority;
	const update = { componentTag: 'ruby/v0.1.4', promotion: 102, workerTag: 'v0.53.0', gemSha256: 'd'.repeat(64) };
	const publisher = { mode: 'trusted-publisher', workflow: 'publish-rubygems.yml', environment: 'publish-rubygems', registryWriteAuthorized: true };
	const read = (scope = update) => () => JSON.stringify({ publishers: { ruby: { ...publisher, updates: { [update.componentTag]: scope } } } });
	expect(authorizeRubyPublication(environment, verify, read())).toEqual({ ...authority, gemSha256: update.gemSha256 });
	const automatic = { ...environment, EXPECTED_MAIN: commitment, EXPECTED_COMPONENT: commitment, EXPECTED_GEM_SHA256: update.gemSha256 };
	const exact = () => ({ ...authority, promotion: update.promotion });
	expect(authorizeRubyPublication(automatic, exact, read()).gemSha256).toBe(update.gemSha256);
	expect(() => authorizeRubyPublication(automatic, verify, read())).toThrow('automatic update');
	const later = { ...automatic, EXPECTED_COMPONENT: 'f'.repeat(40) };
	expect(authorizeRubyPublication(later, verify, read()).gemSha256).toBe(update.gemSha256);
	expect(() => authorizeRubyPublication(later, exact, read())).toThrow('automatic update');
	for (const change of [{ EXPECTED_MAIN: '' }, { EXPECTED_GEM_SHA256: '' }, { EXPECTED_COMPONENT: '' },
		{ EXPECTED_MAIN: 'e'.repeat(40) }, { EXPECTED_GEM_SHA256: 'f'.repeat(64) }]) {
		expect(() => authorizeRubyPublication({ ...automatic, ...change }, exact, read())).toThrow('automatic update');
	}
	expect(() => authorizeRubyPublication(environment, () => ({ ...authority, authorized: false }), read())).toThrow('lack certified owner authorization');
	for (const change of [{ promotion: 97 }, { workerTag: 'v0.45.0' }, { componentTag: 'ruby/v0.1.5' }, { gemSha256: 'unknown' }]) {
		expect(() => authorizeRubyPublication(environment, verify, read({ ...update, ...change }))).toThrow('exact update');
	}
	expect(() => authorizeRubyPublication({ ...environment, BOOTSTRAP: 'true' }, verify, read())).toThrow('first upload');
	expect(() => authorizeRubyPublication(environment, verify, () => JSON.stringify({ publishers: { ruby: publisher } }))).toThrow('exact update');
});
