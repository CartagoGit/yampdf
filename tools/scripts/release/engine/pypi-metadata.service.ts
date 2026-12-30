/** Anonymous PyPI identity/bytes admission. No registry authentication or mutation. */
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRepositoryFixture } from '../../cache/repository-cache.service.ts';
import { ComposerMetadataError, readPublicMetadata, type RegistryRead } from './composer-metadata.service.ts';
import { formatManifestVersion, parseVersion } from './version.helper.ts';

export const PYPI_PACKAGE = 'yampdf';
export const PYPI_METADATA = 'https://pypi.org/pypi/yampdf';
const PYPI_SIMPLE = 'https://pypi.org/simple/yampdf/';

export class PypiVisibilityTimeout extends Error {}
const SHA = /^[a-f0-9]{64}$/u;
const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;
const PYPI_PUBLISH_PREDICATE = 'https://docs.pypi.org/attestations/publish/v1';
export interface PypiPublisherIdentity {
	repository: string;
	workflow: string;
	environment: string;
	ref: string;
	commit: string;
}
export interface PythonArchive { file: string; bytes: number; sha256: string }
export interface PublicPythonArchive extends PythonArchive { url: string; format: 'wheel' | 'sdist' }
export interface PypiVersionObservation {
	status: 'absent' | 'partial' | 'verified';
	version: string;
	pep440Version: string;
	metadataUrl: string;
	metadataSha256: string | null;
	files: PublicPythonArchive[];
	missing: string[];
}
function record(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid PyPI metadata object');
	return value as Record<string, unknown>;
}
export function pythonRegistryVersion(version: string): string {
	const parsed = parseVersion(version);
	const canonical = formatManifestVersion(parsed, 'semver');
	if (canonical !== version || version.length > 64) throw new Error('Expected canonical Python component version');
	return formatManifestVersion(parsed, 'python');
}
/** Only the engine's release vocabulary is admitted, including aliases for collision detection. */
export function normalizedPythonRegistryVersion(value: string): string {
	const match = /^v?(\d{1,12})(?:\.(\d{1,12}))?(?:\.(\d{1,12}))?(?:\.0)?(?:([ab])(\d{1,12}))?$/u.exec(value);
	if (!match) throw new Error('Unsupported PyPI release identity');
	return [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)].join('.')
		+ (match[4] ? `${match[4]}${Number(match[5])}` : '');
}
export function verifyPythonArchiveInventory(archives: readonly PythonArchive[], version: string): string {
	const pep = pythonRegistryVersion(version);
	if (archives.length !== 2 || new Set(archives.map(file => file.file)).size !== 2
		|| !archives.some(file => file.file === `${PYPI_PACKAGE}-${pep}-py3-none-any.whl`)
		|| !archives.some(file => file.file === `${PYPI_PACKAGE}-${pep}.tar.gz`)
		|| archives.some(file => !SHA.test(file.sha256) || !Number.isSafeInteger(file.bytes)
			|| file.bytes < 1 || file.bytes > MAX_ARCHIVE_BYTES)) throw new Error('Invalid exact Python wheel/sdist inventory');
	return pep;
}
export function validatePythonArchiveUrl(value: string, file: string): void {
	const url = new URL(value);
	if (url.protocol !== 'https:' || url.hostname !== 'files.pythonhosted.org' || url.port || url.username || url.password
		|| url.search || url.hash || !url.pathname.startsWith('/packages/')
		|| decodeURIComponent(url.pathname.split('/').at(-1) ?? '') !== file) throw new Error('Unapproved PyPI archive URL');
}
export function parsePypiVersion(value: unknown, version: string, expected: readonly PythonArchive[]): PublicPythonArchive[] {
	const pep = verifyPythonArchiveInventory(expected, version);
	const document = record(value);
	const info = record(document.info);
	if (typeof info.name !== 'string' || info.name.toLowerCase().replace(/[-_.]+/gu, '-') !== PYPI_PACKAGE
		|| info.version !== pep) throw new Error('PyPI package/version differs from exact candidate');
	if (document.releases !== undefined) {
		const versions = Object.keys(record(document.releases));
		if (versions.length > 10_000) throw new Error('Excessive PyPI release inventory');
		const normalized = new Set<string>();
		for (const key of versions) {
			const identity = normalizedPythonRegistryVersion(key);
			if (normalized.has(identity)) throw new Error('Duplicate normalized PyPI release');
			normalized.add(identity);
		}
	}
	if (!Array.isArray(document.urls) || document.urls.length > expected.length) throw new Error('Unexpected public Python archive inventory');
	const files: PublicPythonArchive[] = [];
	for (const item of document.urls) {
		const file = record(item);
		const admitted = expected.find(expected => expected.file === file.filename);
		if (!admitted || files.some(previous => previous.file === file.filename) || file.yanked !== false
			|| file.size !== admitted.bytes || record(file.digests).sha256 !== admitted.sha256
			|| typeof file.url !== 'string') throw new Error('Public Python archive differs from exact candidate');
		const format = admitted.file.endsWith('.whl') ? 'wheel' : 'sdist';
		if (file.packagetype !== (format === 'wheel' ? 'bdist_wheel' : 'sdist')) throw new Error('Public Python archive format mismatch');
		validatePythonArchiveUrl(file.url, admitted.file);
		files.push({ ...admitted, url: file.url, format });
	}
	return files;
}
export async function observePypiVersion(version: string, archives: readonly PythonArchive[], read: RegistryRead = fetch): Promise<PypiVersionObservation> {
	const pep = verifyPythonArchiveInventory(archives, version);
	const metadataUrl = `${PYPI_METADATA}/${pep}/json`;
	try {
		const metadata = await readPublicMetadata(metadataUrl, read);
		const files = parsePypiVersion(metadata.document, version, archives);
		const missing = archives.filter(file => !files.some(actual => actual.file === file.file)).map(file => file.file);
		return { status: missing.length ? 'partial' : 'verified', version, pep440Version: pep,
			metadataUrl, metadataSha256: metadata.bodySha256, files, missing };
	} catch (error) {
		if (!(error instanceof ComposerMetadataError) || error.status !== 'not-indexed') throw error;
		return { status: 'absent', version, pep440Version: pep, metadataUrl, metadataSha256: null, files: [], missing: archives.map(file => file.file) };
	}
}
/** Bound registry propagation polling while letting the caller classify retryable observations. */
export async function awaitPypiVisibility(check: () => boolean | Promise<boolean>, timeoutMessage: string,
	pause: (milliseconds: number) => Promise<unknown> = Bun.sleep): Promise<void> {
	const deadline = Date.now() + 100_000;
	for (let attempt = 0; attempt < 20 && Date.now() < deadline; attempt++) {
		if (await check()) return;
		const delay = Math.min(5_000, deadline - Date.now());
		if (attempt === 19 || delay <= 0) break;
		await pause(delay);
	}
	throw new PypiVisibilityTimeout(timeoutMessage);
}

/** Require the index pip actually uses to advertise the same admitted files. */
export async function awaitPypiSimpleIndex(version: string, archives: readonly PublicPythonArchive[], read: RegistryRead = fetch,
	pause: (milliseconds: number) => Promise<unknown> = Bun.sleep): Promise<void> {
	verifyPythonArchiveInventory(archives, version);
	for (const archive of archives) validatePythonArchiveUrl(archive.url, archive.file);
	const readJson: RegistryRead = (url, options) => {
		const headers = new Headers(options.headers);
		headers.set('accept', 'application/vnd.pypi.simple.v1+json');
		return read(url, { ...options, headers });
	};
	await awaitPypiVisibility(async () => {
		try {
			const { document } = await readPublicMetadata(PYPI_SIMPLE, readJson);
			if (document.name !== PYPI_PACKAGE || !/^1\.\d+$/u.test(String(record(document.meta)['api-version']))
				|| !Array.isArray(document.files) || document.files.length > 10_000) throw new Error('Invalid PyPI Simple index inventory');
			const matched = new Set<string>();
			for (const value of document.files) {
				const file = record(value);
				const admitted = archives.find(archive => archive.file === file.filename);
				if (!admitted) continue;
				if (matched.has(admitted.file) || file.yanked !== false || file.url !== admitted.url
					|| record(file.hashes).sha256 !== admitted.sha256
					|| (file.size !== undefined && file.size !== admitted.bytes)) throw new Error('PyPI Simple index differs from the exact published archive');
				matched.add(admitted.file);
			}
			return matched.size === archives.length;
		} catch (error) {
			if (!(error instanceof ComposerMetadataError) || !['unavailable', 'not-indexed'].includes(error.status)) throw error;
			return false;
		}
	}, 'Timed out waiting for the ordinary PyPI install index to expose both exact files', pause);
}

/** The published metadata hash alone is insufficient: measure the exact public artifact bytes too. */
export async function readPypiArchive(archive: PublicPythonArchive, read: RegistryRead = fetch): Promise<Buffer> {
	validatePythonArchiveUrl(archive.url, archive.file);
	if (!SHA.test(archive.sha256) || !Number.isSafeInteger(archive.bytes) || archive.bytes < 1 || archive.bytes > MAX_ARCHIVE_BYTES) throw new Error('Invalid bounded Python archive');
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 60_000);
	let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
	try {
		const response = await read(archive.url, { method: 'GET', redirect: 'error', credentials: 'omit', signal: controller.signal,
			headers: { accept: 'application/octet-stream', 'cache-control': 'no-cache' } });
		if (response.status !== 200 || (response.url && response.url !== archive.url)) throw new Error('Public Python archive unavailable');
		reader = response.body?.getReader();
		if (!reader) throw new Error('Public Python archive body missing');
		const chunks: Uint8Array[] = [];
		let size = 0;
		for (;;) {
			const part = await reader.read();
			if (part.done) break;
			size += part.value.byteLength;
			if (size > archive.bytes || chunks.length >= 65536) throw new Error('Public Python archive exceeds bound');
			chunks.push(part.value);
		}
		const bytes = Buffer.concat(chunks);
		if (bytes.length !== archive.bytes || createHash('sha256').update(bytes).digest('hex') !== archive.sha256) throw new Error('Public Python archive integrity mismatch');
		return bytes;
	} catch { throw new Error('Public Python archive unavailable or inconsistent'); }
	finally { await reader?.cancel().catch(() => undefined); clearTimeout(timer); }
}

// Necessity: delegate signed subject, certificate and transparency verification to the pinned Python tool.
const verifyPublishAttestation = String.raw`
import json
import sys
from pathlib import Path

from pypi_attestations import AttestationError, AttestationType, Distribution, Provenance
from sigstore.verify import policy

file, = sys.argv[1:]
expected = json.load(sys.stdin)
dist = Distribution.from_file(Path(file))
if dist.digest != expected["sha256"]:
    raise SystemExit("Distribution digest differs before verification")
provenance = Provenance.model_validate_json(Path("/proof/provenance.json").read_bytes())
identity = policy.AllOf([
    policy.Identity(identity=expected["signer"], issuer="https://token.actions.githubusercontent.com"),
    policy.OIDCBuildConfigURI(expected["signer"]),
    policy.OIDCSourceRepositoryDigest(expected["commit"]),
    policy.OIDCSourceRepositoryRef(expected["ref"]),
])
for bundle in provenance.attestation_bundles:
    publisher = bundle.publisher.model_dump()
    if any(publisher.get(key) != value for key, value in expected["publisher"].items()):
        continue
    for attestation in bundle.attestations:
        try:
            predicate, _ = attestation.verify(identity, dist)
        except AttestationError:
            continue
        if predicate == AttestationType.PYPI_PUBLISH_V1.value:
            print(predicate)
            sys.exit(0)
raise SystemExit("No valid publish attestation for the admitted distribution and workflow revision")
`;

function assertPublisherIdentity(identity: PypiPublisherIdentity): void {
	if (!/^[\w.-]+\/[\w.-]+$/u.test(identity.repository) || !/^[\w.-]+\.ya?ml$/u.test(identity.workflow)
		|| !/^[\w.-]+$/u.test(identity.environment) || !/^refs\/(?:heads|tags)\/[\w./-]+$/u.test(identity.ref)
		|| !/^[a-f0-9]{40}$/u.test(identity.commit)) {
		throw new Error('Invalid expected PyPI publisher identity');
	}
}

export async function readPypiProvenance(url: string, identity: PypiPublisherIdentity, read: RegistryRead) {
	const target = new URL(url);
	if (target.origin !== 'https://pypi.org' || target.username || target.password || target.search || target.hash
		|| !/^\/integrity\/yampdf\/[\da-b.]+\/yampdf-[\w.-]+\/provenance$/u.test(target.pathname)) {
		throw new Error('Unapproved PyPI provenance URL');
	}
	const metadata = await readPublicMetadata(url, read);
	const bundles = metadata.document.attestation_bundles;
	if (metadata.document.version !== 1 || !Array.isArray(bundles) || bundles.length < 1 || bundles.length > 8) {
		throw new Error('Invalid PyPI provenance envelope');
	}
	let matched = false;
	for (const item of bundles) {
		const bundle = record(item);
		const publisher = record(bundle.publisher);
		if (!Array.isArray(bundle.attestations) || bundle.attestations.length < 1 || bundle.attestations.length > 8) {
			throw new Error('Invalid PyPI attestation inventory');
		}
		matched ||= publisher.kind === 'GitHub' && publisher.repository === identity.repository
			&& publisher.workflow === identity.workflow && publisher.environment === identity.environment;
	}
	if (!matched) throw new Error('Expected GitHub trusted publisher is absent from PyPI provenance');
	return metadata;
}

export async function verifyPypiArchiveProvenance(
	version: string, archive: PublicPythonArchive, identity: PypiPublisherIdentity, root: string, read: RegistryRead = fetch,
) {
	assertPublisherIdentity(identity);
	const pep = pythonRegistryVersion(version);
	if (archive.file !== `${PYPI_PACKAGE}-${pep}-py3-none-any.whl` && archive.file !== `${PYPI_PACKAGE}-${pep}.tar.gz`) {
		throw new Error('PyPI provenance archive filename differs from exact candidate');
	}
	const url = `https://pypi.org/integrity/${PYPI_PACKAGE}/${pep}/${archive.file}/provenance`;
	const provenance = await readPypiProvenance(url, identity, read);
	const archiveBytes = await readPypiArchive(archive, read);
	const repositoryUrl = `https://github.com/${identity.repository}`;
	const signer = `${repositoryUrl}/.github/workflows/${identity.workflow}@${identity.ref}`;
	const scratch = createRepositoryFixture(root);
	const container = `yampdf-pypi-provenance-${randomUUID()}`;
	try {
		writeFileSync(join(scratch, archive.file), archiveBytes, { flag: 'wx', mode: 0o600 });
		writeFileSync(join(scratch, 'provenance.json'), JSON.stringify(provenance.document), { flag: 'wx', mode: 0o600 });
		const predicate = execFileSync('/usr/bin/docker', ['run', '--pull=never', '--rm', '--init', '--name', container, '-i', '--network', 'bridge',
			'--user', `${process.getuid!()}:${process.getgid!()}`, '--tmpfs', '/tmp:rw,nosuid,nodev,mode=1777',
			'--mount', `type=bind,src=${scratch},dst=/proof,readonly`, 'yampdf-toolbox', 'env', '-i',
			'PATH=/usr/local/bin:/usr/bin:/bin', 'HOME=/tmp', '/opt/yampdf-publisher/bin/python', '-c', verifyPublishAttestation,
			`/proof/${archive.file}`], {
			input: JSON.stringify({ sha256: archive.sha256, signer, commit: identity.commit, ref: identity.ref,
				publisher: { kind: 'GitHub', repository: identity.repository, workflow: identity.workflow, environment: identity.environment } }),
			encoding: 'utf8', timeout: 90_000, maxBuffer: 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
		}).trim();
		if (predicate !== PYPI_PUBLISH_PREDICATE) throw new Error('Unexpected PyPI attestation predicate');
		return { file: archive.file, archiveSha256: archive.sha256, url, provenanceSha256: provenance.bodySha256, predicate, signer, workflowCommit: identity.commit };
	} catch { throw new Error('Cryptographic PyPI publish-attestation verification failed'); }
	finally {
		try { execFileSync('/usr/bin/docker', ['rm', '--force', container], { timeout: 15_000, stdio: 'ignore' }); } catch { /* --rm removed the verifier. */ }
		rmSync(scratch, { recursive: true, force: true });
	}
}
