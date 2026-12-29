import { PREVIEW_LINK_LOCALES, type PreviewLinkLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';
import type { ImageOptimizationPolicy } from './image-optimization.model.ts';
import {
	createNeutralPublicationIdentity,
	createTemplatePublicationIdentity,
	type PublicationIdentity,
} from './publication-identity.model.ts';

export type StyleLanguage = 'css' | 'scss' | 'sass' | 'less';

/** Existing user archives only require their original two names. */
export type LocalizedName = Record<'en' | 'es', string> & Partial<Record<PreviewLinkLocale, string>>;

export function normalizeLocalizedName(value: unknown): LocalizedName | null {
	if (!value || typeof value !== 'object') return null;
	const raw = value as Partial<Record<PreviewLinkLocale, unknown>>;
	if (typeof raw.en !== 'string' || typeof raw.es !== 'string') return null;
	const name: LocalizedName = { en: '', es: '' };
	for (const locale of PREVIEW_LINK_LOCALES) {
		const text = raw[locale];
		if (typeof text === 'string') name[locale] = text.normalize('NFKC').trim();
	}
	return name;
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
	templateId?: string;
	name: LocalizedName;
	html: string;
	css: string;
	styleType?: StyleLanguage;
	size: string | [string, string];
	imageOptimization?: ImageOptimizationPolicy;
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

export interface TemplateManagerEntry<T extends { id: string; templateId?: string; name: LocalizedName; builtin?: boolean }> {
	id: string;
	templateId: string | null;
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
		name: { en: 'Actual', es: 'Actual', fr: 'Modèle actuel', pt: 'Modelo atual' },
	};
	return [
		{ id: ACTUAL_TEMPLATE_ID, templateId: null, kind: 'actual', record: actualRecord },
		...saved
			.filter((record) => !record.builtin)
			.map((record) => ({
				id: record.id,
				templateId: record.templateId ?? record.id,
				kind: 'saved' as const,
				record,
			})),
	];
}

export function selectTemplateRecordIdentity<T extends {
	id: string;
	templateId?: string;
	name: LocalizedName;
	builtin?: boolean;
}>(
	entries: readonly TemplateManagerEntry<T>[],
	id: string,
	publicationIndependentToken: string,
): PublicationIdentity | null {
	const entry = entries.find((candidate) => candidate.id === id);
	if (!entry) return null;
	if (entry.kind === 'actual' || entry.templateId === null) {
		return createNeutralPublicationIdentity(publicationIndependentToken);
	}
	return createTemplatePublicationIdentity(entry.templateId, publicationIndependentToken);
}
