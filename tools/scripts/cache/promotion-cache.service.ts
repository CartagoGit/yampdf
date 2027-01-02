import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { rustTargetIdentity } from '../ci/rust-all-targets.script.ts';
import { cacheLockPath, cacheRoot, pruneRepositoryCaches } from './repository-cache.service.ts';

const commitPattern = /^[a-f0-9]{40}$/u;
const versionPattern = /^\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u;
const layout = /(?:^|\/)\.cache\/yampdf\/checkpoints\/release-\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?\/promotion-control$/u;
const lockKey = createHash('sha256').update('yampdf-promotion-cache-v1').digest('hex');
const cacheScript = join(import.meta.dir, 'repository-cache.script.ts');

type PromotionEvent = { candidate: string } & (
	{ action: 'open' } | { action: 'finish'; revision: string; version: string }
);

interface Witness {
	schema: 1;
	root: string;
	device: number;
	inode: number;
	candidate: string;
	completed?: { revision: string; version: string };
}

function isPrivateDirectory(path: string): boolean {
	const entry = lstatSync(path);
	return entry.isDirectory() && entry.uid === process.getuid?.() &&
		(entry.mode & 0o022) === 0 && realpathSync(path) === path;
}

function managedRoot(root: string): boolean {
	if (process.platform !== 'linux' || !layout.test(root)) return false;
	return [dirname(root), root, join(root, '.git')].every(isPrivateDirectory);
}

function validateEvent(event: PromotionEvent): void {
	if (!commitPattern.test(event.candidate) || (event.action !== 'open' && event.action !== 'finish') || (event.action === 'finish' &&
		(!commitPattern.test(event.revision) || !versionPattern.test(event.version)))) {
		throw new Error('Invalid promotion cache event');
	}
}

function localRevision(root: string, expression: string): string {
	const git = Bun.spawnSync(['git', 'rev-parse', '--verify', '--end-of-options', expression], { cwd: root });
	return git.exitCode === 0 ? git.stdout.toString().trim() : '';
}

function readWitness(path: string, identity: Pick<Witness, 'root' | 'device' | 'inode'>): Witness | null {
	if (!existsSync(path)) return null;
	const file = lstatSync(path);
	if (!file.isFile() || file.uid !== process.getuid?.() || file.size > 4096 ||
		(file.mode & 0o077) !== 0 || realpathSync(path) !== path) throw new Error('Unsafe promotion cache witness');
	const witness = JSON.parse(readFileSync(path, 'utf8')) as Witness;
	if (witness.schema !== 1 || witness.root !== identity.root || witness.device !== identity.device ||
		witness.inode !== identity.inode || !commitPattern.test(witness.candidate)) {
		throw new Error('Foreign or invalid promotion cache witness');
	}
	return witness;
}

function writeWitness(path: string, value: Witness): void {
	const pending = `${path}.${randomUUID()}.tmp`;
	writeFileSync(pending, `${JSON.stringify(value)}\n`, { flag: 'wx', mode: 0o600 });
	renameSync(pending, path);
}

/** Re-enter under the stable control lock. Per-target locks still fence Cargo. */
export function updatePromotionCache(root: string, event: PromotionEvent): void {
	try {
		const normalized = resolve(root);
		validateEvent(event);
		if (!managedRoot(normalized)) return;
		const lock = cacheLockPath(normalized, 'all-targets', lockKey);
		const result = Bun.spawnSync(['flock', '--nonblock', '--exclusive', '--conflict-exit-code', '75', lock,
			process.execPath, cacheScript, '--locked-promotion', normalized, JSON.stringify(event)], {
			stdout: 'inherit', stderr: 'inherit',
		});
		if (result.exitCode !== 0 && result.exitCode !== 75) throw new Error('Promotion cache update could not be completed');
	} catch (error) {
		console.error('Promotion cache housekeeping deferred:', String(error));
	}
}

/** Called under the control lock. Only release entry points supply promotion events. */
export function updateLockedPromotionCache(root: string, event: PromotionEvent): void {
	validateEvent(event);
	if (!managedRoot(root) || localRevision(root, 'HEAD') !== event.candidate) return;
	if (![join(root, '.cache'), join(root, '.cache/yampdf')].every(isPrivateDirectory)) return;
	const path = join(root, '.cache/yampdf/promotion-cache.json');
	const { dev: device, ino: inode } = lstatSync(root);
	const identity = { root, device, inode };
	const existing = readWitness(path, identity);
	if (event.action === 'open') {
		if (!existing && existsSync(cacheRoot(root, 'all-targets'))) return;
		if (existing?.candidate === event.candidate) return;
		writeWitness(path, { ...identity, schema: 1, candidate: event.candidate });
		return;
	}
	const projectTag = `refs/tags/v${event.version}`;
	if (existing?.candidate !== event.candidate || !commitPattern.test(localRevision(root, `${projectTag}^{tag}`)) ||
		localRevision(root, `${projectTag}^{commit}`) !== event.revision) return;
	const current = rustTargetIdentity(root, productPaths(root).core);
	if (!current || localRevision(root, 'HEAD') !== event.candidate) return;
	writeWitness(path, { ...existing, completed: { revision: event.revision, version: event.version } });
	const removed = pruneRepositoryCaches(root, cacheScript, current, Date.now(), 'current-only')
		.filter(entry => entry.removed);
	if (removed.length) {
		console.log(`Released ${removed.length} inactive promotion cache entries.`);
	}
}
