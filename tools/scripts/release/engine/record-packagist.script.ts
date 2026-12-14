#!/usr/bin/env bun
import { git, newestComponentTag, readFile, ROOT } from './git.helper.ts';
import { tryParseVersion } from './version.helper.ts';

const repository = 'CartagoGit/yampdf';
const packageName = 'yampdf/yampdf';
const packageUrl = 'https://packagist.org/packages/yampdf/yampdf.json';
const sha = /^[a-f0-9]{40}$/u;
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
}

export type PackagistEvidence =
	| { status: 'not-indexed'; package: string; projectTag: string; projectVersion: string; phpTag: string; phpVersion: string }
	| { status: 'version-not-listed'; package: string; projectTag: string; projectVersion: string; phpTag: string; phpVersion: string }
	| { status: 'verified'; package: string; repository: string; projectTag: string; projectCommit: string; registryVersion: string; phpTag: string; phpCommit: string; phpVersion: string; sourceReference: string; distReference: string };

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
	const rootManifest = projectManifest(root, projectCommit, 'composer.json');
	const phpManifest = projectManifest(root, phpCommit, 'product/yampdf/bindings/php/composer.json');
	const releasePhpManifest = projectManifest(root, projectCommit, 'product/yampdf/bindings/php/composer.json');
	if (rootManifest.name !== packageName) throw new Error(`Root Composer manifest must declare ${packageName}`);
	if (phpManifest.name !== packageName || releasePhpManifest.name !== packageName) throw new Error(`PHP component manifest must declare ${packageName}`);
	if (phpManifest.version !== phpVersion || releasePhpManifest.version !== phpVersion) throw new Error(`PHP component manifest does not match ${phpTag} at the project release`);
	return { projectTag, projectCommit, projectVersion, phpTag, phpCommit, phpVersion };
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

export function calculatePackagistEvidence(document: PackagistDocument, expected: PackagistExpectation): PackagistEvidence {
	if (expected.projectVersion !== versionForTag(expected.projectTag, 'v')
		|| expected.phpVersion !== versionForTag(expected.phpTag, 'php/v')
		|| !sha.test(expected.projectCommit) || !sha.test(expected.phpCommit)) {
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
	return {
		status: 'verified', package: packageName, repository, projectTag: expected.projectTag,
		projectCommit: expected.projectCommit, registryVersion: expected.projectVersion,
		phpTag: expected.phpTag, phpCommit: expected.phpCommit, phpVersion: expected.phpVersion,
		sourceReference, distReference,
	};
}

async function publicMetadata(fetchRegistry: RegistryRead): Promise<PackagistDocument | null> {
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
	return JSON.parse(Buffer.concat(chunks).toString('utf8')) as PackagistDocument;
}

export async function inspectPackagistPublication(
	projectTag: string,
	phpTag: string,
	{ root = ROOT, fetchRegistry = fetch }: { root?: string; fetchRegistry?: RegistryRead } = {},
): Promise<PackagistEvidence> {
	const expected = verifiedTags(projectTag, phpTag, root);
	const metadata = await publicMetadata(fetchRegistry);
	if (!metadata) return {
		status: 'not-indexed', package: packageName, projectTag, projectVersion: expected.projectVersion,
		phpTag, phpVersion: expected.phpVersion,
	};
	return calculatePackagistEvidence(metadata, expected);
}

if (import.meta.main) {
	try {
		const [projectTag, phpTag, ...extra] = process.argv.slice(2);
		if (!projectTag || !phpTag || extra.length) throw new Error('Usage: record-packagist.script.ts PROJECT_TAG PHP_TAG');
		const evidence = await inspectPackagistPublication(projectTag, phpTag);
		console.log(JSON.stringify(evidence, null, 2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
