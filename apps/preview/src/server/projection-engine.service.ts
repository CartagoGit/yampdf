import {
	constants,
	chmodSync,
	closeSync,
	existsSync,
	fchmodSync,
	fstatSync,
	linkSync,
	lstatSync,
	mkdirSync,
	openSync,
	opendirSync,
	realpathSync,
	readSync,
	statSync,
	unlinkSync,
	writeSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const ENGINE_BUNDLE_MAX_BYTES = 512 * 1024 * 1024;
const ENGINE_BUNDLE_MAX_ENTRIES = 4096;
const REQUIRED_BUNDLE_FILES = Object.freeze([
	'chrome-headless-shell',
	'headless_command_resources.pak',
	'headless_lib_data.pak',
	'headless_lib_strings.pak',
	'icudtl.dat',
	'v8_context_snapshot.bin',
]);
const BUNDLE_DIRECTORIES = new Set(['hyphen-data', 'locales']);
const ENGINE_ROOT_FILES = /^(?:chrome-headless-shell|ABOUT|LICENSE\.headless_shell|[A-Za-z0-9._-]+\.(?:pak|dat|bin|so(?:\.\d+)?|json|deps))$/;
const ENGINE_CHILD_FILES = /^(?:[A-Za-z0-9_-]+\.(?:pak|hyb|bdic))$/;
const ENGINE_BUNDLE_MARKERS = Object.freeze([
	'headless_command_resources.pak',
	'headless_lib_data.pak',
	'headless_lib_strings.pak',
	'icudtl.dat',
	'locales',
	'hyphen-data',
]);

interface ProjectionEngineManifestEntry {
	readonly relativePath: string;
	readonly size: number;
	readonly device: number;
	readonly inode: number;
}

export interface ProjectionEngineFileIdentity {
	readonly size: number;
	readonly device: number;
	readonly inode: number;
}

export interface ProjectionEngineCopyIo {
	readonly read?: (fd: number, buffer: Buffer, offset: number, length: number, position: number | null) => number;
	readonly write?: (fd: number, buffer: Buffer, offset: number, length: number, position: number | null) => number;
}

export class ProjectionEngineSelectionError extends Error {}

export interface ProjectionEngineSelection {
	readonly hostPath: string;
	readonly bundle: boolean;
}

function engineFailure(message: string): never {
	throw new ProjectionEngineSelectionError(message);
}

function boundedDirectoryNames(path: string, remaining: number): string[] {
	let directory;
	try {
		directory = opendirSync(path);
	} catch {
		return engineFailure('Configured Chromium bundle contents are unavailable');
	}
	const names: string[] = [];
	try {
		while (true) {
			const entry = directory.readSync();
			if (entry === null) break;
			if (names.length >= remaining) return engineFailure('Configured Chromium bundle exceeds its entry limit');
			names.push(entry.name);
		}
	} finally {
		directory.closeSync();
	}
	return names.sort();
}

function regularFile(path: string, maximumBytes: number, requireExecutable = true): number {
	let info;
	try {
		info = lstatSync(path);
	} catch {
		return engineFailure('Configured projection renderer is unavailable');
	}
	if (info.isSymbolicLink() || !info.isFile() || info.size <= 0 || info.size > maximumBytes
		|| (requireExecutable && (info.mode & 0o111) === 0)) {
		return engineFailure(requireExecutable
			? 'Configured projection renderer must be a bounded regular executable file'
			: 'Configured Chromium companion must be a bounded regular file');
	}
	return info.size;
}

function validateBundle(directory: string, executablePath: string): readonly ProjectionEngineManifestEntry[] {
	let rootInfo;
	try {
		rootInfo = lstatSync(directory);
	} catch {
		return engineFailure('Configured Chromium bundle is unavailable');
	}
	if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) {
		return engineFailure('Configured Chromium bundle root must be a regular directory');
	}
	let totalBytes = 0;
	let entryCount = 0;
	const manifest: ProjectionEngineManifestEntry[] = [];
	const nonEmptyDirectories = new Set<string>();
	const required = new Set(REQUIRED_BUNDLE_FILES);
	const visit = (path: string, depth: number, prefix = ''): void => {
		const entries = boundedDirectoryNames(path, ENGINE_BUNDLE_MAX_ENTRIES - entryCount);
		if (depth > 0 && entries.length > 0) nonEmptyDirectories.add(prefix.slice(0, -1));
		for (const name of entries) {
			entryCount += 1;
			if (entryCount > ENGINE_BUNDLE_MAX_ENTRIES) {
				return engineFailure('Configured Chromium bundle exceeds its entry limit');
			}
			const entryPath = join(path, name);
			let info;
			try {
				info = lstatSync(entryPath);
			} catch {
				return engineFailure('Configured Chromium bundle changed during validation');
			}
			if (info.isSymbolicLink()) return engineFailure('Configured Chromium bundle may not contain symbolic links');
			if (info.isDirectory()) {
				if (depth !== 0 || !BUNDLE_DIRECTORIES.has(name)) {
					return engineFailure('Configured Chromium bundle contains an unsupported directory');
				}
				visit(entryPath, depth + 1, `${prefix}${name}/`);
				continue;
			}
			if (!info.isFile() || (depth === 0 ? !ENGINE_ROOT_FILES.test(name) : !ENGINE_CHILD_FILES.test(name))) {
				return engineFailure('Configured Chromium bundle contains an unsupported file');
			}
			totalBytes += info.size;
			if (totalBytes > ENGINE_BUNDLE_MAX_BYTES) {
				return engineFailure('Configured Chromium bundle exceeds its byte limit');
			}
			if (depth === 0) required.delete(name);
			manifest.push({
				relativePath: `${prefix}${name}`,
				size: info.size,
				device: info.dev,
				inode: info.ino,
			});
		}
	};
	visit(directory, 0);
	if (required.size > 0) return engineFailure('Configured Chromium bundle is missing required runtime companions');
	if (basename(executablePath) !== 'chrome-headless-shell' || dirname(executablePath) !== directory) {
		return engineFailure('Configured Chromium bundle executable must be its root chrome-headless-shell file');
	}
	regularFile(executablePath, ENGINE_BUNDLE_MAX_BYTES);
	for (const requiredDirectory of BUNDLE_DIRECTORIES) {
		if (!nonEmptyDirectories.has(requiredDirectory)) {
			return engineFailure('Configured Chromium bundle is missing required runtime companions');
		}
	}
	return manifest;
}

export function copyProjectionEngineFile(
	source: string,
	destination: string,
	maximumBytes: number,
	requireExecutable = false,
	expectedIdentity?: ProjectionEngineFileIdentity,
	io: ProjectionEngineCopyIo = {},
): void {
	let initial;
	try { initial = lstatSync(source); }
	catch { return engineFailure('Configured projection renderer is unavailable'); }
	if (initial.isSymbolicLink() || !initial.isFile() || initial.size <= 0 || initial.size > maximumBytes
		|| (requireExecutable && (initial.mode & 0o111) === 0)) {
		return engineFailure(requireExecutable
			? 'Configured projection renderer must be a bounded regular executable file'
			: 'Configured Chromium companion must be a bounded regular file');
	}
	if (expectedIdentity && (initial.size !== expectedIdentity.size || initial.dev !== expectedIdentity.device
		|| initial.ino !== expectedIdentity.inode)) {
		return engineFailure('Configured Chromium bundle changed during staging');
	}
	let sourceFd: number | undefined;
	let destinationFd: number | undefined;
	let destinationCreated = false;
	let complete = false;
	try {
		sourceFd = openSync(source, constants.O_RDONLY | constants.O_NOFOLLOW);
		const opened = fstatSync(sourceFd);
		if (!opened.isFile() || opened.dev !== initial.dev || opened.ino !== initial.ino || opened.size !== initial.size
			|| opened.size > maximumBytes || (expectedIdentity && (opened.size !== expectedIdentity.size
				|| opened.dev !== expectedIdentity.device || opened.ino !== expectedIdentity.inode))) {
			return engineFailure('Configured projection renderer changed while staging');
		}
		mkdirSync(dirname(destination), { recursive: true, mode: 0o700 });
		destinationFd = openSync(destination, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
		destinationCreated = true;
		const buffer = Buffer.alloc(64 * 1024);
		const read = io.read ?? readSync;
		const write = io.write ?? writeSync;
		let copied = 0;
		while (copied < opened.size) {
			const requested = Math.min(buffer.length, opened.size - copied);
			const count = read(sourceFd, buffer, 0, requested, copied);
			if (count === 0) return engineFailure('Configured projection renderer changed while staging');
			let written = 0;
			while (written < count) {
				const amount = write(destinationFd, buffer, written, count - written, copied + written);
				if (amount === 0) return engineFailure('Configured projection renderer could not be staged');
				written += amount;
			}
			copied += count;
		}
		if (read(sourceFd, buffer, 0, 1, opened.size) !== 0) {
			return engineFailure('Configured projection renderer changed while staging');
		}
		const finalSource = fstatSync(sourceFd);
		const finalPath = lstatSync(source);
		const staged = fstatSync(destinationFd);
		if (finalSource.dev !== opened.dev || finalSource.ino !== opened.ino || finalSource.size !== opened.size
			|| finalPath.isSymbolicLink() || !finalPath.isFile() || finalPath.dev !== opened.dev
			|| finalPath.ino !== opened.ino || finalPath.size !== opened.size || staged.size !== opened.size) {
			return engineFailure('Configured projection renderer changed while staging');
		}
		fchmodSync(destinationFd, (opened.mode & 0o111) !== 0 ? 0o500 : 0o400);
		complete = true;
	} catch (error) {
		if (error instanceof ProjectionEngineSelectionError) throw error;
		return engineFailure('Configured projection renderer could not be staged');
	} finally {
		if (sourceFd !== undefined) closeSync(sourceFd);
		if (destinationFd !== undefined) closeSync(destinationFd);
		if (!complete && destinationCreated) {
			try { unlinkSync(destination); } catch {}
		}
	}
}

function stageBundle(
	sourceDirectory: string,
	runDirectory: string,
	manifest: readonly ProjectionEngineManifestEntry[],
): string {
	const destination = join(runDirectory, 'approved-chromium');
	mkdirSync(destination, { mode: 0o700 });
	for (const entry of manifest) {
		const source = join(sourceDirectory, entry.relativePath);
		const target = join(destination, entry.relativePath);
		const current = lstatSync(source);
		if (current.isSymbolicLink() || !current.isFile() || current.dev !== entry.device
			|| current.ino !== entry.inode || current.size !== entry.size) {
			return engineFailure('Configured Chromium bundle changed during staging');
		}
		mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
		try {
			linkSync(source, target);
		} catch (error) {
			const code = (error as NodeJS.ErrnoException).code;
			if (code !== 'EXDEV' && code !== 'EPERM' && code !== 'EACCES') {
				return engineFailure('Configured Chromium bundle could not be staged');
			}
			copyProjectionEngineFile(source, target, entry.size, entry.relativePath === 'chrome-headless-shell', entry);
		}
		const staged = lstatSync(target);
		if (staged.isSymbolicLink() || !staged.isFile() || staged.size !== entry.size) {
			return engineFailure('Configured Chromium bundle changed during staging');
		}
	}
	return destination;
}

/** Prepare only the explicitly selected executable or its tightly bounded Chromium bundle for read-only mounting. */
export function prepareProjectionEngine(
	configuredPath: string | undefined,
	managedPath: string,
	runDirectory: string,
): ProjectionEngineSelection {
	if (configuredPath === undefined) {
		const canonicalManaged = resolve(managedPath);
		if (!existsSync(canonicalManaged)) return engineFailure('The pinned projection renderer is unavailable');
		regularFile(canonicalManaged, ENGINE_BUNDLE_MAX_BYTES);
		const managedDirectory = dirname(canonicalManaged);
		const manifest = validateBundle(managedDirectory, canonicalManaged);
		return { hostPath: stageBundle(managedDirectory, runDirectory, manifest), bundle: true };
	}
	const requestedPath = resolve(configuredPath);
	regularFile(requestedPath, ENGINE_BUNDLE_MAX_BYTES);
	try {
		if (lstatSync(dirname(requestedPath)).isSymbolicLink()) {
			return engineFailure('Configured Chromium bundle root may not be a symbolic link');
		}
	} catch {
		return engineFailure('Configured projection renderer directory is unavailable');
	}
	let canonicalRequested: string;
	try {
		canonicalRequested = realpathSync(requestedPath);
	} catch {
		return engineFailure('Configured projection renderer is unavailable');
	}
	if (canonicalRequested === resolve(managedPath)) {
		const managedDirectory = dirname(canonicalRequested);
		const manifest = validateBundle(managedDirectory, canonicalRequested);
		return { hostPath: stageBundle(managedDirectory, runDirectory, manifest), bundle: true };
	}
	const directory = dirname(canonicalRequested);
	let directoryInfo;
	try {
		directoryInfo = lstatSync(directory);
	} catch {
		return engineFailure('Configured projection renderer directory is unavailable');
	}
	if (directoryInfo.isSymbolicLink() || !directoryInfo.isDirectory()) {
		return engineFailure('Configured projection renderer directory must be a regular directory');
	}
	const hasBundleMarker = basename(canonicalRequested) === 'chrome-headless-shell'
		|| ENGINE_BUNDLE_MARKERS.some((name) => existsSync(join(directory, name)));
	if (!hasBundleMarker) {
		const stagedFile = join(runDirectory, 'approved-renderer', basename(canonicalRequested));
		copyProjectionEngineFile(canonicalRequested, stagedFile, ENGINE_BUNDLE_MAX_BYTES);
		return { hostPath: stagedFile, bundle: false };
	}
	const manifest = validateBundle(directory, canonicalRequested);
	return { hostPath: stageBundle(directory, runDirectory, manifest), bundle: true };
}
