import { lstatSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { parseWorkerAssetManifest, type WorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { ROOT, readFile } from '../release/engine/git.helper.ts';
import { loadTargetRegistry } from '../release/engine/registry.helper.ts';
import { verifyRegistryWorkflowSource } from '../release/release.script.ts';
import { registryEvidenceSha256 } from '../release/engine/registry-workflow-artifact.service.ts';
import { verifyRegistryCandidateProvenance } from './registry-candidate-provenance.script.ts';
import { rubyCandidateSbom, rubyRehearsalPublisher, rubyVersionFromLedger, stagedRubyPublisher } from './ruby-registry-candidate.script.ts';

import { readRubyPublicationScope } from './ruby-publication-scope.service.ts';

const digest = /^[a-f0-9]{64}$/u;
const target = 'linux-x64-glibc';
type Provenance = ReturnType<typeof verifyRegistryCandidateProvenance>;

function ensure(condition: unknown, detail: string): asserts condition {
	if (!condition) throw new Error(detail);
}

function object(input: unknown): Record<string, unknown> {
	ensure(input && typeof input === 'object' && !Array.isArray(input), 'Expected a Ruby evidence object');
	return input as Record<string, unknown>;
}

function readEvidence(directory: string, name: string, maximum = 64 * 1024): Buffer {
	const path = join(directory, name);
	const file = lstatSync(path);
	ensure(file.isFile() && file.size > 0 && file.size <= maximum, `Invalid Ruby candidate file ${name}`);
	const bytes = readFileSync(path);
	ensure(bytes.length === file.size, `Ruby candidate file changed while reading ${name}`);
	return bytes;
}

const documents = new Map([['render.pdf', 1], ['repeat.pdf', 3], ['batch.pdf', 2], ['merge.pdf', 4]]);
function verifiedPhase(input: unknown, phase: string, network: string): boolean {
	const row = object(input);
	if (row.phase !== phase || row.network !== network || typeof row.runtime !== 'string' || !/^\d+\.\d+\.\d+$/u.test(row.runtime)
		|| typeof row.milliseconds !== 'number' || !Number.isSafeInteger(row.milliseconds) || row.milliseconds < 0
		|| !Array.isArray(row.documents) || row.documents.length !== documents.size) return false;
	const matched = new Set<string>();
	for (const input of row.documents) {
		const pdf = object(input);
		if (typeof pdf.file !== 'string' || !documents.has(pdf.file) || documents.get(pdf.file) !== pdf.pages
			|| typeof pdf.sha256 !== 'string' || !digest.test(pdf.sha256)) return false;
		matched.add(pdf.file);
	}
	return matched.size === documents.size;
}

export function admitRubyBundle(directory: string, provenance: Provenance, manifestRaw: string, browserPin: { version: string; sha256: string }, publisher = stagedRubyPublisher) {
	ensure(isAbsolute(directory) && lstatSync(directory).isDirectory(), 'Expected an absolute Ruby candidate directory');
	ensure(provenance.component === 'ruby', 'Expected Ruby candidate provenance');
	const provenanceBytes = readEvidence(directory, 'provenance.json');
	ensure(isDeepStrictEqual(JSON.parse(provenanceBytes.toString()), provenance), 'Ruby release provenance differs');
	const receiptBytes = readEvidence(directory, 'receipt.json');
	const receipt = object(JSON.parse(receiptBytes.toString()));
	const version = rubyVersionFromLedger(provenance.version);
	ensure(receipt.schemaVersion === 1 && receipt.kind === 'local-ruby-gem-rehearsal' && receipt.commit === provenance.commit
		&& receipt.version === version && receipt.offline === true && isDeepStrictEqual(receipt.publisher, publisher), 'Ruby candidate receipt identity differs');
	const archiveName = `yampdf-${version}.gem`;
	const archive = readEvidence(directory, archiveName, 8 * 1024 * 1024);
	const archiveSha256 = registryEvidenceSha256(archive);
	const archiveIdentity = { name: archiveName, bytes: archive.length, sha256: archiveSha256 };
	ensure(isDeepStrictEqual(receipt.archive, archiveIdentity), 'Ruby candidate archive differs');

	const manifest: WorkerAssetManifest = parseWorkerAssetManifest(JSON.parse(manifestRaw));
	const worker = manifest.assets.find(asset => asset.target === target);
	ensure(worker, 'Certified Ruby worker manifest lacks the qualified platform');
	const manifestSha256 = registryEvidenceSha256(manifestRaw);
	const workerIdentity = { ...worker, releaseTag: manifest.releaseTag, revision: manifest.revision };
	ensure(isDeepStrictEqual(receipt.worker, { ...workerIdentity, coreVersion: manifest.coreVersion, manifestSha256 }), 'Ruby candidate worker differs from the certified manifest');
	const sbomName = 'yampdf-ruby.cdx.json';
	const sbom = readEvidence(directory, sbomName);
	const sbomSha256 = registryEvidenceSha256(sbom);
	ensure(isDeepStrictEqual(receipt.sbom, { name: sbomName, bytes: sbom.length, sha256: sbomSha256 })
		&& isDeepStrictEqual(JSON.parse(sbom.toString()), rubyCandidateSbom(version, archiveSha256, manifest, worker)), 'Ruby candidate inventory differs');

	const browser = object(receipt.browser);
	ensure(browser.version === browserPin.version && browser.sha256 === browserPin.sha256 && typeof browser.binarySha256 === 'string'
		&& digest.test(browser.binarySha256), 'Ruby candidate browser differs from the certified worker pin');
	const proofBytes = readEvidence(directory, 'managed-consumer.json');
	const proof = object(JSON.parse(proofBytes.toString()));
	ensure(proof.schemaVersion === 1 && proof.kind === 'ruby-private-managed-consumer' && proof.origin === 'private-qualified-gem'
		&& proof.version === version && proof.commit === provenance.commit && proof.packageSha256 === archiveSha256
		&& proof.manifestSha256 === manifestSha256 && isDeepStrictEqual(proof.worker, workerIdentity)
		&& isDeepStrictEqual(proof.browser, { version: browserPin.version, archiveSha256: browserPin.sha256, binarySha256: browser.binarySha256 })
		&& proof.scratchRemoved === true && proof.publicMetadata === null && proof.acquisition === null
		&& object(proof.install).network === 'none' && object(proof.importProof).network === 'none'
		&& Array.isArray(proof.phases) && proof.phases.length === 2
		&& verifiedPhase(proof.phases[0], 'cold', 'bridge') && verifiedPhase(proof.phases[1], 'warm', 'none'), 'Ruby managed consumer proof differs');
	return { kind: 'verified-private-ruby-candidate', provenance, version, archive: archiveIdentity, sbom: receipt.sbom,
		receiptSha256: registryEvidenceSha256(receiptBytes), proofSha256: registryEvidenceSha256(proofBytes), registryWrites: 0 };
}

export function admitCertifiedRubyBundle(candidate: string, provenance: Provenance, root = ROOT, expectedWorkerTag?: string) {
	const { ruby, core } = loadTargetRegistry(provenance.commit, root).components;
	ensure(ruby?.workerManifest && core?.path, 'Missing the certified Ruby worker declaration');
	const raw = readFile(provenance.commit, ruby.workerManifest, root);
	ensure(raw, 'Missing the certified Ruby worker manifest');
	const manifest = parseWorkerAssetManifest(JSON.parse(raw));
	ensure(expectedWorkerTag === undefined || manifest.releaseTag === expectedWorkerTag, 'Certified Ruby worker differs from the authorized worker tag');
	const browser = readFile(manifest.revision, `${core.path}/toolchain/chrome-headless-shell.json`, root);
	ensure(browser, 'Missing the certified Ruby worker browser pin');
	const pin = JSON.parse(browser);
	const sourceCatalog = readFile(provenance.commit, 'releases/distribution.json', root);
	ensure(sourceCatalog, 'Missing the certified Ruby source distribution catalog');
	return admitRubyBundle(candidate, provenance, raw, { version: pin.version, sha256: pin.targets[target].sha256 },
		rubyRehearsalPublisher(JSON.parse(sourceCatalog)));
}

export function authorizeRubyPublication(env = process.env, verify = verifyRegistryWorkflowSource, read = readFile) {
	const { GITHUB_ACTIONS, GITHUB_REPOSITORY, GITHUB_REF, GITHUB_EVENT_NAME, GITHUB_WORKFLOW_REF, GITHUB_SHA } = env;
	const { workflow, environment } = stagedRubyPublisher;
	ensure(GITHUB_ACTIONS === 'true' && GITHUB_REPOSITORY === 'CartagoGit/yampdf' && GITHUB_REF === 'refs/heads/main'
		&& GITHUB_EVENT_NAME === 'workflow_dispatch' && GITHUB_SHA
		&& GITHUB_WORKFLOW_REF === `CartagoGit/yampdf/.github/workflows/${workflow}@refs/heads/main`,
		'RubyGems publication requires the canonical main workflow dispatch');
	const authority = verify(GITHUB_SHA, 'ruby', workflow, environment);
	ensure(authority.authorized, 'RubyGems registry writes lack certified owner authorization');
	const raw = read(GITHUB_SHA, 'releases/distribution.json');
	ensure(raw, 'Missing the certified Ruby publication scope');
	ensure(env.BOOTSTRAP === 'true' || env.BOOTSTRAP === 'false', 'RubyGems publication requires an explicit bootstrap mode');
	ensure(/^[1-9]\d*$/u.test(env.CANDIDATE_PR ?? ''), 'RubyGems publication requires an exact candidate promotion');
	const { gemSha256 } = readRubyPublicationScope(JSON.parse(raw), {
		componentTag: env.CANDIDATE_TAG ?? '', promotion: Number(env.CANDIDATE_PR), workerTag: env.WORKER_TAG ?? '',
	}, env.BOOTSTRAP === 'true');
	// A later grant certifies the publisher separately from the independently promoted gem.
	if (env.EXPECTED_MAIN || env.EXPECTED_COMPONENT || env.EXPECTED_GEM_SHA256) {
		ensure(env.BOOTSTRAP === 'false' && env.EXPECTED_MAIN === GITHUB_SHA
			&& /^[a-f0-9]{40}$/u.test(env.EXPECTED_COMPONENT ?? '')
			&& (env.EXPECTED_COMPONENT === GITHUB_SHA) === (authority.promotion === Number(env.CANDIDATE_PR))
			&& env.EXPECTED_GEM_SHA256 === gemSha256,
			'RubyGems automatic update differs from the certified main, promotion or archive');
	}
	return { ...authority, gemSha256 };
}

if (import.meta.main) {
	try {
		const { values } = parseArgs({ options: { candidate: { type: 'string' }, tag: { type: 'string' },
			promotion: { type: 'string' }, 'authorize-publication': { type: 'boolean' } }, strict: true });
		const authority = values['authorize-publication'] ? authorizeRubyPublication() : null;
		const { candidate, tag, promotion } = values;
		if (authority && !candidate && !tag && !promotion) process.exit(0);
		ensure(candidate && tag && promotion && /^[1-9]\d*$/u.test(promotion), 'Supply --candidate=ABS_DIR --tag=RUBY_TAG --promotion=MERGED_PR');
		ensure(!authority || (tag === process.env.CANDIDATE_TAG && promotion === process.env.CANDIDATE_PR),
			'Ruby bundle arguments differ from the authorized dispatch');
		const provenance = verifyRegistryCandidateProvenance({ component: 'ruby', tag, pullRequest: Number(promotion) });
		ensure(!authority || !process.env.EXPECTED_COMPONENT || provenance.commit === process.env.EXPECTED_COMPONENT,
			'RubyGems automatic update source differs from the certified package');
		const admission = admitCertifiedRubyBundle(candidate, provenance, ROOT, authority ? process.env.WORKER_TAG : undefined);
		ensure(!authority || admission.archive.sha256 === authority.gemSha256, 'Ruby gem bytes differ from the authorized archive');
		console.log(JSON.stringify(admission, null, 2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : 'Ruby candidate admission failed');
		process.exitCode = 1;
	}
}
