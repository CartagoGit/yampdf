import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'bun:test';
import { rustTargetIdentity } from '../ci/rust-all-targets.script.ts';
import { updatePromotionCache } from './promotion-cache.service.ts';
import { markRepositoryCache } from './repository-cache.service.ts';

const linuxTest = test.skipIf(process.platform !== 'linux');

function repository(run: (root: string, commit: () => string) => void): void {
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-promotion-cache-'));
	const root = join(directory, '.cache/yampdf/checkpoints/release-0.1.0/promotion-control');
	try {
		mkdirSync(root, { recursive: true });
		const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
		git('init', '--quiet');
		git('config', 'user.name', 'YamPdf test');
		git('config', 'user.email', 'test@example.invalid');
		mkdirSync(join(root, 'core'));
		mkdirSync(join(root, 'releases'));
		writeFileSync(join(root, '.gitignore'), '.cache/\n');
		writeFileSync(join(root, 'releases/components.json'), JSON.stringify({
			components: Object.fromEntries(['core', 'ts', 'python', 'php'].map(name => [name, { path: name }])),
		}));
		let next = 0;
		run(root, () => {
			writeFileSync(join(root, 'core/source'), String(++next));
			git('add', '.');
			git('commit', '--quiet', '-m', 'fixture change');
			const revision = git('rev-parse', 'HEAD');
			git('tag', '-a', `v0.1.${next}`, '-m', 'fixture release');
			return revision;
		});
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

linuxTest('successful consecutive promotions retire superseded owned targets and retain evidence', () => repository((root, commit) => {
	const target = () => rustTargetIdentity(root, join(root, 'core'))!;
	const witness = join(root, '.cache/yampdf/promotion-cache.json');
	const first = commit();
	updatePromotionCache(root, { action: 'open', candidate: first });
	const old = markRepositoryCache(root, 'all-targets', target(), false);
	const built = join(old, 'reproducible-build');
	writeFileSync(built, Buffer.alloc(4 * 1024 * 1024, 1));
	const receipt = join(root, '.cache/yampdf/release-receipt.json');
	writeFileSync(receipt, 'original receipt');
	updatePromotionCache(root, { action: 'finish', candidate: first, revision: first, version: '0.1.1' });
	expect(existsSync(built)).toBe(true);

	const second = commit();
	updatePromotionCache(root, { action: 'open', candidate: second });
	const current = markRepositoryCache(root, 'all-targets', target(), false);
	updatePromotionCache(root, { action: 'finish', candidate: second, revision: first, version: '0.1.2' });
	expect(existsSync(built)).toBe(true);
	expect(JSON.parse(readFileSync(witness, 'utf8')).completed).toBeUndefined();
	execFileSync('git', ['tag', 'v0.1.3', second], { cwd: root });
	updatePromotionCache(root, { action: 'finish', candidate: second, revision: second, version: '0.1.3' });
	expect(existsSync(built)).toBe(true);
	expect(JSON.parse(readFileSync(witness, 'utf8')).completed).toBeUndefined();
	updatePromotionCache(root, { action: 'finish', candidate: second, revision: second, version: '0.1.2' });
	expect(existsSync(old)).toBe(false);
	expect(existsSync(current)).toBe(true);
	expect(readFileSync(receipt, 'utf8')).toBe('original receipt');
	expect(readFileSync(join(root, 'core/source'), 'utf8')).toBe('2');
	expect(JSON.parse(readFileSync(witness, 'utf8')).completed).toEqual({ revision: second, version: '0.1.2' });
}));

linuxTest('release hooks preserve historical targets when the control checkout has no promotion witness', () => repository((root, commit) => {
	const candidate = commit();
	const old = markRepositoryCache(root, 'all-targets', 'a'.repeat(64), false);
	const current = markRepositoryCache(root, 'all-targets', rustTargetIdentity(root, join(root, 'core'))!, false);
	updatePromotionCache(root, { action: 'open', candidate });
	updatePromotionCache(root, { action: 'finish', candidate, revision: candidate, version: '0.1.1' });
	expect(existsSync(join(root, '.cache/yampdf/promotion-cache.json'))).toBe(false);
	expect(existsSync(old)).toBe(true);
	expect(existsSync(current)).toBe(true);
}));
