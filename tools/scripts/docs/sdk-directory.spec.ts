import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../release/engine/registry.helper.ts';
import { renderDirectory, updateDirectory } from './sdk-directory.script.ts';

test('the repository lists public SDKs with their own guides and accessible Pages routes', () => {
	const directory = renderDirectory();
	expect(directory).toContain('https://central.sonatype.com/artifact/io.github.cartagogit/yampdf-java');
	expect(directory).toContain('https://rubygems.org/gems/yampdf');
	expect(directory).toContain('product/yampdf/bindings/c/README.md');
	expect(directory).toContain('https://cartagogit.github.io/yampdf/playground/');
	expect(directory).not.toContain('127.0.0.1');
	const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
	expect(updateDirectory(readme)).toBe(readme);
	expect(updateDirectory(readme.replace(directory, directory.replace('rubygems.org', 'invalid.example')))).toBe(readme);
});

test('missing, reversed and duplicate boundaries are rejected', () => {
	for (const text of ['', '<!-- sdk-directory:end --><!-- sdk-directory:start -->', renderDirectory().repeat(2)]) {
		expect(() => updateDirectory(text)).toThrow('exactly one SDK directory');
	}
});
