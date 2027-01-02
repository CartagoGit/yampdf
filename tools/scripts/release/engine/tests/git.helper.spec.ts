import { expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git, immutableGitReadDiagnostics, listFiles, readFile, treeRevision } from '../git.helper.ts';
import { assertSameTree } from '../../release.script.ts';

function fixture(run: (root: string) => void): void {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-git-reads-'));
	try {
		git(['init', '-q'], root);
		git(['config', 'user.name', 'Release Fixture'], root);
		git(['config', 'user.email', 'fixture@example.invalid'], root);
		mkdirSync(join(root, 'src'));
		writeFileSync(join(root, 'src/z.ts'), 'export const z = 1;\n');
		writeFileSync(join(root, 'src/a.ts'), '');
		git(['add', '.'], root);
		git(['commit', '-qm', 'Fixture source'], root);
		run(root);
	} finally { rmSync(root, { recursive: true, force: true }); }
}

test('successful full-object reads including empty blobs and trees reuse exact output', () => fixture(root => {
	const sha = git(['rev-parse', 'HEAD'], root).trim();
	const before = immutableGitReadDiagnostics();
	expect(readFile(sha, 'src/a.ts', root)).toBe('');
	expect(readFile(sha, 'src/a.ts', root)).toBe('');
	const files = listFiles(sha, 'src', root);
	expect(files).toEqual(['src/a.ts', 'src/z.ts']);
	files.pop();
	expect(listFiles(sha, 'src', root)).toEqual(['src/a.ts', 'src/z.ts']);
	expect(listFiles(sha, 'absent', root)).toEqual([]);
	expect(listFiles(sha, 'absent', root)).toEqual([]);
	const after = immutableGitReadDiagnostics();
	expect(after.hits - before.hits).toBe(3);
	expect(after.misses - before.misses).toBe(3);
}));

test('mutable revisions, absent objects, and out-of-root errors remain live', () => fixture(root => {
	const sha = git(['rev-parse', 'HEAD'], root).trim();
	const before = immutableGitReadDiagnostics();
	expect(readFile('HEAD', 'src/z.ts', root)).toContain('1');
	writeFileSync(join(root, 'src/z.ts'), 'export const z = 2;\n');
	git(['commit', '-qam', 'Change fixture'], root);
	expect(readFile('HEAD', 'src/z.ts', root)).toContain('2');
	expect(readFile(sha, 'src/z.ts', root)).toContain('1');
	expect(readFile(sha, 'missing', root)).toBeNull();
	expect(readFile(sha, 'missing', root)).toBeNull();
	expect(readFile(sha, '../outside', root)).toBeNull();
	expect(() => listFiles('e'.repeat(40), 'src', root)).toThrow('git ls-tree');
	expect(() => listFiles('e'.repeat(40), 'src', root)).toThrow('git ls-tree');
	const after = immutableGitReadDiagnostics();
	expect(after.hits - before.hits).toBe(0);
	expect(after.misses - before.misses).toBe(6);
}));

test('cache is isolated by repository and evicts old reads at the byte bound', () => fixture(root => {
	const text = 'x'.repeat(9 * 1024 * 1024);
	writeFileSync(join(root, 'src/a.ts'), text);
	writeFileSync(join(root, 'src/z.ts'), text + 'z');
	git(['commit', '-qam', 'Large blobs'], root);
	const sha = git(['rev-parse', 'HEAD'], root).trim();
	const before = immutableGitReadDiagnostics();
	expect(readFile(sha, 'src/a.ts', root)?.length).toBe(text.length);
	expect(readFile(sha, 'src/z.ts', root)?.length).toBe(text.length + 1);
	const after = immutableGitReadDiagnostics();
	expect(after.evictions).toBeGreaterThan(before.evictions);
	expect(after.bytes).toBeLessThanOrEqual(after.limits.bytes);
	expect(after.entries).toBeLessThanOrEqual(after.limits.entries);
	expect(readFile(sha, 'src/a.ts', root)?.length).toBe(text.length);
	expect(immutableGitReadDiagnostics().misses - before.misses).toBe(3);
	fixture(other => expect(readFile(sha, 'src/a.ts', other)).toBeNull());
}), 30_000);


test('registry promotion tree identifiers trim real Git command framing without relaxing strict equality', () => fixture(root => {
	const first = git(['rev-parse', 'HEAD'], root).trim();
	const raw = git(['rev-parse', `${first}^{tree}`], root);
	expect(raw).toEndWith('\n');
	const certifiedTree = treeRevision(first, root);
	expect(certifiedTree).toMatch(/^[a-f0-9]{40}$/u);
	expect(() => assertSameTree(raw, raw)).toThrow('tree differs');
	git(['commit', '--allow-empty', '-qm', 'Promotion metadata only'], root);
	expect(() => assertSameTree(certifiedTree, treeRevision('HEAD', root))).not.toThrow();
	writeFileSync(join(root, 'src/z.ts'), 'export const z = 2;\n');
	git(['add', '.'], root);
	git(['commit', '-qm', 'Different source content'], root);
	expect(() => assertSameTree(certifiedTree, treeRevision('HEAD', root))).toThrow('tree differs');
}));
