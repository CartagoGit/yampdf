import { expect, test } from 'bun:test';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { BUILTIN_EXAMPLES } from '../src/client/examples.ui.ts';
import { BUILTIN_DATA_PRESETS, dataPresetManagerEntries, loadUserDataPresets } from '../src/client/data-presets.ui.ts';
import { dataPresetCapabilityState, RepeatPresetSelectionMemory } from '../src/client/data-preset-capability.ui.ts';
import { suggestDataPreset } from '../src/client/data-presets.ui.ts';
import { templateOperationWorkspaceState } from '../src/client/template-operation.model.ts';

const ROOT = `${import.meta.dir}/../../..`;

test('operation workspace follows compiled operation source and preserves every portable render template', async () => {
	const catalog = await compileCapabilityCatalog(ROOT);
	const render = catalog.operations.find(({ id }) => id === 'render')!;
	const merge = catalog.operations.find(({ id }) => id === 'merge')!;
	const save = catalog.operations.find(({ id }) => id === 'save')!;
	const renderState = templateOperationWorkspaceState(render, BUILTIN_EXAMPLES);
	expect(renderState.mode).toBe('render-templates');
	expect(renderState.templateIds).toHaveLength(18);
	expect(renderState.templateIds).toEqual(BUILTIN_EXAMPLES.map(({ id }) => id));
	expect(templateOperationWorkspaceState(merge, BUILTIN_EXAMPLES)).toMatchObject({ mode: 'pdf-transport', templateIds: [], showMergeAction: true });
	expect(templateOperationWorkspaceState(save, BUILTIN_EXAMPLES)).toMatchObject({ mode: 'pdf-transport', templateIds: [], showMergeAction: false });
	expect(templateOperationWorkspaceState(null, BUILTIN_EXAMPLES).templateIds).toHaveLength(18);
});

test('workspace selection reads portable source without mutating templates or operation records', async () => {
	const before = structuredClone(BUILTIN_EXAMPLES);
	const catalog = await compileCapabilityCatalog(ROOT);
	const merge = catalog.operations.find(({ id }) => id === 'merge')!;
	templateOperationWorkspaceState(merge, BUILTIN_EXAMPLES);
	expect(BUILTIN_EXAMPLES).toEqual(before);
	expect(BUILTIN_EXAMPLES.map(({ id }) => id)).toHaveLength(18);
});

test('data variants are catalog-derived repeat inputs and legacy saved presets retain repeat compatibility', async () => {
	const catalog = await compileCapabilityCatalog(ROOT);
	const repeat = catalog.operations.find(({ id }) => id === 'repeat')!;
	const render = catalog.operations.find(({ id }) => id === 'render')!;
	const all = BUILTIN_DATA_PRESETS;
	const repeatState = dataPresetCapabilityState(repeat, all);
	expect(repeatState.availability).toBe('available');
	expect(repeatState.presets.length).toBeGreaterThan(0);
	expect(repeatState.presets.every(({ capabilityOperationId }) => capabilityOperationId === 'repeat')).toBe(true);
	expect(dataPresetCapabilityState(render, all)).toMatchObject({ availability: 'no-source', presets: [] });
	expect(dataPresetCapabilityState(null, all)).toMatchObject({ availability: 'no-source', presets: [] });
	expect(dataPresetCapabilityState({ ...repeat, available: false }, all)).toMatchObject({ availability: 'unavailable', presets: [] });
	expect(dataPresetCapabilityState(repeat, [{ ...all[0]!, capabilityOperationId: 'render' }]).presets).toEqual([]);
	const presetsBeforeSelection = structuredClone(BUILTIN_DATA_PRESETS);
	dataPresetCapabilityState(render, BUILTIN_DATA_PRESETS);
	expect(BUILTIN_DATA_PRESETS).toEqual(presetsBeforeSelection);
	const managerActual = { data: [], callback: '' };
	expect(dataPresetManagerEntries(managerActual, [], null, render).map(({ id }) => id)).toEqual(['actual']);
	expect(dataPresetManagerEntries(managerActual, [], null, repeat).slice(1).every(({ record }) => record.capabilityOperationId === 'repeat')).toBe(true);

	const legacy = { id: 'legacy-repeat', name: { en: 'Legacy', es: 'Anterior' }, data: [{ item: 'A' }], callback: 'return { html: base.html };' };
	const storage = { get: () => JSON.stringify([legacy]), set: () => undefined };
	expect(loadUserDataPresets(storage)[0]?.capabilityOperationId).toBe('repeat');
	const invalidStorage = { get: () => JSON.stringify([{ ...legacy, id: 'legacy-invalid', capabilityOperationId: '' }]), set: () => undefined };
	expect(loadUserDataPresets(invalidStorage)).toEqual([]);
});

test('repeat preset identity survives catalog loading but clears when custom data is chosen or edited', async () => {
	const catalog = await compileCapabilityCatalog(ROOT);
	const render = catalog.operations.find(({ id }) => id === 'render')!;
	const repeat = catalog.operations.find(({ id }) => id === 'repeat')!;
	const memory = new RepeatPresetSelectionMemory();
	const suggested = suggestDataPreset('label');
	expect(suggested).toBe('product-label');
	memory.remember(suggested!);
	expect(dataPresetCapabilityState(null, BUILTIN_DATA_PRESETS).availability).toBe('no-source');
	expect(dataPresetCapabilityState(render, BUILTIN_DATA_PRESETS).availability).toBe('no-source');
	expect(memory.value).toBe('product-label');
	expect(dataPresetCapabilityState(repeat, BUILTIN_DATA_PRESETS).presets.some(({ id }) => id === memory.value)).toBe(true);
	memory.clear();
	expect(memory.value).toBeNull();
});
