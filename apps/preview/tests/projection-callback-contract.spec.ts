import { expect, test } from 'bun:test';
import {
	PROJECTION_CALLBACK_ARGUMENT_NAMES,
	projectionCallbackContract,
} from '../src/domain/projection-callback.contract.ts';
import { resolveBrowserProjection, validateProjectionDraft } from '../src/client/projection-adapter.ui.ts';

test('projection callback argument names are shared and labels match each language', () => {
	expect(PROJECTION_CALLBACK_ARGUMENT_NAMES).toEqual(['item', 'index', 'asset', 'base']);
	for (const runtime of ['browser-ts', 'browser-js', 'server-ts', 'server-js', 'server-python'] as const) {
		expect(projectionCallbackContract(runtime)).toEqual({
			argumentNames: PROJECTION_CALLBACK_ARGUMENT_NAMES,
			displayLabels: ['item', 'index', 'asset', 'base'],
		});
	}
	expect(projectionCallbackContract('server-php')?.displayLabels).toEqual(['$item', '$index', '$asset', '$base']);
	expect(projectionCallbackContract('c-job')).toBeNull();
});

test('browser parsing and execution use the shared arguments while C job mode has no callback', () => {
	const valid = validateProjectionDraft('browser-js', '[{"html":"hello"}]', 'return { html: item.html, size: base.size, marker: asset("mark") };');
	expect(valid).toMatchObject({ ok: true, data: [{ html: 'hello' }] });

	const job = resolveBrowserProjection('browser-js', {
		data: [{ html: 'hello' }],
		code: 'return { html: item.html + index, marker: asset("mark"), size: base.size };',
		baseDocument: { size: 'A4' },
		asset: (reference) => `resolved:${reference}`,
	});
	expect(job.documents).toHaveLength(1);
	expect(job.documents[0]).toMatchObject({ html: 'hello0', marker: 'resolved:mark', size: 'A4' });

	// C consumes a neutral job and deliberately treats callback text as inert.
	expect(validateProjectionDraft('c-job', '[{}]', "throw new Error('must stay inert')")).toEqual({ ok: true, data: [{}] });
});
