import { expect, test } from 'bun:test';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { ROOT } from '../release/engine/git.helper.ts';
import { assertOneA5Page, assertRenderedText, producePhpDefaultRenderProof, runPhpProofToolbox } from './php-default-render-proof.script.ts';

test('A5 proof accepts rounded and fractional PDF point geometry', () => {
	expect(() => assertOneA5Page('Pages:           1\nPage size:       420 x 595 pts (A5)\n')).not.toThrow();
	expect(() => assertOneA5Page('Pages:           1\nPage size:       419.53 x 595.28 pts (A5)\n')).not.toThrow();
});

test('A5 proof rejects wrong page count, geometry, orientation and missing measurements', () => {
	for (const info of [
		'Pages: 2\nPage size: 420 x 595 pts (A5)\n',
		'Pages: 1\nPage size: 595 x 842 pts (A4)\n',
		'Pages: 1\nPage size: 595 x 420 pts (A5)\n',
		'Pages: 1\nPage size: 422 x 595 pts\n',
		'Pages: 1\n',
	]) expect(() => assertOneA5Page(info)).toThrow('not one A5 page');
});

test('text oracle accepts layout wrapping and rejects missing content', () => {
	expect(() => assertRenderedText('YamPdf isolated\nComposer default render\nqualification\f', 'YamPdf isolated Composer default render qualification')).not.toThrow();
	expect(() => assertRenderedText('YamPdf isolated Composer', 'YamPdf isolated Composer default render qualification')).toThrow('Default HTML text oracle failed');
});

test('cold proof requires explicit download authorization before creating a consumer', async () => {
	await expect(producePhpDefaultRenderProof(ROOT, false)).rejects.toThrow('Explicit --allow-downloads');
});

test('actual toolbox consumer has private caches and no inherited worker, renderer or Composer credentials', () => {
	const scratch = createRepositoryFixture(ROOT);
	const previous = process.env.YAMPDF_ENGINE;
	process.env.YAMPDF_ENGINE = '/untrusted/host-browser';
	try {
		for (const name of ['consumer', 'home', 'runtime-cache', 'runtime-tmp', 'composer-home']) mkdirSync(join(scratch, name));
		const result = runPhpProofToolbox(scratch, ['php', '-r', `
			foreach (['YAMPDF_ENGINE', 'YAMPDF_CHROME', 'YAMPDF_WORKER', 'YAMPDF_HOME', 'YAMPDF_ENGINE_POLICY'] as $name) {
				if (getenv($name) !== false) exit(1);
			}
			if (getenv('HOME') !== '/proof/home' || getenv('XDG_CACHE_HOME') !== '/proof/runtime-cache'
				|| getenv('COMPOSER_AUTH') !== '{}' || getenv('COMPOSER_DISABLE_NETWORK') !== '1') exit(2);
			if (glob('/proof/runtime-cache/*')) exit(3);
			echo 'isolated';
		`], false);
		expect(result.toString()).toBe('isolated');
	} finally {
		if (previous === undefined) delete process.env.YAMPDF_ENGINE; else process.env.YAMPDF_ENGINE = previous;
		rmSync(scratch, { recursive: true, force: true });
	}
}, 30_000);
