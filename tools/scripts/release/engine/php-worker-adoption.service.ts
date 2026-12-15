import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseWorkerAssetManifest, type WorkerAssetManifest } from '../../../../libs/native/worker-assets.service.ts';
import { git, readFile as readRevisionFile, type Root } from './git.helper.ts';
import { legacyComponentLayout, loadRegistry, loadRegistryAt, type ComponentDef } from './registry.helper.ts';

export interface PhpWorkerAdoption {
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

function verifyPublishedProjectRelease(manifest: WorkerAssetManifest, root: Root): void {
	const tagRef = `refs/tags/${manifest.releaseTag}`;
	if (git(['cat-file', '-t', tagRef], root).trim() !== 'tag') {
		throw new Error(`PHP worker manifest release ${manifest.releaseTag} is not an annotated project tag`);
	}
	const taggedRevision = git(['rev-parse', '--verify', `${tagRef}^{commit}`], root).trim();
	if (taggedRevision !== manifest.revision) {
		throw new Error(`PHP worker manifest ${manifest.releaseTag} revision does not match its tag`);
	}
	try {
		git(['merge-base', '--is-ancestor', taggedRevision, 'refs/remotes/origin/main'], root);
	} catch {
		throw new Error(`PHP worker manifest release ${manifest.releaseTag} is not on origin/main`);
	}
	const packageJson = readRevisionFile(taggedRevision, 'package.json', root);
	if (!packageJson) throw new Error(`PHP worker release ${manifest.releaseTag} is missing the project manifest`);
	let projectVersion: unknown;
	try { projectVersion = (JSON.parse(packageJson) as { version?: unknown }).version; }
	catch { throw new Error(`PHP worker release ${manifest.releaseTag} has invalid project metadata`); }
	if (projectVersion !== manifest.releaseTag.slice(1)) {
		throw new Error(`PHP worker manifest tag ${manifest.releaseTag} disagrees with the tagged project version`);
	}
	const taggedCoreVersion = coreVersionAtRelease(taggedRevision, root);
	if (taggedCoreVersion !== manifest.coreVersion) {
		throw new Error(`PHP worker manifest ${manifest.releaseTag} core ${manifest.coreVersion} disagrees with tagged core ${taggedCoreVersion}`);
	}
}

/**
 * Validate the packaged manifest's immutable project-release identity.
 * The tag/revision pair does not attest these editable source bytes; public
 * release admission separately compares this file with the attached manifest
 * digest, and the PHP runtime checks every downloaded worker's size and SHA.
 */
export function admitPhpWorkerManifest(raw: string, root: Root): PhpWorkerAdoption {
	let value: unknown;
	try { value = JSON.parse(raw) as unknown; }
	catch { throw new Error('PHP worker asset manifest is invalid JSON'); }
	const manifest = parseWorkerAssetManifest(value);
	const canonical = `${JSON.stringify(manifest, null, 2)}\n`;
	if (raw !== canonical) throw new Error('PHP worker asset manifest is not in canonical release form');
	verifyPublishedProjectRelease(manifest, root);
	return {
		coreVersion: manifest.coreVersion,
		releaseTag: manifest.releaseTag,
		revision: manifest.revision,
	};
}

function phpDefinitionAt(revision: string, root: Root): ComponentDef {
	const historical = loadRegistryAt(revision, root);
	const php = historical?.components.php ?? legacyComponentLayout(loadRegistry(root).components.php!);
	if (!php) throw new Error(`Release registry at ${revision} has no PHP component`);
	return php;
}

function phpManifestPath(root: Root, revision?: string): string {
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
	const path = phpManifestPath(root);
	const raw = readFileSync(join(root, path), 'utf8');
	if (requirePublishedRelease) return admitPhpWorkerManifest(raw, root);
	let value: unknown;
	try { value = JSON.parse(raw) as unknown; }
	catch { throw new Error('PHP worker asset manifest is invalid JSON'); }
	const manifest = parseWorkerAssetManifest(value);
	if (raw !== `${JSON.stringify(manifest, null, 2)}\n`) {
		throw new Error('PHP worker asset manifest is not in canonical release form');
	}
	return {
		coreVersion: manifest.coreVersion,
		releaseTag: manifest.releaseTag,
		revision: manifest.revision,
	};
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
		const constantPath = `${definition.path}/src/VersionConstant.php`;
		const constants = readRevisionFile(revision, constantPath, root);
		const match = constants && /CORE_VERSION\s*=\s*"([^"]+)"/u.exec(constants);
		if (match?.[1] !== pin.coreVersion) {
			throw new Error(`PHP release ${revision} VersionConstant does not match its admitted worker manifest`);
		}
		return pin.coreVersion;
	}
	const core = loadRegistryAt(revision, root)?.components.core;
	if (!core) throw new Error(`Release registry at ${revision} has no core component`);
	const raw = readRevisionFile(revision, core.manifest!, root);
	const match = raw && /^version\s*=\s*"([^"]+)"/mu.exec(raw);
	if (!match?.[1]) throw new Error(`Release ${revision} has no core version`);
	return match[1];
}
