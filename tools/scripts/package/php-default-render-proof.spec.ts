import { expect, test } from 'bun:test';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { ROOT } from '../release/engine/git.helper.ts';
import { producePhpDefaultRenderProof, runPhpProofToolbox } from './php-default-render-proof.script.ts';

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
