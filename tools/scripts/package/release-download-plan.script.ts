import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import catalog from '../../../releases/components.json';
import distribution from '../../../releases/distribution.json';
import state from '../../../releases/state.json';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { CANONICAL_RELEASE_REPOSITORY } from '../../../libs/package-downloads/downloads.registry.ts';
import { releaseAssetChecksum, releaseAssetLimit } from './release-asset-plan.service.ts';
import { planRegistryReleaseAssets } from './registry-candidate.script.ts';

const usage = 'Usage: bun tools/scripts/package/release-download-plan.script.ts --component=<id> --candidate=<verified-candidate-directory>\n'
	+ 'Plans checksum and provenance companions for the exact release recorded in releases/state.json. Offline only; it never uploads assets.';

type Component = keyof typeof distribution.candidateFormats;
interface Provenance {
	readonly schemaVersion: 1;
	readonly component: string;
	readonly tag: string;
	readonly pullRequest: number;
	readonly commit: string;
	readonly version: string;
	readonly certifiedCandidate: string;
}

function parseProvenance(value: unknown): Provenance {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Invalid candidate provenance');
	const item = value as Record<string, unknown>;
	if (item.schemaVersion !== 1 || typeof item.component !== 'string' || typeof item.tag !== 'string'
		|| typeof item.commit !== 'string' || typeof item.version !== 'string'
		|| typeof item.certifiedCandidate !== 'string' || !Number.isSafeInteger(item.pullRequest) || Number(item.pullRequest) < 1) {
		throw new Error('Invalid candidate provenance identity');
	}
	return {
		schemaVersion: 1,
		component: item.component,
		tag: item.tag,
		pullRequest: Number(item.pullRequest),
		commit: item.commit,
		version: item.version,
		certifiedCandidate: item.certifiedCandidate,
	};
}

function digest(content: string): string {
	return createHash('sha256').update(content).digest('hex');
}

export function resolveReleaseRegistry(component: Component) {
	const definition = catalog.components[component];
	const plannedRegistry = (distribution.candidateFormats[component] as { plannedRegistry?: string }).plannedRegistry;
	const registry = definition.registry ?? plannedRegistry;
	if (!registry) throw new Error(`Component ${component} has no declared registry`);
	return { registry, planned: definition.registry === null };
}

export function verifyLocalComponentRelease(tag: string, commit: string, root = ROOT): void {
	const ref = `refs/tags/${tag}`;
	let type: string;
	try {
		type = git(['cat-file', '-t', ref], root).trim();
	} catch {
		throw new Error(`Current checkout does not contain annotated component tag ${tag}`);
	}
	if (type !== 'tag') throw new Error(`Component release tag ${tag} must be annotated`);
	if (git(['rev-parse', '--verify', `${ref}^{commit}`], root).trim() !== commit) {
		throw new Error(`Component tag ${tag} does not resolve to the recorded release commit`);
	}
	try {
		git(['merge-base', '--is-ancestor', commit, 'HEAD'], root);
	} catch {
		throw new Error(`Recorded component release commit ${commit} is not in the current checkout`);
	}
}

export function assertReleaseAssetCount(count: number, limit = releaseAssetLimit): void {
	if (!Number.isSafeInteger(count) || count < 0 || count > limit) {
		throw new Error(`GitHub Releases allow at most ${limit} assets per release`);
	}
}

export async function planReleaseDownloads(componentValue: string, candidateDirectory: string, root = ROOT) {
	if (!Object.hasOwn(distribution.candidateFormats, componentValue)) throw new Error(`Unknown release component: ${componentValue}`);
	const component = componentValue as Component;
	const definition = catalog.components[component];
	const identity = state.components[component];
	const registry = resolveReleaseRegistry(component);
	if (!identity?.releasedVersion || !identity.releasedCommit) {
		throw new Error(`Component ${component} has no released registry package`);
	}
	const provenance = parseProvenance(JSON.parse(await readFile(join(candidateDirectory, 'provenance.json'), 'utf8')));
	const tag = `${definition.tagPrefix}${identity.releasedVersion}`;
	verifyLocalComponentRelease(tag, identity.releasedCommit, root);
	if (provenance.component !== component || provenance.version !== identity.releasedVersion
		|| provenance.commit !== identity.releasedCommit || provenance.tag !== tag) {
		throw new Error('Candidate provenance does not match the recorded component release');
	}
	const verified = await planRegistryReleaseAssets(candidateDirectory, {
		component, version: identity.releasedVersion, commit: identity.releasedCommit,
		tag, promotion: provenance.pullRequest,
	});
	const archives = verified.assets.filter((asset) => asset.kind === 'archive');
	const provenanceName = `yampdf-${component}-${identity.releasedVersion}-provenance.json`;
	const provenanceText = `${JSON.stringify({
		schemaVersion: 1,
		component,
		version: identity.releasedVersion,
		registry: registry.registry,
		plannedRegistry: registry.planned,
		registryStatus: identity.publishedVersion === identity.releasedVersion ? 'published' : 'candidate-unpublished',
		componentTag: tag,
		commit: identity.releasedCommit,
		certifiedCandidate: verified.certifiedCandidate,
		promotionPullRequest: provenance.pullRequest,
		archives: archives.map(({ name, bytes, sha256 }) => ({ name, bytes, sha256 })),
	}, null, 2)}\n`;
	const provenanceBytes = Buffer.byteLength(provenanceText);
	const provenanceDigest = digest(provenanceText);
	const provenanceChecksum = releaseAssetChecksum(provenanceName, provenanceDigest);
	const assets = [
		...verified.assets.map((asset) => asset.kind === 'archive' ? { ...asset, source: asset.name } : asset),
		{ kind: 'provenance' as const, name: provenanceName, bytes: provenanceBytes, text: provenanceText, sha256: provenanceDigest },
		{ kind: 'checksum' as const, ...provenanceChecksum },
	];
	const names = new Set<string>();
	for (const asset of assets) {
		const key = asset.name.toLocaleLowerCase('en-US');
		if (names.has(key)) throw new Error(`Conflicting release asset name: ${asset.name}`);
		names.add(key);
	}
	assertReleaseAssetCount(assets.length);
	return {
		action: 'offline-release-download-plan' as const,
		status: 'awaiting-owner-authorized-release-upload' as const,
		repository: CANONICAL_RELEASE_REPOSITORY,
		component,
		componentTag: tag,
		componentCommit: identity.releasedCommit,
		promotionPullRequest: provenance.pullRequest,
		registryReleaseReference: {
			registry: registry.registry,
			planned: registry.planned,
			component,
			version: identity.releasedVersion,
			status: identity.publishedVersion === identity.releasedVersion ? 'published' as const : 'candidate-unpublished' as const,
		},
		certifiedCandidate: verified.certifiedCandidate,
		assetCount: assets.length,
		assets,
	};
}

async function main(): Promise<void> {
	const { values, positionals } = parseArgs({
		args: process.argv.slice(2), allowPositionals: true,
		options: { component: { type: 'string' }, candidate: { type: 'string' }, help: { type: 'boolean' } },
	});
	if (values.help) {
		console.log(usage);
		return;
	}
	if (positionals.length !== 0 || !values.component || !values.candidate) throw new Error(usage);
	console.log(JSON.stringify(await planReleaseDownloads(values.component, values.candidate), null, 2));
}

if (import.meta.main) {
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
}
