import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { openRepositoryFixture } from '../cache/repository-cache.service.ts';
import { ROOT } from '../release/engine/git.helper.ts';
import { npmReadmePath, projectNpmReadme, verifyNpmReadme } from './npm-package-readme.service.ts';

const commit = 'a'.repeat(40);
const source = readFileSync(join(ROOT, npmReadmePath), 'utf8');

test('an npm tarball retains the canonical SDK links and pins the exact source revision', () => {
	const fixture = openRepositoryFixture(ROOT);
	try {
		const expected = projectNpmReadme(source, commit);
		writeFileSync(join(fixture.path, 'package.json'), JSON.stringify({ name: 'yampdf', version: '0.0.0', private: true }));
		writeFileSync(join(fixture.path, 'README.md'), expected);
		const [pack] = JSON.parse(execFileSync('npm', ['pack', '--offline', '--ignore-scripts', '--json'], { cwd: fixture.path, encoding: 'utf8' }));
		const packaged = execFileSync('tar', ['-xOf', join(fixture.path, pack.filename), 'package/README.md'], { encoding: 'utf8' });
		expect(packaged).toContain(`https://github.com/CartagoGit/yampdf/tree/${commit}/product/yampdf/bindings/ts`);
		expect(packaged).toContain('https://cartagogit.github.io/yampdf/downloads/ts/');
		expect(packaged).toContain('https://github.com/CartagoGit/yampdf#readme');
		expect(() => verifyNpmReadme(source, commit, () => packaged)).not.toThrow();
		expect(() => verifyNpmReadme(source, commit, () => packaged.replace(commit, 'b'.repeat(40)))).toThrow('exact certified SDK source');
	} finally { fixture.dispose(); }
});

test('missing or duplicate source markers and malformed Git object IDs fail projection', () => {
	expect(() => projectNpmReadme(source, 'main')).toThrow();
	expect(() => projectNpmReadme(source + source, commit)).toThrow();
	expect(() => projectNpmReadme('historical package documentation', commit)).toThrow();
});

test('older immutable npm receipts retain their original README admission rules', () => {
	const readPackaged = () => { throw new Error('Legacy receipts must not require the new marker'); };
	expect(() => verifyNpmReadme('historical package documentation', commit, readPackaged)).not.toThrow();
	expect(() => verifyNpmReadme(null, commit, readPackaged)).not.toThrow();
});
