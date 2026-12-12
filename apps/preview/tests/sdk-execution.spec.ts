import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { selectSdkExecution } from '../src/domain/sdk-execution.model.ts';

const catalog = await compileCapabilityCatalog(resolve(import.meta.dir, '../../..'));

test('selects only catalog-backed public SDK entrypoints for neutral rendering', () => {
	for (const [language, binding, runtime, neutralEntrypoint] of [
		['ts', 'ts', 'node', 'renderJob'],
		['js', 'ts', 'node', 'renderJob'],
		['php', 'php', 'php', 'renderJob'],
		['python', 'python', 'python', 'render_job'],
	] as const) {
		for (const operation of ['render', 'renderBatch', 'repeat']) {
			expect(selectSdkExecution(catalog, language, operation)).toEqual({ ok: true, target: { language, binding, runtime, neutralEntrypoint } });
		}
	}
});

test('explicitly refuses example-only, browser and C options and non-render operations', () => {
	for (const language of ['go', 'dotnet', 'java', 'web-ts', 'web-js', 'c', 'unknown']) {
		expect(selectSdkExecution(catalog, language, 'render')).toEqual({ ok: false, code: 'UNSUPPORTED_SDK_EXECUTION' });
	}
	for (const operation of ['merge', 'signPdf', 'constructor', 'unknown']) {
		expect(selectSdkExecution(catalog, 'ts', operation)).toEqual({ ok: false, code: 'UNSUPPORTED_SDK_OPERATION' });
	}
});
