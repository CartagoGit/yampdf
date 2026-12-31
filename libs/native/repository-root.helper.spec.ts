import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { productCorePath } from './product-path.helper.ts';
import { repositoryRootsFrom } from './repository-root.helper.ts';

const temporaryRoots: string[] = [];

afterAll(() => {
	for (const root of temporaryRoots) rmSync(root, { recursive: true, force: true });
});

function temporaryRoot(): string {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-repository-roots-'));
	temporaryRoots.push(root);
	return root;
}

function createCheckout(root: string, gitDirectory?: string): string {
	mkdirSync(join(root, 'apps/preview/src/server'), { recursive: true });
	mkdirSync(join(root, 'releases'), { recursive: true });
	writeFileSync(join(root, 'package.json'), '{"name":"yampdf"}');
	writeFileSync(join(root, 'releases/components.json'), '{}');
	if (gitDirectory) {
		mkdirSync(gitDirectory, { recursive: true });
		writeFileSync(join(root, '.git'), `gitdir: ${gitDirectory}\n`);
	} else {
		mkdirSync(join(root, '.git'));
	}
	return join(root, 'apps/preview/src/server');
}

test('normal checkout resolves itself as both local and shared repository root', () => {
	const root = temporaryRoot();
	const nested = createCheckout(root);

	expect(repositoryRootsFrom(nested)).toEqual({ localRoot: root, sharedRoot: root });
});

test.each([
	['project-local worktree', (root: string) => join(root, 'project/.cache/preview-worktree')],
	['external worktree', (root: string) => join(root, 'worktrees/preview-worktree')],
])('%s resolves the worktree root and its shared checkout', (_name, worktreePath) => {
	const container = temporaryRoot();
	const sharedRoot = join(container, 'primary-checkout');
	createCheckout(sharedRoot);
	const worktreeRoot = worktreePath(container);
	const worktreeGitDirectory = join(sharedRoot, '.git/worktrees/preview-worktree');
	const nested = createCheckout(worktreeRoot, worktreeGitDirectory);
	writeFileSync(join(worktreeGitDirectory, 'commondir'), '../..\n');

	expect(repositoryRootsFrom(nested)).toEqual({ localRoot: worktreeRoot, sharedRoot });
});

test('a source snapshot without Git metadata uses its nearest project root', () => {
	const root = temporaryRoot();
	const nested = join(root, 'apps/preview/src/server');
	mkdirSync(nested, { recursive: true });
	mkdirSync(join(root, 'releases'), { recursive: true });
	writeFileSync(join(root, 'package.json'), '{"name":"yampdf"}');
	writeFileSync(join(root, 'releases/components.json'), '{}');

	expect(repositoryRootsFrom(nested)).toEqual({ localRoot: resolve(root), sharedRoot: resolve(root) });
});

test('a packaged app without repository markers stays within its local fallback', () => {
	const container = temporaryRoot();
	const unrelatedCheckout = join(container, 'unrelated-checkout');
	createCheckout(unrelatedCheckout);
	const packageRoot = join(unrelatedCheckout, 'package-preview');
	const nested = join(packageRoot, 'apps/preview/src/server');
	mkdirSync(nested, { recursive: true });
	writeFileSync(join(packageRoot, 'package.json'), '{"name":"@yampdf/preview"}');

	expect(repositoryRootsFrom(nested, packageRoot)).toEqual({
		localRoot: packageRoot,
		sharedRoot: packageRoot,
	});
	mkdirSync(join(packageRoot, 'core'), { recursive: true });
	writeFileSync(join(packageRoot, 'core/Cargo.toml'), '[package]\nname = "yampdf"\n');
	expect(productCorePath(packageRoot)).toBe(join(packageRoot, 'core'));
});

test('a checkout with a release registry never falls back when product paths are invalid', () => {
	const root = temporaryRoot();
	mkdirSync(join(root, 'releases'), { recursive: true });
	mkdirSync(join(root, 'core'), { recursive: true });
	writeFileSync(join(root, 'releases/components.json'), '{"components":{}}');
	writeFileSync(join(root, 'core/Cargo.toml'), '[package]\nname = "wrong-fallback"\n');

	expect(() => productCorePath(root)).toThrow('component core has no valid relative path');
});

test('a fallback outside the starting tree is rejected before resolving another checkout', () => {
	const container = temporaryRoot();
	const checkoutRoot = join(container, 'checkout');
	const nested = createCheckout(checkoutRoot);
	const unrelatedFallback = join(container, 'unrelated-package');

	expect(() => repositoryRootsFrom(nested, unrelatedFallback)).toThrow('does not contain');
});
