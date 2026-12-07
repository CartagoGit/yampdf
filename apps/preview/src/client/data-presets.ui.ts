import { REPEAT_PRESETS } from './repeat-presets.ui.ts';
import {
	assertUniqueRecordName,
	createRecordId,
	findRecordNameCollision,
	normalizeRecordName,
	type LocalizedName,
	type StorageAdapter,
} from './template-manager.ui.ts';

export interface DataPreset {
	id: string;
	name: LocalizedName;
	data: unknown[];
	callback: string;
	suggestedFor?: string[];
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
export const ACTUAL_DATA_PRESET_ID = 'actual';
export const DATA_PRESET_ARCHIVE_FORMAT = 'yampdf-data-presets';
export const DATA_PRESET_ARCHIVE_VERSION = 1;

function copyData(data: unknown[]): unknown[] {
	return JSON.parse(JSON.stringify(data)) as unknown[];
}

function copyPreset(preset: DataPreset): DataPreset {
	return {
		...preset,
		data: copyData(preset.data),
		suggestedFor: preset.suggestedFor ? [...preset.suggestedFor] : undefined,
		name: { ...preset.name },
	};
}

function normalizeDataPreset(value: unknown): DataPreset | null {
	if (!value || typeof value !== 'object') return null;
	const raw = value as Partial<DataPreset>;
	if (!raw.name || typeof raw.name.en !== 'string' || typeof raw.name.es !== 'string') return null;
	if (!Array.isArray(raw.data) || typeof raw.callback !== 'string') return null;
	const name = {
		en: raw.name.en.normalize('NFKC').trim(),
		es: raw.name.es.normalize('NFKC').trim(),
	};
	if (!normalizeRecordName(name.en) || !normalizeRecordName(name.es) || !raw.callback.trim()) return null;
	try {
		return {
			id: typeof raw.id === 'string' && raw.id ? raw.id : createRecordId('data'),
			name,
			data: copyData(raw.data),
			callback: raw.callback,
			suggestedFor: Array.isArray(raw.suggestedFor)
				? raw.suggestedFor.filter((item): item is string => typeof item === 'string')
				: undefined,
			builtin: false,
		};
	} catch {
		return null;
	}
}

export const BUILTIN_DATA_PRESETS: readonly DataPreset[] = REPEAT_PRESETS.map((preset) => ({
	id: preset.id,
	name: { ...preset.name },
	data: copyData(preset.data),
	callback: preset.template,
	suggestedFor: [...preset.suggestedFor],
	builtin: true,
}));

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
	return JSON.stringify([preset.name, preset.data, preset.callback, preset.suggestedFor ?? []]);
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
		.filter((preset) => !preset.suggestedFor?.length || preset.suggestedFor.includes(templateId))
		.map(copyPreset);
}

export function dataPresetManagerEntries(
	actual: Omit<DataPreset, 'id' | 'builtin' | 'name'>,
	saved: readonly DataPreset[],
	templateId: string | null = null,
): DataPresetManagerEntry[] {
	const actualRecord: DataPreset = {
		...actual,
		id: ACTUAL_DATA_PRESET_ID,
		name: { en: 'Undefined', es: 'Sin definir' },
		builtin: false,
		data: copyData(actual.data),
	};
	const builtin = compatibleDataPresets(BUILTIN_DATA_PRESETS, templateId);
	const compatibleSaved = compatibleDataPresets(saved, templateId);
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
