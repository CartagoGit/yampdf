/** Read-only release inventory. Public availability and fresh consumer certification are different evidence. */
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { loadPackageManifests, resolvePackageDistributions, type DistributionInputs } from '../../../libs/package-downloads/downloads.registry.ts';
import { git, readFile, resolveRevision, ROOT, tagRevision } from '../release/engine/git.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';

const usage = 'Usage: bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION';
const commitPattern = /^[a-f0-9]{40}$/u;
const componentIdPattern = /^[a-z][a-z0-9-]*$/u;

type TaggedCompatibility = NonNullable<DistributionInputs['compatibility']> & { abiVersion: number };
interface ReleaseIdentity { tag: string; commit: string }
interface MatrixLane {
	id: string;
	version: string;
	registry: string;
	packageName: string | null;
	registryUrl: string | null;
	componentTag: string;
	componentCommit: string;
	availability: 'verified-publication' | 'pending-publication' | 'pending-native-distribution';
	installation: { url: string; command: string } | null;
	recordedReceiptSha256: string | null;
	consumerCertification: 'pending';
}

function versionFromProjectTag(tag: string): string {
	if (!tag.startsWith('v') || !tryParseVersion(tag.slice(1))) throw new Error('Expected canonical project version tag');
	return tag.slice(1);
}

function readTaggedJson<T>(revision: string, path: string, root: string): T {
	const content = readFile(revision, path, root);
	if (content === null) throw new Error(`Tagged release is missing ${path}`);
	return JSON.parse(content) as T;
}

function resolveAnnotatedTag(tag: string, ancestorOf: string, root: string): string {
	const ref = `refs/tags/${tag}`;
	if (!/^[\w./-]+$/u.test(tag) || git(['cat-file', '-t', ref], root).trim() !== 'tag') {
		throw new Error(`Expected annotated release tag ${tag}`);
	}
	const revision = tagRevision(ref, root);
	if (!commitPattern.test(revision)) throw new Error(`Invalid commit for ${tag}`);
	git(['merge-base', '--is-ancestor', revision, ancestorOf], root);
	return revision;
}

export function planPublicDistribution(tag: string, root = ROOT) {
	const version = versionFromProjectTag(tag);
	const release: ReleaseIdentity = { tag, commit: resolveAnnotatedTag(tag, 'refs/remotes/origin/main', root) };
	const ledgerCommit = resolveRevision('HEAD', root);
	const state = readTaggedJson<DistributionInputs['state']>(ledgerCommit, 'releases/state.json', root);
	if (state.lastRelease.tag !== tag || state.lastRelease.revision !== release.commit) {
		throw new Error('Matrix targets the latest recorded project release and its exact tag commit');
	}
	const project = readTaggedJson<{ version: string }>(release.commit, 'package.json', root);
	if (project.version !== version) throw new Error('Tagged project manifest version differs from release tag');
	const components = readTaggedJson<DistributionInputs['components']>(release.commit, 'releases/components.json', root);
	const distribution = readTaggedJson<DistributionInputs['distribution']>(release.commit, 'releases/distribution.json', root);
	const compatibility = readTaggedJson<TaggedCompatibility>(release.commit, 'releases/compatibility.json', root);
	const manifest = (path: string): string => {
		const content = readFile(release.commit, path, root);
		if (content === null) throw new Error(`Tagged release is missing package manifest ${path}`);
		return content;
	};
	const manifests = loadPackageManifests(root, components, distribution, manifest);
	const projected = resolvePackageDistributions(root, { components, distribution, compatibility, state, manifests });
	const lanes: MatrixLane[] = [];
	for (const [id, definition] of Object.entries(components.components)) {
		if (!definition.publishable || definition.registry === null) continue;
		if (!componentIdPattern.test(id)) throw new Error(`Invalid release component ID ${id}`);
		const row = projected.find(entry => entry.identity.componentId === id);
		const released = state.components[id as keyof typeof state.components];
		const carried = compatibility.components[id]?.version;
		if (!row?.configuredRegistry || !row.identity.packageName || !row.identity.registryUrl || !carried
			|| !tryParseVersion(carried) || released?.releasedVersion !== carried || row.carriedVersion !== carried) {
			throw new Error(`Tagged and recorded package identity differs for ${id}`);
		}
		const componentTag = `${definition.tagPrefix}${carried}`;
		const componentCommit = resolveAnnotatedTag(componentTag, release.commit, root);
		if (componentCommit !== released.releasedCommit) throw new Error(`Recorded component commit differs from ${componentTag}`);
		const receipt = state.publicationReceipts?.[id as keyof typeof state.publicationReceipts];
		const publicInstall = row.installation.kind === 'published' && row.installation.version === carried
			&& row.verifiedPublishedVersion === carried && receipt?.version === carried && receipt.commit === componentCommit
			? { url: row.installation.url, command: row.installation.command }
			: null;
		lanes.push({ id, version: carried, registry: row.configuredRegistry, packageName: row.identity.packageName,
			registryUrl: row.identity.registryUrl, componentTag, componentCommit,
			availability: publicInstall ? 'verified-publication' : 'pending-publication', installation: publicInstall,
			recordedReceiptSha256: publicInstall ? createHash('sha256').update(JSON.stringify(receipt)).digest('hex') : null,
			consumerCertification: 'pending' });
	}
	const support = readTaggedJson<{ bindings: { id: string; registry: string }[] }>(release.commit, 'docs/planning/support-matrix.json', root);
	const nativeBindings = support.bindings.filter(binding => binding.registry === 'native-archive');
	if (nativeBindings.length) {
		const core = lanes.find(lane => lane.id === 'core');
		if (!core || !Number.isSafeInteger(compatibility.abiVersion) || compatibility.abiVersion < 0) {
			throw new Error('Native distribution must identify a released core and ABI');
		}
		for (const binding of nativeBindings) {
			if (!componentIdPattern.test(binding.id) || lanes.some(lane => lane.id === binding.id)) throw new Error('Conflicting native binding identity');
			lanes.push({ id: binding.id, version: core.version, registry: binding.registry, packageName: null, registryUrl: null,
				componentTag: core.componentTag, componentCommit: core.componentCommit, availability: 'pending-native-distribution',
				installation: null, recordedReceiptSha256: null, consumerCertification: 'pending' });
		}
	}
	if (!lanes.length) throw new Error('No public distribution channels declared by the tagged release');
	return { schemaVersion: 1, kind: 'public-distribution-plan', release: { ...release, version, abiVersion: compatibility.abiVersion },
		ledgerCommit, complete: false, lanes } as const;
}

if (import.meta.main) {
	try {
		const { values, positionals } = parseArgs({ options: { tag: { type: 'string' }, help: { type: 'boolean' } } });
		if (values.help && !values.tag && !positionals.length) console.log(usage);
		else {
			if (values.help || !values.tag || positionals.length) throw new Error(usage);
			console.log(JSON.stringify(planPublicDistribution(values.tag), null, 2));
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : usage);
		process.exitCode = 1;
	}
}
