export type StyleLanguage = 'css' | 'scss' | 'sass' | 'less';

export interface LocalizedName {
	en: string;
	es: string;
}

export interface StorageAdapter {
	get(key: string): string | null;
	set(key: string, value: string): void;
}

export type TemplateProjectionRuntime = 'ts' | 'js' | 'web-ts' | 'web-js' | 'php' | 'python' | 'c';
export type TemplateOperation = 'off' | 'count' | 'data';
export type TemplateRepeatOrder = 'sequential' | 'interleaved';

export interface TemplateRecord {
	id: string;
	name: LocalizedName;
	html: string;
	css: string;
	styleType?: StyleLanguage;
	size: string | [string, string];
	dataJson?: string;
	projection?: string;
	projectionRuntime?: TemplateProjectionRuntime;
	operation?: TemplateOperation;
	repeatEnabled?: boolean;
	repeatOrder?: TemplateRepeatOrder;
	repeatCount?: number;
	mediaArchive?: string;
	dataVariants?: {
		registry: string;
		ids: string[];
	};
	builtin?: boolean;
}

export interface TemplateManagerEntry<T extends { id: string; name: LocalizedName; builtin?: boolean }> {
	id: string;
	kind: 'actual' | 'builtin' | 'saved';
	record: T;
}

export const ACTUAL_TEMPLATE_ID = 'actual';

export class DuplicateRecordNameError extends Error {
	readonly conflictId: string;

	constructor(recordType: string, conflictId: string) {
		super(`A ${recordType} with this name already exists`);
		this.name = 'DuplicateRecordNameError';
		this.conflictId = conflictId;
	}
}

export function normalizeRecordName(value: string): string {
	return value.normalize('NFKC').trim().toUpperCase();
}

function normalizedNames(name: LocalizedName): Set<string> {
	return new Set([name.en, name.es].map(normalizeRecordName).filter(Boolean));
}

export function findRecordNameCollision<T extends { id: string; name: LocalizedName }>(
	records: readonly T[],
	name: LocalizedName,
	excludeId?: string,
): T | undefined {
	const incoming = normalizedNames(name);
	return records.find((record) => record.id !== excludeId
		&& [...normalizedNames(record.name)].some((candidate) => incoming.has(candidate)));
}

export function assertUniqueRecordName<T extends { id: string; name: LocalizedName }>(
	records: readonly T[],
	name: LocalizedName,
	recordType: string,
	excludeId?: string,
): void {
	const collision = findRecordNameCollision(records, name, excludeId);
	if (collision) throw new DuplicateRecordNameError(recordType, collision.id);
}

export function createRecordId(prefix: string): string {
	const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
	return `${prefix}-${random}`;
}

export function templateManagerEntries(
	actual: Omit<TemplateRecord, 'id' | 'builtin' | 'name'>,
	saved: readonly TemplateRecord[],
): TemplateManagerEntry<TemplateRecord>[] {
	const actualRecord: TemplateRecord = {
		...actual,
		id: ACTUAL_TEMPLATE_ID,
		name: { en: 'Actual', es: 'Actual' },
	};
	return [
		{ id: ACTUAL_TEMPLATE_ID, kind: 'actual', record: actualRecord },
		...saved
			.filter((record) => !record.builtin)
			.map((record) => ({ id: record.id, kind: 'saved' as const, record })),
	];
}
