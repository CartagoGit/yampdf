import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseArgs } from 'node:util';
import { matchesRubyPublicConsumer, rubyRegistryVersion } from '../../../../libs/package-downloads/ruby-public-evidence.service.ts';
import { readPublicConsumerReceipt } from '../../package/public-consumer-receipt.service.ts';
import { observePublicRubyGem, parseRubyProofArgs, proveRuby } from '../../package/ruby-default-proof.script.ts';
import { readRubyWorkflowAttempt, verifyHostedRubyCandidate } from '../../package/ruby-hosted-admission.script.ts';
import { verifyRegistryCandidateProvenance } from '../../package/registry-candidate-provenance.script.ts';
import { readRegistryGithub, readRegistryWorkflowArchive, registryEvidenceSha256 } from './registry-workflow-artifact.service.ts';
import { ROOT, git } from './git.helper.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';
import { isRubyPublicationScope, readRubyPublicationScope, RUBY_BOOTSTRAP_TAG, rubyVersionAtComponentTag, type RubyPublicationScope } from '../../package/ruby-publication-scope.service.ts';

const repository = 'CartagoGit/yampdf';
const workflow = '.github/workflows/publish-rubygems.yml';
const publisherWorkflow = 'publish-rubygems.yml';
const publisherEnvironment = 'publish-rubygems';
const projectCommit = /^[a-f0-9]{40}$/u;
const digest = /^[a-f0-9]{64}$/u;

function readRubyCandidateMembers(zip: Buffer, gemName: string, names: readonly string[]): Record<string, Buffer> {
	ensure(names.includes(gemName) && names.includes('yampdf-ruby.cdx.json')
		&& names.includes('managed-consumer.json'), 'Unexpected Ruby candidate member request');
	const expected = ['admission.json', 'managed-consumer.json', 'provenance.json', 'receipt.json', gemName,
		'yampdf-ruby.cdx.json', 'consumer.log', 'gem-metadata.json'].sort();
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-rubygems-ledger-'));
	try {
		const path = join(directory, 'candidate.zip');
		writeFileSync(path, zip, { flag: 'wx', mode: 0o600 });
		const members = execFileSync('unzip', ['-Z1', path], { encoding: 'utf8', timeout: 10_000, maxBuffer: 8 * 1024 }).trimEnd().split('\n').sort();
		ensure(members.length === expected.length && members.every((member, index) => member === expected[index]),
			'Ruby candidate artifact inventory differs from its certified bundle');
		return Object.fromEntries(names.map(name => {
			ensure(expected.includes(name), 'Unexpected Ruby candidate member');
			const bytes = execFileSync('unzip', ['-p', path, name], { timeout: 10_000, maxBuffer: name === gemName ? 8 * 1024 * 1024 : 64 * 1024 });
			return [name, bytes];
		}));
	} finally { rmSync(directory, { recursive: true, force: true }); }
}

function ensure(value: unknown, detail: string): asserts value {
	if (!value) throw new Error(detail);
}

function object(value: unknown): Record<string, unknown> {
	ensure(value && typeof value === 'object' && !Array.isArray(value), 'Expected a Ruby publication evidence object');
	return value as Record<string, unknown>;
}

export interface RubyRunIdentity {
	readonly commit: string;
	readonly run: number;
	readonly attempt: number;
}

export function validateRubyPublicationRun(run: number, attempt: number, value: unknown): RubyRunIdentity {
	const row = object(value);
	ensure(Number.isSafeInteger(run) && run > 0 && Number.isSafeInteger(attempt) && attempt > 0
		&& row.id === run && row.run_attempt === attempt && row.path === workflow && row.event === 'workflow_dispatch'
		&& row.status === 'completed' && row.conclusion === 'success' && row.head_branch === 'main'
		&& object(row.repository).full_name === repository && object(row.head_repository).full_name === repository
		&& typeof row.head_sha === 'string' && projectCommit.test(row.head_sha),
	'Expected the exact successful canonical main RubyGems workflow attempt');
	return { commit: row.head_sha as string, run, attempt };
}

const publishSteps = [
	'Verify the same-run gem and its publication authority',
	'Attest the exact gem for RubyGems',
	'Attest the SBOM and certified source admission',
	'Push the already qualified gem',
] as const;

export function validateRubyPublishJobs(value: unknown): void {
	const result = object(value);
	const jobs = result.jobs;
	ensure(Number.isSafeInteger(result.total_count) && Number(result.total_count) > 0 && Number(result.total_count) <= 100
		&& Array.isArray(jobs) && jobs.length === result.total_count, 'Unbounded or incomplete RubyGems job inventory');
	const publish = jobs.map(object).filter(job => job.name === 'publish' && job.conclusion === 'success');
	ensure(publish.length === 1, 'Expected one successful exact RubyGems publish job');
	const steps = publish[0]!.steps;
	ensure(Array.isArray(steps) && publishSteps.every(name => steps.filter(step => object(step).name === name && object(step).conclusion === 'success').length === 1),
		'Missing successful exact RubyGems authority, attestation or push step');
}

export interface RubyAttestationExpectation {
	readonly file: string;
	readonly sha256: string;
	readonly workflowCommit: string;
	readonly run: number;
	readonly attempt: number;
}

export function validateRubyAttestationOutput(value: unknown, expected: RubyAttestationExpectation): void {
	const rows = Array.isArray(value) ? value.map(object) : [];
	ensure(projectCommit.test(expected.workflowCommit) && Number.isSafeInteger(expected.run) && expected.run > 0
		&& Number.isSafeInteger(expected.attempt) && expected.attempt > 0 && digest.test(expected.sha256), 'Invalid GitHub attestation expectation');
	const matching = rows.filter(row => {
		const verification = object(row.verificationResult);
		const statement = object(verification.statement);
		const signature = object(verification.signature);
		const certificate = object(signature.certificate);
		const subjects = Array.isArray(statement.subject) ? statement.subject.map(object) : [];
		const subjectMatches = subjects.filter(subject => {
			const hashes = object(subject.digest);
			return subject.name === expected.file && hashes.sha256 === expected.sha256;
		});
		const predicate = object(statement.predicate);
		const runDetails = object(predicate.runDetails);
		const metadata = object(runDetails.metadata);
		return statement.predicateType === 'https://slsa.dev/provenance/v1' && subjectMatches.length === 1
			&& metadata.invocationId === `https://github.com/${repository}/actions/runs/${expected.run}/attempts/${expected.attempt}`
			&& certificate.runInvocationURI === `https://github.com/${repository}/actions/runs/${expected.run}/attempts/${expected.attempt}`
			&& expected.workflowCommit.length === 40 && projectCommit.test(expected.workflowCommit);
	});
	ensure(matching.length === 1, `No exact GitHub attestation binds ${expected.file} to this RubyGems attempt`);
}

export interface RubyPublicationReceipt extends Record<string, unknown> {
	readonly schemaVersion: 1;
	readonly kind: 'verified-rubygems-publication';
	readonly registry: 'rubygems';
	readonly package: 'yampdf';
	readonly version: string;
	readonly commit: string;
	readonly componentTag: string;
	readonly projectTag: string;
	readonly promotion: number;
	readonly workflowCommit: string;
	readonly run: number;
	readonly attempt: number;
	readonly candidateArtifact: { readonly run: number; readonly attempt: number; readonly id: number; readonly sha256: string };
	readonly authorizedScope: RubyPublicationScope;
	readonly privateArchive: { readonly name: string; readonly bytes: number; readonly sha256: string };
	readonly publicArchive: { readonly name: string; readonly bytes: number; readonly sha256: string; readonly url: string };
	readonly privateProofSha256: string;
	readonly publicProofSha256: string;
	readonly attestationBundleSha256: { readonly gem: string; readonly sbom: string };
	readonly publicConsumer: Record<string, unknown>;
}

export function validateRubyPrivatePublicMatch(input: {
	version: string;
	componentCommit: string;
	privateArchive: RubyPublicationReceipt['privateArchive'];
	publicArchive: RubyPublicationReceipt['publicArchive'];
	privateConsumer: Record<string, unknown>;
	publicConsumer: Record<string, unknown>;
}): void {
	const { version } = input;
	const gemVersion = rubyRegistryVersion(version);
	const privateConsumer = input.privateConsumer;
	const publicConsumer = input.publicConsumer;
	ensure(privateConsumer.kind === 'ruby-private-managed-consumer' && privateConsumer.origin === 'private-qualified-gem'
		&& privateConsumer.version === gemVersion && privateConsumer.commit === input.componentCommit
		&& privateConsumer.packageSha256 === input.privateArchive.sha256
		&& publicConsumer.kind === 'ruby-public-managed-consumer' && publicConsumer.origin === 'https://rubygems.org'
		&& publicConsumer.version === gemVersion && publicConsumer.commit === input.componentCommit
		&& publicConsumer.packageSha256 === input.privateArchive.sha256
		&& publicConsumer.manifestSha256 === privateConsumer.manifestSha256
		&& JSON.stringify(publicConsumer.worker) === JSON.stringify(privateConsumer.worker)
		&& JSON.stringify(publicConsumer.browser) === JSON.stringify(privateConsumer.browser),
	'Public Ruby installed-consumer proof differs from the exact private candidate');
	ensure(matchesRubyPublicConsumer({ packageName: 'yampdf', registry: 'rubygems', version, componentCommit: input.componentCommit },
		{ publicArchive: input.publicArchive, publicConsumer: input.privateConsumer }, input.publicConsumer),
		'Public Ruby installed-consumer proof does not match the candidate receipt');
}

export function buildRubyPublicationReceipt(input: {
	componentCommit: string;
	projectTag: string;
	promotion: number;
	workflowCommit: string;
	run: number;
	attempt: number;
	candidateArtifact: RubyPublicationReceipt['candidateArtifact'];
	authorizedScope: RubyPublicationScope;
	privateArchive: RubyPublicationReceipt['privateArchive'];
	publicArchive: RubyPublicationReceipt['publicArchive'];
	privateProofSha256: string;
	privateConsumer: Record<string, unknown>;
	publicConsumer: Record<string, unknown>;
	attestationBundleSha256: RubyPublicationReceipt['attestationBundleSha256'];
}): RubyPublicationReceipt {
	const version = rubyVersionAtComponentTag(input.authorizedScope.componentTag);
	const gemVersion = version && rubyRegistryVersion(version);
	const bootstrap = input.authorizedScope.componentTag === RUBY_BOOTSTRAP_TAG;
	ensure(version && gemVersion && isRubyPublicationScope(input.authorizedScope, bootstrap)
		&& input.authorizedScope.promotion === input.promotion, 'Ruby publication receipt has an invalid release scope');
	ensure(projectCommit.test(input.componentCommit) && projectCommit.test(input.workflowCommit)
		&& /^v\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u.test(input.projectTag)
		&& Number.isSafeInteger(input.run) && input.run > 0
		&& Number.isSafeInteger(input.attempt) && input.attempt > 0
		&& input.candidateArtifact.run === input.run && input.candidateArtifact.attempt === input.attempt
		&& Number.isSafeInteger(input.candidateArtifact.id) && input.candidateArtifact.id > 0 && digest.test(input.candidateArtifact.sha256)
		&& input.authorizedScope.gemSha256 === input.privateArchive.sha256,
	'Ruby publication receipt has an invalid source, promotion or workflow identity');
	ensure(input.privateArchive.name === `yampdf-${gemVersion}.gem` && input.publicArchive.name === input.privateArchive.name
		&& Number.isSafeInteger(input.privateArchive.bytes) && input.privateArchive.bytes > 0 && input.privateArchive.bytes <= 8 * 1024 * 1024
		&& input.publicArchive.bytes === input.privateArchive.bytes && digest.test(input.privateArchive.sha256)
		&& input.publicArchive.sha256 === input.privateArchive.sha256
		&& input.publicArchive.url === `https://rubygems.org/gems/yampdf-${gemVersion}.gem`,
	'Ruby public archive differs from the exact private candidate');
	ensure(digest.test(input.privateProofSha256) && digest.test(input.attestationBundleSha256.gem)
		&& digest.test(input.attestationBundleSha256.sbom), 'Ruby private proof or attestation digest is invalid');
	ensure(object(input.privateConsumer.worker).releaseTag === input.authorizedScope.workerTag,
		'Ruby consumer worker differs from its publication scope');
	validateRubyPrivatePublicMatch({ ...input, version });
	const publicProofSha256 = registryEvidenceSha256(JSON.stringify(input.publicConsumer));
	return {
		schemaVersion: 1, kind: 'verified-rubygems-publication', registry: 'rubygems', package: 'yampdf',
		version, commit: input.componentCommit, componentTag: input.authorizedScope.componentTag, projectTag: input.projectTag,
		promotion: input.promotion, workflowCommit: input.workflowCommit, run: input.run, attempt: input.attempt,
		candidateArtifact: input.candidateArtifact, authorizedScope: input.authorizedScope,
		privateArchive: input.privateArchive, publicArchive: input.publicArchive,
		privateProofSha256: input.privateProofSha256, publicProofSha256,
		attestationBundleSha256: input.attestationBundleSha256, publicConsumer: input.publicConsumer,
	} satisfies RubyPublicationReceipt;
}

export function updateRubyLedger(raw: string, receipt: RubyPublicationReceipt): string {
	const ledger = JSON.parse(raw);
	const component = ledger.components?.ruby;
	const gemVersion = rubyRegistryVersion(receipt.version);
	ensure(gemVersion && component?.releasedVersion === receipt.version && component.releasedCommit === receipt.commit,
		'Ruby public receipt must match the exact independently released component');
	ensure(receipt.kind === 'verified-rubygems-publication' && receipt.registry === 'rubygems' && receipt.package === 'yampdf'
		&& receipt.componentTag === `ruby/v${receipt.version}`
		&& /^v\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u.test(receipt.projectTag)
		&& projectCommit.test(receipt.workflowCommit) && Number.isSafeInteger(receipt.run) && receipt.run > 0
		&& Number.isSafeInteger(receipt.attempt) && receipt.attempt > 0
		&& receipt.candidateArtifact?.run === receipt.run && receipt.candidateArtifact?.attempt === receipt.attempt
		&& Number.isSafeInteger(receipt.candidateArtifact?.id) && receipt.candidateArtifact.id > 0
		&& digest.test(receipt.candidateArtifact?.sha256)
		&& receipt.authorizedScope?.componentTag === receipt.componentTag && receipt.authorizedScope.promotion === receipt.promotion
		&& isRubyPublicationScope(receipt.authorizedScope, receipt.componentTag === RUBY_BOOTSTRAP_TAG)
		&& receipt.authorizedScope.gemSha256 === receipt.privateArchive?.sha256
		&& receipt.authorizedScope.workerTag === object(receipt.publicConsumer?.worker).releaseTag
		&& receipt.privateArchive?.name === `yampdf-${gemVersion}.gem` && receipt.publicArchive?.name === receipt.privateArchive.name
		&& Number.isSafeInteger(receipt.privateArchive.bytes) && receipt.privateArchive.bytes > 0 && receipt.privateArchive.bytes <= 8 * 1024 * 1024
		&& receipt.publicArchive.bytes === receipt.privateArchive.bytes && digest.test(receipt.privateArchive.sha256)
		&& receipt.publicArchive.sha256 === receipt.privateArchive.sha256 && receipt.publicArchive.url === `https://rubygems.org/gems/yampdf-${gemVersion}.gem`
		&& receipt.publicConsumer?.kind === 'ruby-public-managed-consumer' && receipt.publicConsumer.packageSha256 === receipt.privateArchive.sha256
		&& digest.test(receipt.privateProofSha256) && digest.test(receipt.publicProofSha256)
		&& registryEvidenceSha256(JSON.stringify(receipt.publicConsumer)) === receipt.publicProofSha256
		&& digest.test(receipt.attestationBundleSha256?.gem) && digest.test(receipt.attestationBundleSha256?.sbom),
		'Ruby publication receipt is missing exact public proof, private archive or attestations');
	ensure(matchesRubyPublicConsumer({ packageName: 'yampdf', registry: 'rubygems', version: receipt.version, componentCommit: receipt.commit }, receipt, receipt.publicConsumer),
		'Ruby public receipt does not contain a matching public installed-consumer proof');
	const existing = ledger.publicationReceipts?.ruby;
	const archived = ledger.publicationHistory?.ruby?.[receipt.version];
	if (archived !== undefined) ensure(JSON.stringify(archived) === JSON.stringify(receipt), 'Immutable RubyGems receipt conflict');
	if (existing?.version === receipt.version) {
		ensure(JSON.stringify(existing) === JSON.stringify(receipt), 'Immutable RubyGems receipt conflict');
		return raw;
	}
	if (existing) {
		ensure(typeof existing.version === 'string' && tryParseVersion(existing.version)
			&& compareVersions(receipt.version, existing.version) > 0, 'Cannot regress the verified RubyGems version');
		ensure(component.publishedVersion === existing.version && (!ledger.published?.ruby || ledger.published.ruby === existing.version)
			&& JSON.stringify(ledger.publicationHistory?.ruby?.[existing.version]) === JSON.stringify(existing),
		'Prior RubyGems receipt differs from the publication history');
	} else {
		ensure(receipt.componentTag === RUBY_BOOTSTRAP_TAG, 'A later RubyGems version requires the verified first receipt');
		ensure(component.publishedVersion == null && ledger.published?.ruby == null,
			'Ruby published version is already recorded without its immutable receipt');
	}
	component.publishedVersion = receipt.version;
	ledger.published ??= {};
	ledger.published.ruby = receipt.version;
	ledger.publicationReceipts ??= {};
	ledger.publicationReceipts.ruby = receipt;
	ledger.publicationHistory ??= {};
	ledger.publicationHistory.ruby ??= {};
	ledger.publicationHistory.ruby[receipt.version] = receipt;
	return JSON.stringify(ledger, null, 2) + '\n';
}

function verifyGithubAttestation(path: string, expected: RubyAttestationExpectation, bundlePath: string, trustedRootPath: string,
	env: NodeJS.ProcessEnv): void {
	const output = execFileSync('gh', ['attestation', 'verify', path, '--repo', repository, '--bundle', bundlePath,
		'--custom-trusted-root', trustedRootPath, '--predicate-type', 'https://slsa.dev/provenance/v1',
		'--signer-workflow', `${repository}/.github/workflows/${publisherWorkflow}`,
		'--source-ref', 'refs/heads/main', '--source-digest', expected.workflowCommit, '--signer-digest', expected.workflowCommit,
		'--deny-self-hosted-runners', '--format', 'json'], { env, encoding: 'utf8', timeout: 60_000, maxBuffer: 8 * 1024 * 1024 });
	validateRubyAttestationOutput(JSON.parse(output), expected);
}

export function validateRubyGemsRegistryBundles(value: unknown): Record<string, unknown>[] {
	ensure(Array.isArray(value) && value.length > 0 && value.length <= 20, 'RubyGems returned no bounded attestation bundle set');
	const bundles = value.map(object);
	ensure(bundles.every(bundle => {
		if (bundle.mediaType !== 'application/vnd.dev.sigstore.bundle.v0.3+json') return false;
		const envelope = object(bundle.dsseEnvelope);
		const material = object(bundle.verificationMaterial);
		return typeof envelope.payload === 'string' && envelope.payload.length > 0 && envelope.payload.length <= 2 * 1024 * 1024
			&& typeof envelope.payloadType === 'string' && envelope.payloadType.length > 0
			&& Array.isArray(envelope.signatures) && envelope.signatures.length > 0 && envelope.signatures.length <= 20
			&& Object.keys(material).length > 0;
	}), 'RubyGems returned an invalid Sigstore DSSE bundle');
	return bundles;
}

async function readRubyGemsAttestationBundles(version: string): Promise<Record<string, unknown>[]> {
	const url = `https://rubygems.org/api/v1/attestations/yampdf-${encodeURIComponent(version)}.json`;
	const response = await fetch(url, { signal: AbortSignal.timeout(20_000), redirect: 'error', credentials: 'omit',
		headers: { accept: 'application/json', 'cache-control': 'no-cache' } });
	if (response.status !== 200 || !response.body) {
		await response.body?.cancel();
		throw new Error(`RubyGems has no public attestation bundle for yampdf ${version} (HTTP ${response.status})`);
	}
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let bytes = 0;
	try {
		for (;;) {
			const chunk = await reader.read();
			if (chunk.done) break;
			bytes += chunk.value.byteLength;
			if (bytes > 4 * 1024 * 1024) throw new Error('RubyGems attestation response exceeds its size limit');
			chunks.push(chunk.value);
		}
	} finally { await reader.cancel().catch(() => undefined); }
	const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
	return validateRubyGemsRegistryBundles(value);
}

async function attestPublishedFiles(gemVersion: string, run: number, attempt: number, workflowCommit: string,
	files: readonly { name: string; sha256: string; bytes: Buffer; source: 'rubygems' | 'github' }[], scratch: string) {
	const ghConfig = join(scratch, 'github-config');
	mkdirSync(ghConfig, { mode: 0o700 });
	const env: NodeJS.ProcessEnv = { ...process.env, GH_CONFIG_DIR: ghConfig, GH_PROMPT_DISABLED: '1', XDG_CACHE_HOME: join(scratch, 'trust-cache') };
	for (const name of ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN', 'GH_HOST']) delete env[name];
	const trustedRootPath = join(scratch, 'trusted-root.jsonl');
	const trustedRoot = execFileSync('gh', ['attestation', 'trusted-root', '--hostname', 'github.com'], { env, timeout: 60_000 });
	writeFileSync(trustedRootPath, trustedRoot, { flag: 'wx', mode: 0o600 });
	const result: Record<string, string> = {};
	for (const file of files) {
		const path = join(scratch, file.name);
		writeFileSync(path, file.bytes, { flag: 'wx', mode: 0o600 });
		ensure(registryEvidenceSha256(readFileSync(path)) === file.sha256, `Exact Ruby publisher subject changed: ${file.name}`);
		const attestations = file.source === 'rubygems'
			? await readRubyGemsAttestationBundles(gemVersion)
			: (() => {
				const payload = object(JSON.parse(readRegistryGithub(`attestations/sha256:${file.sha256}`, 8 * 1024 * 1024).toString()));
				const value = payload.attestations;
				ensure(Array.isArray(value) && value.length > 0 && value.length <= 20, `Missing exact GitHub attestation for ${file.name}`);
				return value.map(item => object(object(item).bundle));
			})();
		const bundlePath = join(scratch, `${file.name}.bundle.jsonl`);
		const bundleBytes = Buffer.from(attestations.map(value => JSON.stringify(object(value))).join('\n') + '\n');
		ensure(attestations.every(value => Object.keys(object(value)).length > 0), `Invalid ${file.source} attestation bundle for ${file.name}`);
		writeFileSync(bundlePath, bundleBytes, { flag: 'wx', mode: 0o600 });
		verifyGithubAttestation(path, { file: file.name, sha256: file.sha256, workflowCommit, run, attempt }, bundlePath, trustedRootPath, env);
		result[file.name] = registryEvidenceSha256(bundleBytes);
	}
	return result;
}

export function parseRubyRecorderArgs(args: readonly string[]) {
	const { values, positionals } = parseArgs({ args: [...args], options: {
		tag: { type: 'string' }, promotion: { type: 'string' }, run: { type: 'string' }, attempt: { type: 'string' }, record: { type: 'boolean', default: false },
	}, strict: true });
	const positive = (value: string | undefined) => /^[1-9]\d*$/u.test(value ?? '') && Number.isSafeInteger(Number(value));
	ensure(!positionals.length && values.tag && rubyVersionAtComponentTag(values.tag) && positive(values.promotion) && positive(values.run) && positive(values.attempt),
		'Usage: record-rubygems.script.ts --tag=ruby/vVERSION --promotion=PACKAGE_PR --run=MAIN_PUBLISH_RUN --attempt=ATTEMPT [--record]');
	return { tag: values.tag as string, promotion: values.promotion as string, run: values.run as string,
		attempt: values.attempt as string, record: values.record };
}

async function main() {
	const values = parseRubyRecorderArgs(process.argv.slice(2));
	const promotion = Number(values.promotion);
	const run = Number(values.run);
	const attempt = Number(values.attempt);
	const workflowRecord = JSON.parse(readRegistryGithub(`actions/runs/${run}/attempts/${attempt}`).toString());
	const workflowIdentity = validateRubyPublicationRun(run, attempt, workflowRecord);
	const jobs = JSON.parse(readRegistryGithub(`actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`, 4 * 1024 * 1024).toString());
	validateRubyPublishJobs(jobs);
	git(['merge-base', '--is-ancestor', workflowIdentity.commit, 'refs/remotes/origin/main'], ROOT);
	const candidate = await verifyHostedRubyCandidate(values.tag, promotion, run, attempt);
	const version = rubyVersionAtComponentTag(values.tag);
	const gemVersion = version && rubyRegistryVersion(version);
	ensure(version && gemVersion && candidate.provenance.version === version && candidate.version === gemVersion
		&& candidate.provenance.tag === values.tag && candidate.provenance.pullRequest === promotion,
	'Hosted Ruby candidate differs from the exact component promotion');
	const privateArchive = object(candidate.archive) as RubyPublicationReceipt['privateArchive'];
	const sbom = object(candidate.sbom) as { name: string; bytes: number; sha256: string };
	ensure(privateArchive.name === `yampdf-${gemVersion}.gem` && digest.test(privateArchive.sha256)
		&& Number.isSafeInteger(privateArchive.bytes) && privateArchive.bytes > 0
		&& sbom.name === 'yampdf-ruby.cdx.json' && digest.test(sbom.sha256)
		&& Number.isSafeInteger(sbom.bytes) && sbom.bytes > 0, 'Hosted Ruby artifact identity is incomplete');
	git(['merge-base', '--is-ancestor', candidate.provenance.commit, workflowIdentity.commit], ROOT);
	const sourceProject = JSON.parse(git(['show', `${candidate.provenance.commit}:package.json`], ROOT));
	ensure(typeof sourceProject.version === 'string' && /^\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u.test(sourceProject.version),
		'Ruby source has no canonical project version');
	const projectTag = `v${sourceProject.version}`;
	ensure(git(['cat-file', '-t', `refs/tags/${projectTag}`], ROOT).trim() === 'tag'
		&& git(['rev-parse', `refs/tags/${projectTag}^{commit}`], ROOT).trim() === candidate.provenance.commit,
		'Ruby project tag does not identify the original promoted component source');
	const catalog = JSON.parse(git(['show', `${workflowIdentity.commit}:releases/distribution.json`], ROOT));
	const artifactName = `ruby-gem-candidate-${candidate.provenance.commit}-${attempt}`;
	const artifact = readRegistryWorkflowArchive(run, artifactName, workflowIdentity.commit);
	ensure(artifact.sha256 === candidate.hosted.artifactSha256 && artifact.id === candidate.hosted.artifactId,
		'Ruby publisher candidate artifact changed between admission and receipt');
	const candidateMembers = readRubyCandidateMembers(artifact.zip, privateArchive.name,
		['managed-consumer.json', privateArchive.name, sbom.name]);
	const privateBytes = candidateMembers['managed-consumer.json']!;
	ensure(registryEvidenceSha256(privateBytes) === candidate.proofSha256, 'Hosted Ruby private proof differs from candidate admission');
	const privateProof = object(JSON.parse(privateBytes.toString()));
	const workerTag = object(privateProof.worker).releaseTag;
	ensure(typeof workerTag === 'string', 'Ruby private proof has no worker tag');
	const authorizedScope = readRubyPublicationScope(catalog, { componentTag: values.tag, promotion, workerTag }, values.tag === RUBY_BOOTSTRAP_TAG);
	ensure(authorizedScope.gemSha256 === privateArchive.sha256, 'Ruby public receipt archive lacks exact authorization');
	const gemBytes = candidateMembers[privateArchive.name]!;
	const sbomBytes = candidateMembers[sbom.name]!;
	ensure(registryEvidenceSha256(gemBytes) === privateArchive.sha256 && registryEvidenceSha256(sbomBytes) === sbom.sha256,
		'Hosted Ruby candidate or inventory differs from its admitted digest');

	const cache = join(ROOT, '.cache', 'yampdf', 'checkpoints');
	mkdirSync(cache, { recursive: true, mode: 0o700 });
	const scratch = join(cache, `rubygems-publication-${randomUUID()}`);
	mkdirSync(scratch, { mode: 0o700 });
	const proofPath = join(scratch, 'public-consumer.json');
	try {
		const proofArgs = parseRubyProofArgs([`--version=${candidate.version}`, `--commit=${candidate.provenance.commit}`,
			`--sha256=${privateArchive.sha256}`, `--output=${proofPath}`]);
		await proveRuby(proofArgs, ROOT);
		const publicProof = object(readPublicConsumerReceipt(proofPath));
		const source = `https://github.com/${repository}/tree/${candidate.provenance.commit}/product/yampdf/bindings/ruby`;
		const observation = await observePublicRubyGem(candidate.version, privateArchive, source);
		ensure(observation.status === 'verified', 'Exact public RubyGems gem is not visible with matching bytes');
		const observedArchive = observation.archive;
		ensure(observedArchive, 'Exact public RubyGems archive identity is missing');
		const publicArchive: RubyPublicationReceipt['publicArchive'] = { name: privateArchive.name,
			bytes: observedArchive.bytes, sha256: observedArchive.sha256, url: observedArchive.url };
		validateRubyPrivatePublicMatch({ version, componentCommit: candidate.provenance.commit, privateArchive, publicArchive,
			privateConsumer: privateProof, publicConsumer: publicProof });
		const attestations = await attestPublishedFiles(gemVersion, run, attempt, workflowIdentity.commit, [
			{ name: privateArchive.name, sha256: privateArchive.sha256, bytes: gemBytes, source: 'rubygems' },
			{ name: sbom.name, sha256: sbom.sha256, bytes: sbomBytes, source: 'github' },
		], scratch);
		const receipt = buildRubyPublicationReceipt({
			componentCommit: candidate.provenance.commit, projectTag, promotion, workflowCommit: workflowIdentity.commit,
			run, attempt, candidateArtifact: { run, attempt, id: candidate.hosted.artifactId, sha256: candidate.hosted.artifactSha256 },
			authorizedScope,
			privateArchive, publicArchive,
			privateProofSha256: candidate.proofSha256, privateConsumer: privateProof, publicConsumer: publicProof,
			attestationBundleSha256: { gem: attestations[privateArchive.name]!, sbom: attestations[sbom.name]! },
		});
		const path = join(ROOT, 'releases/state.json');
		const raw = readFileSync(path, 'utf8');
		ensure(raw === git(['show', 'HEAD:releases/state.json'], ROOT), 'Commit or revert ledger edits before recording Ruby publication evidence');
		const updated = updateRubyLedger(raw, receipt);
		const recorded = values.record === true && updated !== raw;
		if (recorded) {
			ensure(git(['branch', '--show-current'], ROOT).trim().startsWith('wip/'), 'Record Ruby evidence only in an owned DelendAI worktree');
			const pending = `${path}.${randomUUID()}.pending`;
			try {
				writeFileSync(pending, updated, { flag: 'wx', mode: 0o644 });
				ensure(readFileSync(path, 'utf8') === raw, 'Release ledger changed during Ruby qualification');
				renameSync(pending, path);
			} finally { rmSync(pending, { force: true }); }
		}
		console.log(JSON.stringify({ receipt, recorded }, null, 2));
	} finally { rmSync(scratch, { recursive: true, force: true }); }
}

if (import.meta.main) {
	try { await main(); }
	catch (error) {
		console.error(error instanceof Error ? error.message : 'RubyGems publication recording failed');
		process.exitCode = 1;
	}
}
