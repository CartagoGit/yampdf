#!/usr/bin/env bun
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { git, newestComponentTag, readFile, ROOT } from './git.helper.ts';
import { loadRegistryAt } from './registry.helper.ts';
import { componentVersionAt, manifestVersion } from './planner.service.ts';
import { parseCoreRange, satisfiesRange } from './compatibility.service.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';
import { hashJson } from './hash.helper.ts';
import { verifiedPackagistPublicationReceipt, type PackagistPublicationReceipt, type PackagistVersionReceipt } from '../../../../libs/package-downloads/downloads.registry.ts';

const repository = 'CartagoGit/yampdf';
const packageName = 'yampdf/yampdf';
const packageUrl = 'https://packagist.org/packages/yampdf/yampdf.json';
const sha = /^[a-f0-9]{40}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;
const maxMetadataBytes = 4 * 1024 * 1024;

type RegistryRead = (url: string, options: RequestInit) => Promise<Response>;

interface PackagistVersion {
	version?: unknown;
	source?: { type?: unknown; url?: unknown; reference?: unknown };
	dist?: { type?: unknown; url?: unknown; reference?: unknown };
}

interface PackagistDocument {
	package?: { name?: unknown; repository?: unknown; versions?: Record<string, PackagistVersion> };
}

export interface PackagistExpectation {
	projectTag: string;
	projectCommit: string;
	projectVersion: string;
	phpTag: string;
	phpCommit: string;
	phpVersion: string;
	coreVersion: string;
}

export type PackagistEvidence =
	| { status: 'not-indexed'; package: string; projectTag: string; projectVersion: string; phpTag: string; phpVersion: string }
	| { status: 'version-not-listed'; package: string; projectTag: string; projectVersion: string; phpTag: string; phpVersion: string }
	| { status: 'verified'; package: string; repository: string; projectTag: string; projectCommit: string; registryVersion: string; phpTag: string; phpCommit: string; phpVersion: string; coreVersion: string; sourceReference: string; distReference: string; metadataSha256: string; endpoint: typeof packageUrl; observedAt: string; lastModified: string | null; recorded?: boolean };

function normalizedRepository(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const match = value.trim().match(/^(?:https:\/\/github\.com\/|git@github\.com:)(CartagoGit\/yampdf)(?:\.git)?\/?$/iu);
	return match?.[1]?.toLowerCase() === repository.toLowerCase() ? repository : null;
}

function versionForTag(tag: string, prefix: string): string {
	if (!tag.startsWith(prefix)) throw new Error(`Expected ${prefix} release tag`);
	const version = tag.slice(prefix.length);
	if (!tryParseVersion(version)) throw new Error(`Invalid release tag ${tag}`);
	return version;
}

function projectManifest(root: string, commit: string, path: string): Record<string, unknown> {
	const text = readFile(commit, path, root);
	if (!text) throw new Error(`Missing ${path} at ${commit}`);
	const manifest = JSON.parse(text) as unknown;
	if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw new Error(`Invalid ${path} at ${commit}`);
	return manifest as Record<string, unknown>;
}

function verifiedTags(projectTag: string, phpTag: string, root: string): PackagistExpectation {
	const projectVersion = versionForTag(projectTag, 'v');
	const phpVersion = versionForTag(phpTag, 'php/v');
	const commitFor = (tag: string) => {
		const ref = `refs/tags/${tag}`;
		let type = '';
		try { type = git(['cat-file', '-t', ref], root).trim(); } catch { /* report missing and lightweight tags consistently */ }
		if (type !== 'tag') throw new Error(`Expected annotated tag ${tag}`);
		const commit = git(['rev-parse', '--verify', `${ref}^{commit}`], root).trim();
		if (!sha.test(commit)) throw new Error(`Invalid tag commit for ${tag}`);
		return commit;
	};
	const projectCommit = commitFor(projectTag);
	const phpCommit = commitFor(phpTag);
	git(['merge-base', '--is-ancestor', projectCommit, 'refs/remotes/origin/main'], root);
	git(['merge-base', '--is-ancestor', phpCommit, projectCommit], root);
	if (newestComponentTag('php', projectCommit, root, true) !== phpTag) throw new Error('PHP tag is not the latest released component tag at the project release');
	const registryAtRelease = loadRegistryAt(projectCommit, root);
	const phpDefinition = registryAtRelease?.components.php;
	const coreDefinition = registryAtRelease?.components.core;
	if (phpDefinition?.registry !== 'packagist' || phpDefinition.tagPrefix !== 'php/v'
		|| phpDefinition.manifest !== 'product/yampdf/bindings/php/composer.json' || phpDefinition.versionField !== 'version'
		|| !coreDefinition?.manifest || !coreDefinition.versionField) {
		throw new Error('Release Engine registry does not declare the canonical Packagist PHP component and core');
	}
	const rootManifest = projectManifest(root, projectCommit, 'composer.json');
	const phpManifest = projectManifest(root, phpCommit, 'product/yampdf/bindings/php/composer.json');
	const releasePhpManifest = projectManifest(root, projectCommit, 'product/yampdf/bindings/php/composer.json');
	if (rootManifest.name !== packageName) throw new Error(`Root Composer manifest must declare ${packageName}`);
	if (phpManifest.name !== packageName || releasePhpManifest.name !== packageName) throw new Error(`PHP component manifest must declare ${packageName}`);
	if (hashJson(phpManifest) !== hashJson(releasePhpManifest)) throw new Error('PHP component manifest changed between its component and project tags');
	if (componentVersionAt(phpCommit, 'php', phpDefinition, root) !== phpVersion
		|| phpManifest.version !== phpVersion || releasePhpManifest.version !== phpVersion) {
		throw new Error(`PHP component manifest does not match ${phpTag} at the project release`);
	}
	const componentCoreVersion = manifestVersion(phpCommit, coreDefinition, root);
	const coreVersion = manifestVersion(projectCommit, coreDefinition, root);
	const coreRange = parseCoreRange(readFile(projectCommit, phpDefinition.manifest, root) ?? '', phpDefinition.kind);
	if (!tryParseVersion(componentCoreVersion) || !tryParseVersion(coreVersion) || !coreRange
		|| !satisfiesRange(componentCoreVersion, coreRange) || !satisfiesRange(coreVersion, coreRange)) {
		throw new Error('PHP component does not declare a compatible core version at both release tags');
	}
	return { projectTag, projectCommit, projectVersion, phpTag, phpCommit, phpVersion, coreVersion };
}

function packagistVersion(document: PackagistDocument, expected: PackagistExpectation): PackagistVersion | null {
	const pkg = document.package;
	if (pkg?.name !== packageName || normalizedRepository(pkg.repository) !== repository || !pkg.versions || typeof pkg.versions !== 'object') {
		throw new Error('Packagist package identity does not match the canonical root package');
	}
	const entries = Object.values(pkg.versions).filter((entry) => entry && typeof entry === 'object'
		&& (entry.version === expected.projectVersion || entry.version === expected.projectTag));
	if (entries.length > 1) throw new Error('Packagist response contains ambiguous entries for the project version');
	return entries[0] ?? null;
}

export function calculatePackagistEvidence(
	document: PackagistDocument,
	expected: PackagistExpectation,
	observation?: { metadataSha256: string; observedAt: string; lastModified: string | null },
): PackagistEvidence {
	if (expected.projectVersion !== versionForTag(expected.projectTag, 'v')
		|| expected.phpVersion !== versionForTag(expected.phpTag, 'php/v')
		|| !tryParseVersion(expected.coreVersion) || !sha.test(expected.projectCommit) || !sha.test(expected.phpCommit)) {
		throw new Error('Packagist evidence requires valid, exact project and PHP tag identities');
	}
	const entry = packagistVersion(document, expected);
	if (!entry) return {
		status: 'version-not-listed', package: packageName, projectTag: expected.projectTag,
		projectVersion: expected.projectVersion, phpTag: expected.phpTag, phpVersion: expected.phpVersion,
	};
	const sourceReference = entry.source?.reference;
	const distReference = entry.dist?.reference;
	const expectedDistUrl = `https://api.github.com/repos/${repository}/zipball/${expected.projectCommit}`;
	if (entry.source?.type !== 'git' || normalizedRepository(entry.source.url) !== repository
		|| sourceReference !== expected.projectCommit || entry.dist?.type !== 'zip'
		|| entry.dist.url !== expectedDistUrl || distReference !== expected.projectCommit) {
		throw new Error('Packagist source or distribution reference does not match the exact project tag commit');
	}
	if (!observation || !SHA256.test(observation.metadataSha256) || !Number.isFinite(Date.parse(observation.observedAt))
		|| (observation.lastModified !== null && !Number.isFinite(Date.parse(observation.lastModified)))) {
		throw new Error('Verified Packagist evidence requires a digest-bound metadata observation');
	}
	return {
		status: 'verified', package: packageName, repository, projectTag: expected.projectTag,
		projectCommit: expected.projectCommit, registryVersion: expected.projectVersion,
		phpTag: expected.phpTag, phpCommit: expected.phpCommit, phpVersion: expected.phpVersion, coreVersion: expected.coreVersion,
		sourceReference, distReference, metadataSha256: observation.metadataSha256, endpoint: packageUrl,
		observedAt: observation.observedAt, lastModified: observation.lastModified,
	};
}

async function publicMetadata(fetchRegistry: RegistryRead): Promise<{
	document: PackagistDocument;
	metadataSha256: string;
	observedAt: string;
	lastModified: string | null;
} | null> {
	const response = await fetchRegistry(packageUrl, { method: 'GET', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20_000) });
	if (response.status === 404) {
		await response.body?.cancel();
		return null;
	}
	if (!response.ok || !response.body) throw new Error(`Could not read Packagist metadata (HTTP ${response.status})`);
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let bytes = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			bytes += value.byteLength;
			if (bytes > maxMetadataBytes) throw new Error('Packagist metadata exceeds the bounded response size');
			chunks.push(value);
		}
	} finally {
		await reader.cancel();
	}
	const body = Buffer.concat(chunks);
	return {
		document: JSON.parse(body.toString('utf8')) as PackagistDocument,
		metadataSha256: createHash('sha256').update(body).digest('hex'),
		observedAt: new Date().toISOString(),
		lastModified: response.headers.get('last-modified'),
	};
}

export async function inspectPackagistPublication(
	projectTag: string,
	phpTag: string,
	{ root = ROOT, fetchRegistry = fetch }: { root?: string; fetchRegistry?: RegistryRead } = {},
): Promise<PackagistEvidence> {
	const expected = verifiedTags(projectTag, phpTag, root);
	const observation = await publicMetadata(fetchRegistry);
	if (!observation) return {
		status: 'not-indexed', package: packageName, projectTag, projectVersion: expected.projectVersion,
		phpTag, phpVersion: expected.phpVersion,
	};
	return calculatePackagistEvidence(observation.document, expected, observation);
}

function versionReceipt(evidence: Extract<PackagistEvidence, { status: 'verified' }>): PackagistVersionReceipt {
	return {
		registry: 'packagist', package: packageName, version: evidence.registryVersion,
		projectTag: evidence.projectTag, commit: evidence.projectCommit,
		componentTag: evidence.phpTag, componentVersion: evidence.phpVersion, componentCommit: evidence.phpCommit,
		coreVersion: evidence.coreVersion, sourceReference: evidence.sourceReference, distReference: evidence.distReference,
		metadataSha256: evidence.metadataSha256, endpoint: evidence.endpoint,
		observedAt: evidence.observedAt, lastModified: evidence.lastModified,
	};
}

interface PackagistLedger {
	published: Record<string, string>;
	components: Record<string, { releasedVersion?: string; releasedCommit?: string; publishedVersion?: string | null }>;
	publicationReceipts?: Record<string, unknown>;
}

function samePublishedIdentity(left: PackagistVersionReceipt, right: PackagistVersionReceipt): boolean {
	return left.registry === right.registry && left.package === right.package && left.version === right.version
		&& left.projectTag === right.projectTag && left.commit === right.commit && left.componentTag === right.componentTag
		&& left.componentVersion === right.componentVersion && left.componentCommit === right.componentCommit
		&& left.coreVersion === right.coreVersion && left.sourceReference === right.sourceReference
		&& left.distReference === right.distReference;
}

function updateLedger(path: string, receipt: PackagistVersionReceipt): boolean {
	const before = readFileSync(path, 'utf8');
	const ledger = JSON.parse(before) as PackagistLedger;
	const component = ledger.components?.php;
	if (!component || !ledger.published || !tryParseVersion(receipt.version) || !tryParseVersion(receipt.componentVersion)) {
		throw new Error('Release ledger does not contain a valid PHP publication target');
	}
	const oldValue = ledger.publicationReceipts?.php;
	if (!oldValue && (ledger.published.php || component.publishedVersion)) {
		throw new Error('Existing PHP published version lacks a verified Packagist receipt');
	}
	const previous = oldValue
		? verifiedPackagistPublicationReceipt(oldValue, component.publishedVersion, ledger.published.php)
		: null;
	if (oldValue && !previous) throw new Error('Existing Packagist ledger receipt is invalid; refusing to overwrite it');
	const versions = { ...(previous?.versions ?? {}) };
	const established = versions[receipt.version];
	if (established && !samePublishedIdentity(established, receipt)) {
		throw new Error(`Packagist ${receipt.version} conflicts with its existing verified source identity`);
	}
	if (!established) versions[receipt.version] = receipt;
	const selected = Object.values(versions).sort((left, right) => compareVersions(left.version, right.version)).at(-1);
	if (!selected) throw new Error('No verified Packagist version remains in the publication ledger');
	const nextReceipt: PackagistPublicationReceipt = { ...selected, versions };
	ledger.published.php = selected.componentVersion;
	component.publishedVersion = selected.componentVersion;
	ledger.publicationReceipts = { ...ledger.publicationReceipts, php: nextReceipt };
	const after = `${JSON.stringify(ledger, null, 2)}\n`;
	if (after === before) return false;
	const pending = mkdtempSync(join(dirname(path), '.record-packagist-'));
	const temporaryPath = join(pending, 'state.json');
	try {
		writeFileSync(temporaryPath, after);
		renameSync(temporaryPath, path);
	} finally {
		rmSync(pending, { recursive: true, force: true });
	}
	return true;
}

function recordReceipt(root: string, receipt: PackagistVersionReceipt): boolean {
	const lockDirectory = join(root, '.cache', 'yampdf', 'locks');
	mkdirSync(lockDirectory, { recursive: true });
	const lockPath = join(lockDirectory, 'record-packagist.lock');
	let fd: number;
	try {
		fd = openSync(lockPath, 'wx');
	} catch (error) {
		if (error instanceof Error && 'code' in error && error.code === 'EEXIST') throw new Error(`The Packagist ledger lock is held at ${lockPath}`);
		throw error;
	}
	try {
		writeFileSync(fd, `${process.pid}\n`);
		return updateLedger(join(root, 'releases/state.json'), receipt);
	} finally {
		closeSync(fd);
		rmSync(lockPath, { force: true });
	}
}

/** Record only a verified public receipt; registry requests remain read-only. */
export async function recordPackagistPublication(
	projectTag: string,
	phpTag: string,
	{ root = ROOT, fetchRegistry = fetch }: { root?: string; fetchRegistry?: RegistryRead } = {},
): Promise<PackagistEvidence> {
	const evidence = await inspectPackagistPublication(projectTag, phpTag, { root, fetchRegistry });
	if (evidence.status !== 'verified') return evidence;
	return { ...evidence, recorded: recordReceipt(root, versionReceipt(evidence)) };
}

if (import.meta.main) {
	try {
		const args = process.argv.slice(2);
		const record = args.at(-1) === '--record';
		const [projectTag, phpTag, ...extra] = record ? args.slice(0, -1) : args;
		if (!projectTag || !phpTag || extra.length) throw new Error('Usage: record-packagist.script.ts PROJECT_TAG PHP_TAG [--record]');
		const evidence = record
			? await recordPackagistPublication(projectTag, phpTag)
			: await inspectPackagistPublication(projectTag, phpTag);
		console.log(JSON.stringify(evidence, null, 2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
