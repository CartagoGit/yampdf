#!/usr/bin/env bun
// Anonymous observation only. This command never publishes or updates a ledger.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { git, readFile as revisionFile, ROOT } from './git.helper.ts';
import { composerAliasQualificationAt } from './composer-alias-qualification.service.ts';
import { composerTagAt, loadRegistryAt } from './registry.helper.ts';
import { implementationHash, packageHash } from './fingerprint.service.ts';
import { adoptedCoreVersionAtRelease, phpWorkerAdoptionAt } from './php-worker-adoption.service.ts';
import { parseCoreRange, satisfiesRange } from './compatibility.service.ts';
import { tryParseVersion } from './version.helper.ts';
import { originProjectTagDefersRegistryAliases, projectTagDefersRegistryAliases } from './release-registry-scope.service.ts';

export const PACKAGIST_ENDPOINT = 'https://packagist.org/packages/yampdf/yampdf.json';
import { COMPOSER_METADATA, ComposerMetadataError, MAX_METADATA_BYTES, normalizedPhpVersion, readComposerMetadata } from './composer-metadata.service.ts';
export { MAX_METADATA_BYTES, normalizedPhpVersion } from './composer-metadata.service.ts';
const MAX_VERSIONS = 10_000;
const CACHE_SECONDS = 12 * 60 * 60;
const COMMIT = /^[a-f0-9]{40}$/;
const PACKAGE = 'yampdf/yampdf';

function object(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected metadata object');
	return value as Record<string, unknown>;
}
function jsonAt(commit: string, path: string, root: string): Record<string, unknown> {
	const raw = revisionFile(commit, path, root);
	if (!raw) throw new Error(`Missing tagged ${path}`);
	return object(JSON.parse(raw));
}
function annotated(tag: string, root: string): string {
	if (git(['cat-file', '-t', `refs/tags/${tag}`], root).trim() !== 'tag') throw new Error(`Expected annotated tag ${tag}`);
	const commit = git(['rev-parse', '--verify', `refs/tags/${tag}^{commit}`], root).trim();
	if (!COMMIT.test(commit)) throw new Error('Invalid tagged commit');
	git(['merge-base', '--is-ancestor', commit, 'refs/remotes/origin/main'], root);
	return commit;
}
export class DeferredComposerAliasError extends Error {}

export interface PackagistExpectation {
	projectTag: string;
	projectCommit: string;
	componentProjectTag: string;
	phpTag: string;
	composerTag: string;
	phpVersion: string;
	phpCommit: string;
	coreVersion: string;
	workerReleaseTag: string;
	workerRevision: string;
}
export function packagistExpectation(projectTag: string, root = ROOT): PackagistExpectation {
	if (!projectTag.startsWith('v') || !tryParseVersion(projectTag.slice(1))) throw new Error('Expected exact project release tag');
	const projectCommit = annotated(projectTag, root);
	if (jsonAt(projectCommit, 'package.json', root).version !== projectTag.slice(1)) throw new Error('Project tag disagrees with source version');
	const definition = loadRegistryAt(projectCommit, root)?.components.php;
	if (!definition?.composerVersionAlias || definition.tagPrefix !== 'php/v' || !definition.manifest) {
		throw new Error('Legacy project tags do not establish an independent Composer release');
	}
	const manifest = jsonAt(projectCommit, definition.manifest, root);
	const phpVersion = manifest.version;
	if (typeof phpVersion !== 'string') throw new Error('Missing PHP component version');
	normalizedPhpVersion(phpVersion);
	const phpTag = `php/v${phpVersion}`;
	const phpCommit = annotated(phpTag, root);
	git(['merge-base', '--is-ancestor', phpCommit, projectCommit], root);
	const baseline = loadRegistryAt(phpCommit, root)?.components.php;
	if (!baseline?.composerVersionAlias) throw new Error('PHP component baseline lacks the verified root adapter');
	const qualification = composerAliasQualificationAt(baseline, phpVersion, phpCommit, root);
	const ledger = JSON.parse(revisionFile(phpCommit, 'releases/state.json', root) ?? '{}');
	const recorded = ledger.components?.php;
	const recordedQualified = recorded?.releasedVersion === phpVersion && recorded.composerAlias?.status === 'qualified';
	const aliasExists = Boolean(git(['tag', '--list', phpVersion], root).trim());
	if (!aliasExists) {
		const componentVersion = jsonAt(phpCommit, 'package.json', root).version;
		if (typeof componentVersion === 'string' && tryParseVersion(componentVersion)
			&& projectTagDefersRegistryAliases(`v${componentVersion}`, phpCommit, root)
			&& originProjectTagDefersRegistryAliases(`v${componentVersion}`, phpCommit, root)) {
			throw new DeferredComposerAliasError('Numeric PHP alias is deferred by the component release npm-only scope');
		}
		if (qualification.status === 'deferred' && !recordedQualified) {
			throw new DeferredComposerAliasError(`Numeric PHP alias is deferred: ${qualification.reason}`);
		}
		throw new Error('Missing numeric PHP alias for a qualified or historical component release');
	}
	if (qualification.status === 'deferred') throw new Error('Numeric PHP alias exists without its exact default-render qualification');
	if (annotated(phpVersion, root) !== phpCommit) throw new Error('Composer alias and PHP tag must name the same commit');
	if (composerTagAt(baseline, phpVersion, phpCommit, root) !== phpVersion) throw new Error('PHP component baseline lacks the verified root adapter');
	const rootAdapter = jsonAt(projectCommit, 'composer.json', root);
	const baselineAdapter = jsonAt(phpCommit, 'composer.json', root);
	// This is an existing carried package, not a new tag candidate at the later project commit.
	if (rootAdapter.version !== phpVersion || rootAdapter.name !== baselineAdapter.name
		|| !isDeepStrictEqual(rootAdapter.autoload, baselineAdapter.autoload)
		|| implementationHash(projectCommit, definition, root, 'php') !== implementationHash(phpCommit, baseline, root, 'php')
		|| packageHash(projectCommit, definition, root, 'php') !== packageHash(phpCommit, baseline, root, 'php')) {
		throw new Error('Carried PHP production identity changed without a component release');
	}
	const coreVersion = adoptedCoreVersionAtRelease('php', baseline, phpCommit, root);
	const worker = phpWorkerAdoptionAt(phpCommit, root);
	const contextualWorker = phpWorkerAdoptionAt(projectCommit, root);
	const range = parseCoreRange(revisionFile(phpCommit, baseline.manifest!, root) ?? '', 'php');
	if (!coreVersion || !worker || !range || !satisfiesRange(coreVersion, range)
		|| adoptedCoreVersionAtRelease('php', definition, projectCommit, root) !== coreVersion
		|| JSON.stringify(worker) !== JSON.stringify(contextualWorker)) throw new Error('PHP worker adoption is not consistent across source identities');
	for (const commit of [phpCommit, projectCommit]) {
		const compatibility = object(jsonAt(commit, 'releases/compatibility.json', root).components);
		const php = object(compatibility.php);
		if (php.version !== phpVersion || php.coreVersion !== coreVersion) throw new Error('Tagged PHP compatibility disagrees with its admitted worker');
	}
	const componentVersion = jsonAt(phpCommit, 'package.json', root).version;
	if (typeof componentVersion !== 'string' || !tryParseVersion(componentVersion)) throw new Error('Missing component-release project identity');
	const componentProjectTag = `v${componentVersion}`;
	if (annotated(componentProjectTag, root) !== phpCommit) throw new Error('PHP component release is not an exact certified project release');
	return { projectTag, projectCommit, componentProjectTag, phpTag, composerTag: phpVersion, phpVersion, phpCommit, coreVersion, workerReleaseTag: worker.releaseTag, workerRevision: worker.revision };
}

export interface ObservedVersion {
	version: string;
	normalized: string;
	sourceReference: string | null;
	distReference: string | null;
}
export interface PackagistObservation {
	schemaVersion: 1;
	kind: 'packagist-read-only-observation' | 'composer-p2-read-only-observation';
	endpoint: typeof PACKAGIST_ENDPOINT | typeof COMPOSER_METADATA;
	package: typeof PACKAGE;
	observedAt: string;
	bodySha256: string;
	status: 'observed' | 'verified' | 'alias-not-indexed' | 'not-indexed' | 'unavailable' | 'malformed' | 'conflict' | 'stale';
	cacheAgeSeconds: number | null;
	versions: ObservedVersion[];
	publication: PackagistExpectation | null;
	diagnostic?: string;
	releaseEvidence?: { projectTag: string; status: 'admitted' | 'deferred' | 'missing-proof'; reason?: string };
}
function canonicalRepository(value: unknown): boolean {
	return typeof value === 'string' && /^(?:https:\/\/github\.com\/|git@github\.com:)(?:CartagoGit\/yampdf)(?:\.git)?\/?$/i.test(value);
}
export function reconcilePackagist(body: Uint8Array, status: number, headers: Headers, expected: PackagistExpectation | null, observedAt = new Date().toISOString()): PackagistObservation {
	if (!Number.isFinite(Date.parse(observedAt))) throw new Error('Invalid observation timestamp');
	const observation: PackagistObservation = {
		schemaVersion: 1, kind: 'packagist-read-only-observation', endpoint: PACKAGIST_ENDPOINT,
		package: PACKAGE, observedAt, bodySha256: createHash('sha256').update(body).digest('hex'),
		status: 'unavailable', cacheAgeSeconds: null, versions: [], publication: null,
	};
	if (body.byteLength > MAX_METADATA_BYTES) return { ...observation, status: 'malformed', diagnostic: 'Metadata exceeds bound' };
	if (status === 404) return { ...observation, status: 'not-indexed' };
	if (status !== 200) return observation;
	try {
		const document = object(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)));
		const pkg = object(document.package);
		if (pkg.name !== PACKAGE || !canonicalRepository(pkg.repository)) return { ...observation, status: 'conflict', diagnostic: 'Canonical package identity mismatch' };
		const versions = object(pkg.versions);
		const entries = Object.values(versions);
		if (entries.length > MAX_VERSIONS) throw new Error('Too many package versions');
		const matching: Record<string, unknown>[] = [];
		for (const item of entries) {
			const entry = object(item);
			if (typeof entry.version !== 'string' || typeof entry.version_normalized !== 'string') throw new Error('Missing provider version identity');
			if (entry.version.startsWith('dev-') || entry.version_normalized.endsWith('-dev')) continue;
			if (!/^\d+\.\d+\.\d+\.\d+(?:-(?:alpha|beta|RC|patch)\d*(?:\.\d+)*)?$/.test(entry.version_normalized)) throw new Error('Invalid provider-normalized stable version');
			const source = object(entry.source);
			const dist = object(entry.dist);
			const sourceReference = typeof source.reference === 'string' && COMMIT.test(source.reference) ? source.reference : null;
			const distReference = typeof dist.reference === 'string' && COMMIT.test(dist.reference) ? dist.reference : null;
			observation.versions.push({ version: entry.version, normalized: entry.version_normalized, sourceReference, distReference });
			if (expected && entry.version_normalized === normalizedPhpVersion(expected.phpVersion)) matching.push(entry);
		}
		observation.versions.sort((a, b) => a.normalized.localeCompare(b.normalized) || a.version.localeCompare(b.version));
		const age = headers.get('age');
		if (age !== null && !/^\d+$/.test(age)) throw new Error('Invalid cache age');
		const date = headers.get('date');
		const dateAge = date ? (Date.parse(observedAt) - Date.parse(date)) / 1000 : 0;
		if (!Number.isFinite(dateAge) || dateAge < -300) throw new Error('Invalid server observation time');
		observation.cacheAgeSeconds = Math.max(age === null ? 0 : Number(age), dateAge, 0);
		if (observation.cacheAgeSeconds > CACHE_SECONDS) return { ...observation, status: 'stale' };
		if (!expected) return { ...observation, status: 'observed' };
		if (matching.length === 0) return { ...observation, status: 'alias-not-indexed' };
		if (matching.length !== 1) return { ...observation, status: 'conflict', diagnostic: 'Ambiguous normalized alias' };
		const entry = matching[0]!;
		const source = object(entry.source), dist = object(entry.dist);
		if ((entry.version !== expected.phpVersion && entry.version !== `v${expected.phpVersion}`)
			|| entry.name !== PACKAGE || source.type !== 'git' || !canonicalRepository(source.url)
			|| source.reference !== expected.phpCommit || dist.type !== 'zip' || dist.reference !== expected.phpCommit
			|| dist.url !== `https://api.github.com/repos/CartagoGit/yampdf/zipball/${expected.phpCommit}`) {
			return { ...observation, status: 'conflict', diagnostic: 'Exact PHP alias reference mismatch' };
		}
		return { ...observation, status: 'verified', publication: expected };
	} catch {
		return { ...observation, status: 'malformed', diagnostic: 'Invalid bounded package metadata' };
	}
}

/** Fixed anonymous GET: never reads a receipt's URL, follows redirects or sends credentials. */
export type RegistryRead = (url: string, options: RequestInit) => Promise<Response>;
export async function observePackagist(expected: PackagistExpectation | null, read: RegistryRead = fetch): Promise<PackagistObservation> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 30_000);
	timer.unref?.();
	try {
		const response = await read(PACKAGIST_ENDPOINT, { method: 'GET', redirect: 'error', credentials: 'omit', signal: controller.signal,
			headers: { accept: 'application/json', 'user-agent': 'YamPdf-read-only-reconciler/1' } });
		if (response.url && response.url !== PACKAGIST_ENDPOINT) throw new Error('Unexpected observation endpoint');
		const chunks: Uint8Array[] = [];
		let length = 0;
		const reader = response.body?.getReader();
		try {
			if (reader) for (;;) {
				const chunk = await reader.read();
				if (chunk.done) break;
				length += chunk.value.byteLength;
				if (length > MAX_METADATA_BYTES) throw new Error('Metadata exceeds bound');
				if (chunks.length >= 4096) throw new Error('Too many response chunks');
				chunks.push(chunk.value);
			}
		} finally { await reader?.cancel().catch(() => undefined); }
		return reconcilePackagist(Buffer.concat(chunks), response.status, response.headers, expected);
	} catch {
		return { ...reconcilePackagist(new Uint8Array(), 503, new Headers(), expected), diagnostic: 'Official observation unavailable' };
	} finally { clearTimeout(timer); }
}

export async function observePackagistRelease(projectTag: string, root = ROOT, read: RegistryRead = fetch): Promise<PackagistObservation> {
	let expected: PackagistExpectation | null = null;
	let evidence: NonNullable<PackagistObservation['releaseEvidence']>;
	try {
		expected = packagistExpectation(projectTag, root);
		evidence = { projectTag, status: 'admitted' };
	} catch (error) {
		evidence = { projectTag, status: error instanceof DeferredComposerAliasError ? 'deferred' : 'missing-proof', reason: String(error).slice(0, 512) };
	}
	const base: PackagistObservation = {
		schemaVersion: 1, kind: 'composer-p2-read-only-observation', endpoint: COMPOSER_METADATA,
		package: PACKAGE, observedAt: new Date().toISOString(), bodySha256: createHash('sha256').update('').digest('hex'),
		status: 'unavailable', cacheAgeSeconds: null, versions: [], publication: null, releaseEvidence: evidence,
	};
	try {
		const metadata = await readComposerMetadata(read);
		const versions = [...metadata.versions.values()].sort((a, b) => a.normalized.localeCompare(b.normalized));
		const current = { ...base, bodySha256: metadata.bodySha256, cacheAgeSeconds: metadata.cacheAgeSeconds, versions };
		if (!expected) return { ...current, status: 'observed' };
		const alias = metadata.versions.get(normalizedPhpVersion(expected.phpVersion));
		if (!alias) return { ...current, status: 'alias-not-indexed' };
		if (alias.version !== expected.phpVersion || alias.sourceReference !== expected.phpCommit || alias.distReference !== expected.phpCommit) {
			return { ...current, status: 'conflict', diagnostic: 'Exact PHP alias reference mismatch' };
		}
		return { ...current, status: 'verified', publication: expected };
	} catch (error) {
		return { ...base, status: error instanceof ComposerMetadataError ? error.status : 'unavailable', diagnostic: 'Current Composer observation failed closed' };
	}
}


if (import.meta.main) {
	try {
		const flags = new Map(process.argv.slice(2).map(argument => {
			const [key, ...value] = argument.split('=');
			return [key!, value.join('=')];
		}));
		if (!flags.has('--live') || flags.get('--live') !== '' || flags.has('--inventory') === flags.has('--tag') || [...flags.keys()].some(key => !['--live', '--tag', '--inventory', '--output'].includes(key))) throw new Error('Use --live with --tag=vVERSION or --inventory; all operations are read-only');
		const observation = flags.has('--inventory')
			? await observePackagist(null)
			: await observePackagistRelease(flags.get('--tag') ?? '');
		const text = `${JSON.stringify(observation, null, 2)}\n`;
		if (flags.has('--output')) writeFileSync(resolve(flags.get('--output')!), text, { flag: 'wx', mode: 0o600 });
		console.log(text);
		if (observation.releaseEvidence?.status === 'missing-proof' || ['conflict', 'malformed', 'stale', 'unavailable'].includes(observation.status)) process.exitCode = 1;
	} catch (error) { console.error(String(error)); process.exitCode = 1; }
}
