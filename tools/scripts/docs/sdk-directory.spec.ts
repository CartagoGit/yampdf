import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { ROOT } from '../release/engine/registry.helper.ts';
import { renderDirectory, updateDirectory } from './sdk-directory.script.ts';

test('the repository lists public SDKs with their own guides and accessible Pages routes', () => {
	const directory = renderDirectory();
	expect(directory).toContain('https://central.sonatype.com/artifact/io.github.cartagogit/yampdf-java');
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

test('both integration plans route readers to the generated SDK directory and compatibility evidence', () => {
	const directory = renderDirectory();
	const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
	expect(readme).toContain('## Install YamPdf\n\n' + directory);
	for (const guide of ['java', 'ruby']) {
		const path = 'product/yampdf/bindings/' + guide + '/README.md';
		expect(directory).toContain('](' + path + ')');
		expect(readFileSync(join(ROOT, path), 'utf8')).toContain('# YamPdf');
	}
	for (const file of ['04-integrations.md', 'es/04-integraciones.md']) {
		const path = join(ROOT, 'docs/planning', file);
		const plan = readFileSync(path, 'utf8');
		const prefix = relative(dirname(path), ROOT).split(sep).join('/') + '/';
		for (const target of ['README.md#install-yampdf', 'docs/planning/support-matrix.json', 'releases/distribution.json']) {
			expect(plan).toContain('](' + prefix + target + ')');
			expect(readFileSync(join(ROOT, target.split('#')[0]!), 'utf8').length).toBeGreaterThan(0);
		}
	}
});

test('runtime support does not duplicate package status and the Ruby guide links its public gem', () => {
	const matrix = JSON.parse(readFileSync(join(ROOT, 'docs/planning/support-matrix.json'), 'utf8'));
	for (const binding of matrix.bindings) expect(binding).not.toHaveProperty('stage');

	const guide = readFileSync(join(ROOT, 'product/yampdf/bindings/ruby/README.md'), 'utf8');
	const gem = 'https://rubygems.org/gems/yampdf';
	expect(renderDirectory()).toContain('](' + gem + ')');
	expect(guide).toContain('](' + gem + ')');
	expect(guide).toContain('gem install yampdf');
	expect(guide).not.toContain('being qualified for its first release');
});
