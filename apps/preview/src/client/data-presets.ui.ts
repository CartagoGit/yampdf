import dataVariantsRegistry from '../../templates/data-variants.registry.json';
import type { CoreOperationCapability } from '../../../../libs/capabilities/capability.model.ts';
import { dataPresetCapabilityState } from './data-preset-capability.ui.ts';
import { REPEAT_PRESETS } from './repeat-presets.ui.ts';
import {
	assertUniqueRecordName,
	createRecordId,
	findRecordNameCollision,
	normalizeLocalizedName,
	normalizeRecordName,
	type LocalizedName,
	type StorageAdapter,
} from './template-manager.ui.ts';

export interface DataPresetField {
	field: string;
	type: 'string' | 'number' | 'boolean' | 'page-size' | 'image';
	required?: boolean;
	label?: LocalizedName;
	help?: LocalizedName;
}

export interface DataPreset {
	id: string;
	name: LocalizedName;
	data: unknown[];
	callback: string;
	capabilityOperationId?: string;
	suggestedFor?: string[];
	templateId?: string;
	schema?: DataPresetField[];
	help?: LocalizedName;
	builtin?: boolean;
}

export interface DataPresetManagerEntry {
	id: string;
	kind: 'actual' | 'builtin' | 'saved';
	record: DataPreset;
}

export interface SaveDataPresetOptions {
	overwrite?: boolean;
}

const KEY = 'yampdf-data-presets';
const FIELD_TYPES = new Set<DataPresetField['type']>(['string', 'number', 'boolean', 'page-size', 'image']);
export const MAX_DATA_PRESET_ARCHIVE_BYTES = 2 * 1024 * 1024;
export const ACTUAL_DATA_PRESET_ID = 'actual';
export const DATA_PRESET_ARCHIVE_FORMAT = 'yampdf-data-presets';
export const DATA_PRESET_ARCHIVE_VERSION = 1;
export const DATA_VARIANT_REGISTRY_FORMAT = 'yampdf-data-variants';
export const DATA_VARIANT_REGISTRY_VERSION = 1;

interface DataVariantRegistry {
	format: string;
	version: number;
	projection: string;
	capabilityOperationId?: string;
	variants: Array<{
		id: string;
		templateId: string;
		name: LocalizedName;
		suggestedFor: string[];
		data: unknown[];
		schema?: unknown[];
		help?: LocalizedName;
	}>;
}

function copyData(data: unknown[]): unknown[] {
	return JSON.parse(JSON.stringify(data)) as unknown[];
}

function copyLocalizedName(value: LocalizedName | undefined): LocalizedName | undefined {
	return value ? { ...value } : undefined;
}

function copySchema(schema: readonly DataPresetField[] | undefined): DataPresetField[] | undefined {
	return schema?.map((field) => ({
		...field,
		label: copyLocalizedName(field.label),
		help: copyLocalizedName(field.help),
	}));
}

function copyPreset(preset: DataPreset): DataPreset {
	return {
		...preset,
		data: copyData(preset.data),
		suggestedFor: preset.suggestedFor ? [...preset.suggestedFor] : undefined,
		schema: copySchema(preset.schema),
		help: copyLocalizedName(preset.help),
		name: { ...preset.name },
	};
}

function normalizeSchema(value: unknown): DataPresetField[] | null | undefined {
	if (value === undefined) return undefined;
	if (!Array.isArray(value)) return null;
	const fields: DataPresetField[] = [];
	for (const candidate of value) {
		if (!candidate || typeof candidate !== 'object') return null;
		const raw = candidate as Partial<DataPresetField>;
		if (typeof raw.field !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_.-]*$/.test(raw.field)) return null;
		if (typeof raw.type !== 'string' || !FIELD_TYPES.has(raw.type as DataPresetField['type'])) return null;
		const label = raw.label === undefined ? undefined : normalizeLocalizedName(raw.label);
		const help = raw.help === undefined ? undefined : normalizeLocalizedName(raw.help);
		if (label === null || help === null) return null;
		fields.push({
			field: raw.field,
			type: raw.type as DataPresetField['type'],
			...(raw.required === true ? { required: true } : {}),
			...(label ? { label } : {}),
			...(help ? { help } : {}),
		});
	}
	return fields;
}

function normalizeDataPreset(value: unknown): DataPreset | null {
	if (!value || typeof value !== 'object') return null;
	const raw = value as Partial<DataPreset>;
	const name = normalizeLocalizedName(raw.name);
	if (!name || !Array.isArray(raw.data) || typeof raw.callback !== 'string') return null;
	if (!normalizeRecordName(name.en) || !normalizeRecordName(name.es) || !raw.callback.trim()) return null;
	const schema = normalizeSchema(raw.schema);
	const help = raw.help === undefined ? undefined : normalizeLocalizedName(raw.help);
	if (schema === null || help === null) return null;
	const capabilityOperationId = raw.capabilityOperationId === undefined
		? 'repeat'
		: typeof raw.capabilityOperationId === 'string' && /^[a-z][A-Za-z0-9]*$/.test(raw.capabilityOperationId)
			? raw.capabilityOperationId
			: null;
	if (capabilityOperationId === null) return null;
	try {
		return {
			id: typeof raw.id === 'string' && raw.id ? raw.id : createRecordId('data'),
			name,
			data: copyData(raw.data),
			callback: raw.callback,
			capabilityOperationId,
			suggestedFor: Array.isArray(raw.suggestedFor)
				? raw.suggestedFor.filter((item): item is string => typeof item === 'string' && item.length > 0)
				: undefined,
			...(typeof raw.templateId === 'string' && raw.templateId ? { templateId: raw.templateId } : {}),
			...(schema ? { schema } : {}),
			...(help ? { help } : {}),
			builtin: false,
		};
	} catch {
		return null;
	}
}

const legacyPresets: DataPreset[] = REPEAT_PRESETS.map((preset) => ({
	id: preset.id,
	name: { ...preset.name },
	data: copyData(preset.data),
	callback: preset.template,
	capabilityOperationId: 'repeat',
	suggestedFor: [...preset.suggestedFor],
	schema: copySchema(preset.schema),
	help: { ...preset.help },
	builtin: true,
}));

const registry = dataVariantsRegistry as DataVariantRegistry;
if (registry.format !== DATA_VARIANT_REGISTRY_FORMAT
	|| registry.version !== DATA_VARIANT_REGISTRY_VERSION
	|| typeof registry.projection !== 'string'
	|| !registry.projection.trim()
	|| (registry.capabilityOperationId !== undefined && (typeof registry.capabilityOperationId !== 'string' || !/^[a-z][A-Za-z0-9]*$/.test(registry.capabilityOperationId)))
	|| !Array.isArray(registry.variants)) {
	throw new Error('Invalid YamPdf data variant registry');
}

const registryPresets: DataPreset[] = registry.variants.map((variant) => {
	const schema = normalizeSchema(variant.schema);
	const help = normalizeLocalizedName(variant.help);
	if (schema === null || help === null || !variant.id || !variant.templateId || !variant.name?.en || !variant.name?.es || !Array.isArray(variant.data)) {
		throw new Error(`Invalid YamPdf data variant ${variant.id ?? 'unknown'}`);
	}
	return {
		id: variant.id,
		templateId: variant.templateId,
		name: normalizeLocalizedName(variant.name)!,
		data: copyData(variant.data),
		callback: registry.projection,
		capabilityOperationId: registry.capabilityOperationId ?? 'repeat',
		suggestedFor: Array.isArray(variant.suggestedFor) ? [...variant.suggestedFor] : [variant.templateId],
		...(schema ? { schema } : {}),
		...(help ? { help } : {}),
		builtin: true,
	};
});

export const BUILTIN_DATA_PRESETS: readonly DataPreset[] = [...legacyPresets, ...registryPresets];

// Snapshot only the callback text shipped with the application. Imported
// presets cannot obtain trust by copying an ID or claiming to be built in.
const bundledCallbacks = new Set(BUILTIN_DATA_PRESETS.map(preset => preset.callback));

export function requiresProjectionConsent(runtime: import('./projection-adapter.ui.ts').ProjectionRuntime, source: string): boolean {
	if (runtime === 'c-job') return false;
	return (runtime !== 'browser-js' && runtime !== 'browser-ts') || !bundledCallbacks.has(source);
}

export function loadUserDataPresets(storage: StorageAdapter): DataPreset[] {
	try {
		const raw = storage.get(KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		const records: DataPreset[] = [];
		const ids = new Set([...BUILTIN_DATA_PRESETS.map((preset) => preset.id), ACTUAL_DATA_PRESET_ID]);
		for (const candidate of parsed) {
			const normalized = normalizeDataPreset(candidate);
			if (!normalized || ids.has(normalized.id)) continue;
			if (findRecordNameCollision([...BUILTIN_DATA_PRESETS, ...records], normalized.name)) continue;
			ids.add(normalized.id);
			records.push(normalized);
		}
		return records;
	} catch {
		return [];
	}
}

export function saveUserDataPreset(
	storage: StorageAdapter,
	preset: Omit<DataPreset, 'id' | 'builtin'>,
	options: SaveDataPresetOptions = {},
): DataPreset {
	const normalized = normalizeDataPreset(preset);
	if (!normalized) throw new Error('Invalid YamPdf data preset');
	const records = loadUserDataPresets(storage);
	const collision = findRecordNameCollision([...BUILTIN_DATA_PRESETS, ...records], normalized.name);
	if (collision && options.overwrite && !collision.builtin) return updateUserDataPreset(storage, collision.id, preset)!;
	assertUniqueRecordName([...BUILTIN_DATA_PRESETS, ...records], normalized.name, 'data preset');
	normalized.id = createRecordId('data');
	records.push(normalized);
	storage.set(KEY, JSON.stringify(records));
	return copyPreset(normalized);
}

export function updateUserDataPreset(
	storage: StorageAdapter,
	id: string,
	preset: Omit<DataPreset, 'id' | 'builtin'>,
): DataPreset | null {
	const records = loadUserDataPresets(storage);
	const index = records.findIndex((record) => record.id === id);
	if (index === -1) return null;
	const normalized = normalizeDataPreset({ ...preset, id });
	if (!normalized) throw new Error('Invalid YamPdf data preset');
	assertUniqueRecordName([...BUILTIN_DATA_PRESETS, ...records], normalized.name, 'data preset', id);
	records[index] = normalized;
	storage.set(KEY, JSON.stringify(records));
	return copyPreset(normalized);
}

export function deleteUserDataPreset(storage: StorageAdapter, id: string): void {
	storage.set(KEY, JSON.stringify(loadUserDataPresets(storage).filter((preset) => preset.id !== id)));
}

export function exportUserDataPresets(storage: StorageAdapter): string {
	return JSON.stringify({
		format: DATA_PRESET_ARCHIVE_FORMAT,
		version: DATA_PRESET_ARCHIVE_VERSION,
		exportedAt: new Date().toISOString(),
		presets: loadUserDataPresets(storage),
	}, null, 2);
}

function parseDataPresetCandidates(source: string): { candidates: unknown[]; presets: DataPreset[] } {
	if (new TextEncoder().encode(source).byteLength > MAX_DATA_PRESET_ARCHIVE_BYTES) {
		throw new Error('YamPdf data preset archive exceeds 2 MB');
	}
	const parsed = JSON.parse(source) as unknown;
	const candidates = Array.isArray(parsed)
		? parsed
		: parsed && typeof parsed === 'object' && Array.isArray((parsed as { presets?: unknown }).presets)
			? (parsed as { presets: unknown[] }).presets
			: null;
	if (!candidates) throw new Error('Invalid YamPdf data preset archive');
	const presets = candidates.map(normalizeDataPreset).filter((preset): preset is DataPreset => preset !== null);
	if (presets.length === 0 && candidates.length > 0) throw new Error('No valid YamPdf data presets found');
	return { candidates, presets };
}

export function parseDataPresetArchive(source: string): DataPreset[] {
	return parseDataPresetCandidates(source).presets.map(copyPreset);
}

function dataPresetSignature(preset: DataPreset): string {
	return JSON.stringify([
		preset.name,
		preset.data,
		preset.callback,
		preset.suggestedFor ?? [],
		preset.templateId ?? '',
		preset.schema ?? [],
		preset.help ?? null,
	]);
}

export function importUserDataPresets(
	storage: StorageAdapter,
	source: string,
	options: SaveDataPresetOptions = {},
): { imported: number; skipped: number } {
	const { candidates, presets } = parseDataPresetCandidates(source);
	const records = loadUserDataPresets(storage);
	const signatures = new Set(records.map(dataPresetSignature));
	let imported = 0;
	let skipped = candidates.length - presets.length;
	for (const candidate of presets) {
		const signature = dataPresetSignature(candidate);
		if (signatures.has(signature)) { skipped++; continue; }
		const collision = findRecordNameCollision([...BUILTIN_DATA_PRESETS, ...records], candidate.name);
		if (collision && (!options.overwrite || collision.builtin)) { skipped++; continue; }
		if (collision) {
			const index = records.findIndex((record) => record.id === collision.id);
			signatures.delete(dataPresetSignature(records[index]!));
			candidate.id = collision.id;
			records[index] = candidate;
		} else {
			candidate.id = createRecordId('data');
			records.push(candidate);
		}
		signatures.add(signature);
		imported++;
	}
	storage.set(KEY, JSON.stringify(records));
	return { imported, skipped };
}

export function allDataPresets(storage: StorageAdapter): DataPreset[] {
	return [...BUILTIN_DATA_PRESETS.map(copyPreset), ...loadUserDataPresets(storage).map(copyPreset)];
}

export function compatibleDataPresets(presets: readonly DataPreset[], templateId: string | null): DataPreset[] {
	if (!templateId) return presets.map(copyPreset);
	return presets
		.filter((preset) => {
			const suggestedFor = preset.suggestedFor ?? [];
			if (!suggestedFor.length && !preset.templateId) return true;
			return preset.templateId === templateId || suggestedFor.includes(templateId);
		})
		.map(copyPreset);
}

export function dataPresetManagerEntries(
	actual: Omit<DataPreset, 'id' | 'builtin' | 'name'>,
	saved: readonly DataPreset[],
	templateId: string | null = null,
	operation?: CoreOperationCapability | null,
): DataPresetManagerEntry[] {
	const actualRecord: DataPreset = {
		...actual,
		id: ACTUAL_DATA_PRESET_ID,
		name: { en: 'Undefined', es: 'Sin definir', fr: 'Non défini', pt: 'Por definir' },
		builtin: false,
		data: copyData(actual.data),
	};
	const candidates = operation === undefined
		? [...BUILTIN_DATA_PRESETS, ...saved]
		: dataPresetCapabilityState(operation, [...BUILTIN_DATA_PRESETS, ...saved]).presets;
	const builtin = compatibleDataPresets(candidates.filter(({ builtin: isBuiltin }) => isBuiltin), templateId);
	const compatibleSaved = compatibleDataPresets(candidates.filter(({ builtin: isBuiltin }) => !isBuiltin), templateId);
	return [
		{ id: ACTUAL_DATA_PRESET_ID, kind: 'actual', record: actualRecord },
		...builtin.map((record) => ({ id: record.id, kind: 'builtin' as const, record })),
		...compatibleSaved.map((record) => ({ id: record.id, kind: 'saved' as const, record })),
	];
}

export function findDataPreset(storage: StorageAdapter, id: string): DataPreset | null {
	return allDataPresets(storage).find((preset) => preset.id === id) ?? null;
}

export function suggestDataPreset(exampleId: string): string | null {
	return BUILTIN_DATA_PRESETS.find((preset) => preset.suggestedFor?.includes(exampleId))?.id ?? null;
}
