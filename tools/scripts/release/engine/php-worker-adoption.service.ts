import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseWorkerAssetManifest, type WorkerAssetManifest } from '../../../../libs/native/worker-assets.service.ts';
import { git, readFile as readRevisionFile, type Root } from './git.helper.ts';
import { legacyComponentLayout, loadRegistry, loadRegistryAt, type ComponentDef } from './registry.helper.ts';

export interface WorkerAdoption {
	readonly coreVersion: string;
	readonly releaseTag: string;
	readonly revision: string;
}

function coreVersionAtRelease(revision: string, root: Root): string {
	const historical = loadRegistryAt(revision, root);
	const core = historical?.components.core ?? legacyComponentLayout(loadRegistry(root).components.core!);
	if (!core?.manifest) throw new Error(`Worker release ${revision} has no core manifest`);
	const raw = readRevisionFile(revision, core.manifest, root);
	if (!raw) throw new Error(`Worker release ${revision} is missing ${core.manifest}`);
	const match = /^version\s*=\s*"([^"]+)"/mu.exec(raw);
	if (!match?.[1]) throw new Error(`Worker release ${revision} has no Rust core version`);
	return match[1];
}

export type PhpWorkerAdoption = WorkerAdoption;

function verifyPublishedProjectRelease(manifest: WorkerAssetManifest, root: Root, componentLabel: string): void {
	const tagRef = `refs/tags/${manifest.releaseTag}`;
	if (git(['cat-file', '-t', tagRef], root).trim() !== 'tag') {
		throw new Error(`${componentLabel} worker manifest release ${manifest.releaseTag} is not an annotated project tag`);
	}
	const taggedRevision = git(['rev-parse', '--verify', `${tagRef}^{commit}`], root).trim();
	if (taggedRevision !== manifest.revision) {
		throw new Error(`${componentLabel} worker manifest ${manifest.releaseTag} revision does not match its tag`);
	}
	try {
		git(['merge-base', '--is-ancestor', taggedRevision, 'refs/remotes/origin/main'], root);
	} catch {
		throw new Error(`${componentLabel} worker manifest release ${manifest.releaseTag} is not on origin/main`);
	}
	const packageJson = readRevisionFile(taggedRevision, 'package.json', root);
	if (!packageJson) throw new Error(`${componentLabel} worker release ${manifest.releaseTag} is missing the project manifest`);
	let projectVersion: unknown;
	try { projectVersion = (JSON.parse(packageJson) as { version?: unknown }).version; }
	catch { throw new Error(`${componentLabel} worker release ${manifest.releaseTag} has invalid project metadata`); }
	if (projectVersion !== manifest.releaseTag.slice(1)) {
		throw new Error(`${componentLabel} worker manifest tag ${manifest.releaseTag} disagrees with the tagged project version`);
	}
	const taggedCoreVersion = coreVersionAtRelease(taggedRevision, root);
	if (taggedCoreVersion !== manifest.coreVersion) {
		throw new Error(`${componentLabel} worker manifest ${manifest.releaseTag} core ${manifest.coreVersion} disagrees with tagged core ${taggedCoreVersion}`);
	}
}

/**
 * Validate the packaged manifest's immutable project-release identity.
 * The tag/revision pair does not attest these editable source bytes; public
 * release admission separately compares this file with the attached manifest
 * digest, and the PHP runtime checks every downloaded worker's size and SHA.
 */
function parseManagedWorkerManifest(raw: string, componentLabel: string): WorkerAssetManifest {
	let value: unknown;
	try { value = JSON.parse(raw) as unknown; }
	catch { throw new Error(`${componentLabel} worker asset manifest is invalid JSON`); }
	const manifest = parseWorkerAssetManifest(value);
	// SDK resources may use compact or pretty JSON. Compare canonical tokens,
	// preserving all strings, field order and duplicate-field rejection. PHP
	// keeps its existing byte-for-byte release serialization contract.
	const canonical = componentLabel === 'PHP' ? `${JSON.stringify(manifest, null, 2)}\n` : JSON.stringify(manifest);
	const serialized = componentLabel === 'PHP' ? raw : raw.replace(/("(?:[^"\\]|\\.)*")|[ \t\r\n]+/gu, (_match, quoted: string | undefined) => quoted ?? '');
	if (serialized !== canonical) {
		throw new Error(`${componentLabel} worker asset manifest is not in canonical release form`);
	}
	return manifest;
}

function adoption(manifest: WorkerAssetManifest): WorkerAdoption {
	return { coreVersion: manifest.coreVersion, releaseTag: manifest.releaseTag, revision: manifest.revision };
}

export function admitManagedWorkerManifest(raw: string, root: Root, componentLabel: string): WorkerAdoption {
	const manifest = parseManagedWorkerManifest(raw, componentLabel);
	verifyPublishedProjectRelease(manifest, root, componentLabel);
	return adoption(manifest);
}

export function admitPhpWorkerManifest(raw: string, root: Root): PhpWorkerAdoption {
	return admitManagedWorkerManifest(raw, root, 'PHP');
}

/** A staged source SDK may gain a pin before enabling its public registry. */
export function managedWorkerAdoptionAt(componentId: string, definition: ComponentDef, revision: string, root: Root,
	requireManifest = definition.publishable): WorkerAdoption | null {
	if (!definition.workerManifest) return null;
	const raw = readRevisionFile(revision, definition.workerManifest, root);
	if (raw === null) {
		if (requireManifest) throw new Error(`${componentId}: missing managed worker manifest ${definition.workerManifest}`);
		return null;
	}
	return admitManagedWorkerManifest(raw, root, componentId);
}

export function managedWorkerAdoptionFromWorkingTree(componentId: string, definition: ComponentDef, root: Root,
	requirePublishedRelease = false): WorkerAdoption | null {
	if (!definition.workerManifest) return null;
	const path = join(root, definition.workerManifest);
	if (!existsSync(path)) {
		if (definition.publishable) throw new Error(`${componentId}: missing managed worker manifest ${definition.workerManifest}`);
		return null;
	}
	const raw = readFileSync(path, 'utf8');
	return requirePublishedRelease ? admitManagedWorkerManifest(raw, root, componentId) : adoption(parseManagedWorkerManifest(raw, componentId));
}

function phpDefinitionAt(revision: string, root: Root): ComponentDef {
	const historical = loadRegistryAt(revision, root);
	const php = historical?.components.php ?? legacyComponentLayout(loadRegistry(root).components.php!);
	if (!php) throw new Error(`Release registry at ${revision} has no PHP component`);
	return php;
}

export function phpManifestPath(root: Root, revision?: string): string {
	const registry = revision ? loadRegistryAt(revision, root) : loadRegistry(root);
	const php = registry?.components.php ?? (revision ? phpDefinitionAt(revision, root) : null);
	if (!php) throw new Error('Release registry has no PHP component');
	return `${php.path}/src/worker-assets.json`;
}

export function phpWorkerAdoptionAt(revision: string, root: Root): PhpWorkerAdoption | null {
	const path = phpManifestPath(root, revision);
	const raw = readRevisionFile(revision, path, root);
	if (!raw) return null;
	return admitPhpWorkerManifest(raw, root);
}

function legacyCorePinAt(revision: string, root: Root): string {
	const php = phpDefinitionAt(revision, root);
	const raw = readRevisionFile(revision, `${php.path}/src/VersionConstant.php`, root);
	const match = raw && /CORE_VERSION\s*=\s*"([^"]+)"/u.exec(raw);
	if (!match?.[1]) throw new Error(`Legacy PHP release ${revision} has no generated core version`);
	return match[1];
}

export function phpCoreAdoptionAt(revision: string, root: Root): string {
	return phpWorkerAdoptionAt(revision, root)?.coreVersion ?? legacyCorePinAt(revision, root);
}

export function phpCoreAdoptionFromWorkingTree(root: Root, requirePublishedRelease = false): string {
	const path = phpManifestPath(root);
	const manifestPath = join(root, path);
	if (existsSync(manifestPath)) {
		return phpWorkerAdoptionFromWorkingTree(root, requirePublishedRelease).coreVersion;
	}
	const registry = loadRegistry(root);
	const php = registry.components.php!;
	const constants = readFileSync(join(root, `${php.path}/src/VersionConstant.php`), 'utf8');
	const match = /CORE_VERSION\s*=\s*"([^"]+)"/u.exec(constants);
	if (!match?.[1]) throw new Error('Legacy PHP source has no generated core version');
	return match[1];
}

export function phpWorkerAdoptionFromWorkingTree(root: Root, requirePublishedRelease = false): PhpWorkerAdoption {
	const raw = readFileSync(join(root, phpManifestPath(root)), 'utf8');
	return requirePublishedRelease ? admitPhpWorkerManifest(raw, root) : adoption(parseManagedWorkerManifest(raw, 'PHP'));
}

export function adoptedCoreVersionAtRelease(
	componentId: string,
	definition: ComponentDef,
	revision: string,
	root: Root,
): string | null {
	if (!definition.dependsOn.includes('core')) return null;
	if (componentId === 'php') {
		const pin = phpWorkerAdoptionAt(revision, root);
		if (!pin) return legacyCorePinAt(revision, root);
		const constantPath = `${phpDefinitionAt(revision, root).path}/src/VersionConstant.php`;
		const constants = readRevisionFile(revision, constantPath, root);
		const match = constants && /CORE_VERSION\s*=\s*"([^"]+)"/u.exec(constants);
		if (match?.[1] !== pin.coreVersion) {
			throw new Error(`PHP release ${revision} VersionConstant does not match its admitted worker manifest`);
		}
		return pin.coreVersion;
	}
	const historical = loadRegistryAt(revision, root)?.components[componentId];
	if (historical?.workerManifest) return managedWorkerAdoptionAt(componentId, historical, revision, root)?.coreVersion ?? null;
	return coreVersionAtRelease(revision, root);
}
