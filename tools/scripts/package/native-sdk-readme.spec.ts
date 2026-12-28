import { expect, test } from 'bun:test';
import registry from '../../../releases/components.json';
import { nativeSdkReadme } from './native-sdk-readme.service.ts';

test('native archive documentation binds public guidance and both C and C++ examples to the release', () => {
	const commit = 'a'.repeat(40);
	const readme = nativeSdkReadme('0.17.2', 0, commit);
	const repository = 'https://github.com/CartagoGit/yampdf';
	expect(readme).toContain('# YamPdf C and C++ SDK 0.17.2');
	expect(readme).toContain('Linux x86-64 glibc');
	expect(readme).toContain('https://cartagogit.github.io/yampdf/distribution/');
	expect(readme).toContain(`${repository}/blob/${commit}/product/yampdf/core/include/yampdf.h`);
	expect(readme).toContain(`${repository}/tree/${commit}/product/yampdf/core/tests/fixtures/native-sdk`);
	expect(readme).toContain(`${repository}/blob/${commit}/docs/packaging.md`);
	expect(readme).toContain('find_package(YamPdf CONFIG REQUIRED)');
	expect(readme).toContain('sha256sum --check SHA256SUMS');
	expect(registry.components.core.productionInputs).toContain('tools/scripts/package/native-sdk-readme.service.ts');
});
