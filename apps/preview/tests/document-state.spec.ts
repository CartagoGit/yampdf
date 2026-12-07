import { describe, expect, test } from 'bun:test';
import {
	DEFAULT_DOCUMENT_STATE,
	DocumentStateStore,
	fingerprintDocument,
	migrateRepeatState,
	repeatModeForState,
} from '../src/client/document-state.model.ts';

describe('preview document state', () => {
	test('normalizes repeat options from legacy operation values', () => {
		expect(migrateRepeatState({ operation: 'off', repeatCount: 3 })).toEqual({
			repeatEnabled: false,
			repeatCount: 3,
			repeatOrder: 'sequential',
		});
		expect(migrateRepeatState({ operation: 'count', repeatCount: 0 })).toEqual({
			repeatEnabled: true,
			repeatCount: 1,
			repeatOrder: 'sequential',
		});
		expect(migrateRepeatState({ repeatEnabled: true, repeatCount: 12, repeatOrder: 'interleaved' })).toEqual({
			repeatEnabled: true,
			repeatCount: 12,
			repeatOrder: 'interleaved',
		});
	});

	test('derives single, count and data modes from one complete state', () => {
		const store = new DocumentStateStore({ repeatEnabled: false, dataJson: '[]', projection: '' });
		expect(repeatModeForState(store.read())).toBe('off');
		store.update({ repeatEnabled: true });
		expect(repeatModeForState(store.read())).toBe('count');
		store.update({ projection: 'return { html: item.html };', dataJson: '[{"html":"x"}]' });
		expect(repeatModeForState(store.read())).toBe('data');
	});

	test('returns immutable snapshots and advances one revision per mutation', () => {
		const store = new DocumentStateStore({ html: '<main>Initial</main>' });
		const before = store.read();
		store.update({ html: '<main>Changed</main>' });
		expect(before.html).toBe('<main>Initial</main>');
		expect(store.read().html).toBe('<main>Changed</main>');
		expect(store.version).toBe(1);
		expect(Object.isFrozen(store.read())).toBe(true);
	});

	test('derives template dirty state from the complete PDF-producing snapshot', () => {
		const store = new DocumentStateStore();
		store.applyTemplate('invoice', { html: '<main>Invoice</main>', css: 'main{color:navy}', size: 'A4' });
		expect(store.templateDirty).toBe(false);
		store.update({ css: 'main{color:red}' });
		expect(store.templateDirty).toBe(true);
		store.update({ livePreview: false });
		expect(store.templateDirty).toBe(true);
	});

	test('keeps template and data-preset dirty state independent', () => {
		const store = new DocumentStateStore();
		store.applyTemplate('catalog', {
			html: '<main>${item.name}</main>',
			dataJson: '[{"name":"A"}]',
			projection: 'return { html: `<p>${item.name}</p>` };',
			projectionRuntime: 'web-ts',
		});
		store.applyDataPreset('catalog-data', {
			dataJson: '[{"name":"A"}]',
			projection: 'return { html: `<p>${item.name}</p>` };',
			projectionRuntime: 'web-ts',
		});
		expect(store.templateDirty).toBe(false);
		expect(store.dataPresetDirty).toBe(false);
		store.update({ dataJson: '[{"name":"B"}]' });
		expect(store.dataPresetDirty).toBe(true);
		expect(store.templateDirty).toBe(true);
	});

	test('fingerprints normalize repeat count while preserving relevant document fields', () => {
		const first = { ...DEFAULT_DOCUMENT_STATE, repeatCount: 1.2 };
		const second = { ...DEFAULT_DOCUMENT_STATE, repeatCount: 1.8 };
		expect(fingerprintDocument(first)).toBe(fingerprintDocument(second));
		expect(fingerprintDocument({ ...first, size: ['74mm', '52mm'] }))
			.not.toBe(fingerprintDocument(first));
	});

	test('invalidates a captured token as soon as newer input wins', () => {
		const store = new DocumentStateStore({ html: '<main>First</main>' });
		const firstRender = store.capture();
		store.update({ html: '<main>Second</main>' });
		const secondRender = store.capture();
		expect(store.isCurrent(firstRender)).toBe(false);
		expect(store.isCurrent(secondRender)).toBe(true);
	});

	test('rapid template selection leaves only the latest baseline current', () => {
		const store = new DocumentStateStore();
		store.applyTemplate('first', { html: '<main>First</main>' });
		const stale = store.capture();
		store.applyTemplate('second', { html: '<main>Second</main>' });
		expect(store.isCurrent(stale)).toBe(false);
		expect(store.read().templateId).toBe('second');
		expect(store.read().html).toBe('<main>Second</main>');
		expect(store.templateDirty).toBe(false);
	});
});
