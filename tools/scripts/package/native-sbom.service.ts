import { lockedNativeBuildInventory, nativeBuildDependencyIds, type LockedCargoGraph } from './native-notices.service.ts';

export const NATIVE_CORE_SBOM_FILE = 'native-core.cdx.json';
const SCHEMA = 'http://cyclonedx.org/schema/bom-1.6.schema.json';
const SHA256 = /^[a-f0-9]{64}$/u;

interface NativeCoreIdentity {
	readonly version: string;
	readonly target: string;
	readonly librarySha256: string;
}

const cargoPurl = (name: string, version: string) => `pkg:cargo/${encodeURIComponent(name)}@${encodeURIComponent(version)}`;
const cargoArchiveUrl = (name: string, version: string) => `https://static.crates.io/crates/${name}/${name}-${version}.crate`;

interface CargoSbomComponent {
	readonly 'bom-ref': string;
	readonly purl: string;
	readonly name: string;
	readonly version: string;
	readonly externalReferences: { type: string; url: string; hashes: { alg: string; content: string }[] }[];
}

export function nativeCoreSbom(manifest: string, graph: LockedCargoGraph, identity: NativeCoreIdentity) {
	const root = graph.packages.find(({ id }) => id === graph.resolve.root);
	if (root?.name !== 'yampdf' || root.version !== identity.version || !SHA256.test(identity.librarySha256)) {
		throw new Error('Cargo graph and native core SBOM subject do not match');
	}
	const inventory = lockedNativeBuildInventory(manifest, graph);
	const components = inventory.map(({ name, version, license, sha256 }) => {
		const purl = cargoPurl(name, version);
		return {
			type: 'library', 'bom-ref': purl, name, version, purl,
			...(license ? { licenses: [{ expression: license }] } : {}),
			externalReferences: [{ type: 'distribution',
				url: cargoArchiveUrl(name, version),
				hashes: [{ alg: 'SHA-256', content: sha256 }] }],
		};
	}).sort((left, right) => left.purl.localeCompare(right.purl, 'en'));
	const rootRef = cargoPurl(root.name, root.version);
	const refs = new Map([[root.id, rootRef], ...inventory.map(({ id, name, version }) => [id, cargoPurl(name, version)] as const)]);
	const edges = new Map(graph.resolve.nodes.map(({ id, deps }) => [id, nativeBuildDependencyIds(deps)]));
	const dependencies = [...refs].map(([id, ref]) => {
		const outgoing = edges.get(id);
		if (!outgoing) throw new Error(`Cargo graph has no dependency node for ${ref}`);
		const dependsOn = outgoing.map((dependency) => {
			const resolved = refs.get(dependency);
			if (!resolved) throw new Error(`Cargo graph has no package identity for a dependency of ${ref}`);
			return resolved;
		});
		return { ref, dependsOn: [...new Set(dependsOn)].sort() };
	}).sort((left, right) => left.ref.localeCompare(right.ref, 'en'));

	return {
		$schema: SCHEMA, bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
		metadata: {
			component: {
				type: 'library', 'bom-ref': rootRef, name: 'yampdf', version: root.version, purl: rootRef,
				hashes: [{ alg: 'SHA-256', content: identity.librarySha256 }],
				...(root.license ? { licenses: [{ expression: root.license }] } : {}),
				properties: [
					{ name: 'yampdf:native:file', value: 'libyampdf.so' },
					{ name: 'yampdf:native:cargo-target', value: identity.target },
					{ name: 'yampdf:native:inventory-scope', value: 'Cargo normal and build dependencies' },
				],
			},
		},
		components, dependencies,
	};
}

export function verifyNativeCoreSbom(raw: string, identity: NativeCoreIdentity): number {
	const document = JSON.parse(raw);
	const subject = document?.metadata?.component;
	const ref = cargoPurl('yampdf', identity.version);
	if (document?.$schema !== SCHEMA || document.bomFormat !== 'CycloneDX' || document.specVersion !== '1.6'
		|| subject?.type !== 'library' || subject.name !== 'yampdf' || subject.version !== identity.version
		|| subject['bom-ref'] !== ref || subject.purl !== ref || !SHA256.test(identity.librarySha256)
		|| !Array.isArray(subject.hashes) || subject.hashes.length !== 1
		|| subject.hashes[0]?.alg !== 'SHA-256' || subject.hashes[0]?.content !== identity.librarySha256
		|| !Array.isArray(subject.properties) || !subject.properties.some((entry: { name?: unknown; value?: unknown } | null) =>
			entry?.name === 'yampdf:native:cargo-target' && entry.value === identity.target)
		|| !Array.isArray(document.components) || !Array.isArray(document.dependencies)) {
		throw new Error('Native core SBOM does not identify the staged library');
	}
	const components = document.components as CargoSbomComponent[];
	const ids = new Set([ref]);
	for (const component of components) {
		const id = component?.['bom-ref'];
		if (typeof id !== 'string' || typeof component.name !== 'string' || typeof component.version !== 'string'
			|| id !== component.purl || id !== cargoPurl(component.name, component.version) || ids.has(id)) {
			throw new Error('Native core SBOM contains an invalid or repeated package identity');
		}
		const external = Array.isArray(component.externalReferences) ? component.externalReferences[0] : undefined;
		const hash = Array.isArray(external?.hashes) ? external.hashes[0] : undefined;
		if (external?.type !== 'distribution' || external.url !== cargoArchiveUrl(component.name, component.version)
			|| hash?.alg !== 'SHA-256' || typeof hash.content !== 'string' || !SHA256.test(hash.content)) {
			throw new Error('Native core SBOM lacks a locked source digest for a dependency');
		}
		ids.add(id);
	}
	const nodes = new Map<string, string[]>();
	for (const node of document.dependencies) {
		if (!node || !ids.has(node.ref) || nodes.has(node.ref) || !Array.isArray(node.dependsOn)
			|| node.dependsOn.some((dependency: unknown) => typeof dependency !== 'string' || !ids.has(dependency))) {
			throw new Error('Native core SBOM has an invalid or unresolved dependency edge');
		}
		nodes.set(node.ref, node.dependsOn);
	}
	const reachable = new Set([ref]);
	for (const id of reachable) {
		const edges = nodes.get(id);
		if (!edges) throw new Error('Native core SBOM is missing a dependency node');
		for (const edge of edges) reachable.add(edge);
	}
	if (reachable.size !== ids.size) throw new Error('Native core SBOM has an unreachable dependency component');
	return components.length;
}
