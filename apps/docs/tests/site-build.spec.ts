import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(import.meta.dir, '../dist');

test('static docs output contains both locales and every route', () => {
	for (const route of ['', 'distribution', 'es', 'es/distribution']) {
		expect(existsSync(join(dist, route, 'index.html'))).toBe(true);
	}
	expect(existsSync(join(dist, 'assets/site-controls.ui.js'))).toBe(true);
	const spanish = readFileSync(join(dist, 'es/index.html'), 'utf8');
	expect(spanish).toContain('lang="es"');
	expect(spanish).toContain('Generación PDF');
});

test('base-path build keeps links and matrix facts inside the configured path', () => {
	const home = readFileSync(join(dist, 'index.html'), 'utf8');
	const matrix = readFileSync(join(dist, 'distribution/index.html'), 'utf8');
	expect(home).toContain('/yampdf/assets/site-controls.ui.js');
	expect(home).toContain('/yampdf/distribution/');
	expect(matrix).toContain('linux-x64-gnu');
});
