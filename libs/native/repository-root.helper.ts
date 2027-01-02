import { existsSync, lstatSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export interface RepositoryRoots {
	localRoot: string;
	sharedRoot: string;
}

function isRepositoryRoot(path: string): boolean {
	if (!existsSync(join(path, 'releases/components.json'))) return false;
	try {
		const manifest = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as { name?: unknown };
		return manifest.name === 'yampdf';
	} catch {
		return false;
	}
}

function directoryContaining(startPath: string): string {
	const path = resolve(startPath);
	try { return statSync(path).isDirectory() ? path : dirname(path); }
	catch { return dirname(path); }
}

function isWithin(parent: string, path: string): boolean {
	const relativePath = relative(parent, path);
	return relativePath === '' || (!isAbsolute(relativePath) && relativePath !== '..' && !relativePath.startsWith(`..${sep}`));
}

function localRepositoryRoot(startPath: string, boundary?: string): string | null {
	let current = directoryContaining(startPath);
	const stop = boundary === undefined ? null : resolve(boundary);
	if (stop && !isWithin(stop, current)) return null;
	for (;;) {
		if (isRepositoryRoot(current)) return current;
		if (current === stop) break;
		const parent = dirname(current);
		if (parent === current || (stop && !isWithin(stop, parent))) break;
		current = parent;
	}
	return null;
}

function sharedRepositoryRoot(localRoot: string): string {
	const gitEntry = join(localRoot, '.git');
	try {
		const gitEntryStat = lstatSync(gitEntry);
		if (gitEntryStat.isSymbolicLink()) return localRoot;
		let commonGitDirectory: string;
		if (gitEntryStat.isDirectory()) {
			commonGitDirectory = gitEntry;
		} else if (gitEntryStat.isFile()) {
			const gitDirectoryLine = readFileSync(gitEntry, 'utf8').trim();
			const match = /^gitdir:\s*(.+)$/iu.exec(gitDirectoryLine);
			if (!match) return localRoot;
			const worktreeGitDirectory = isAbsolute(match[1]!) ? match[1]! : resolve(localRoot, match[1]!);
			const commonDirectoryPath = join(worktreeGitDirectory, 'commondir');
			if (!existsSync(commonDirectoryPath)) return localRoot;
			if (!lstatSync(commonDirectoryPath).isFile()) return localRoot;
			const commonDirectory = readFileSync(commonDirectoryPath, 'utf8').trim();
			if (!commonDirectory) return localRoot;
			commonGitDirectory = isAbsolute(commonDirectory)
				? commonDirectory
				: resolve(worktreeGitDirectory, commonDirectory);
		} else {
			return localRoot;
		}
		const sharedRoot = dirname(resolve(commonGitDirectory));
		return isRepositoryRoot(sharedRoot) ? sharedRoot : localRoot;
	} catch {
		return localRoot;
	}
}

/** Resolve the current checkout and its primary checkout, with a bounded fallback for packaged apps. */
export function repositoryRootsFrom(startPath: string, fallbackRoot?: string): RepositoryRoots {
	const startDirectory = directoryContaining(startPath);
	const fallback = fallbackRoot === undefined ? undefined : resolve(fallbackRoot);
	if (fallback && !isWithin(fallback, startDirectory)) {
		throw new Error(`Repository root fallback does not contain ${resolve(startPath)}`);
	}
	const localRoot = localRepositoryRoot(startPath, fallback) ?? (fallback === undefined
		? null
		: fallback);
	if (!localRoot) throw new Error(`Could not find a YamPdf repository root from ${resolve(startPath)}`);
	return { localRoot, sharedRoot: sharedRepositoryRoot(localRoot) };
}
