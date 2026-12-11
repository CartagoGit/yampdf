// YamPdf preview — examples gallery. Built-in bilingual named examples plus
// user examples persisted through a storage adapter (localStorage in browser,
// in-memory in tests). No business data leaves the machine.
import {
	ACTUAL_TEMPLATE_ID,
	assertUniqueRecordName,
	createRecordId,
	findRecordNameCollision,
	normalizeRecordName,
	type StorageAdapter,
	type StyleLanguage,
	type TemplateRecord,
} from './template-manager.ui.ts';
import {
	BUILTIN_TEMPLATE_EXAMPLES,
	isTemplateArchiveVersion,
	resolveBuiltinTemplateId,
	TEMPLATE_ARCHIVE_FORMAT,
	TEMPLATE_ARCHIVE_VERSION,
} from './template-gallery.registry.ts';
import { parseImageOptimization } from './image-optimization.model.ts';
import { MAX_PREVIEW_REPEAT_COUNT } from './document-state.model.ts';
import { createTemplatePublicationIdentity, type PublicationIdentity } from './publication-identity.model.ts';

export type { StorageAdapter, StyleLanguage } from './template-manager.ui.ts';
export interface Example extends TemplateRecord {}

export const BUILTIN_EXAMPLES: Example[] = [...BUILTIN_TEMPLATE_EXAMPLES] as Example[];

const KEY = 'yampdf-examples';
const STYLE_TYPES = new Set<StyleLanguage>(['css', 'scss', 'sass', 'less']);
export { TEMPLATE_ARCHIVE_FORMAT, TEMPLATE_ARCHIVE_VERSION } from './template-gallery.registry.ts';
const PROJECTION_RUNTIMES = new Set<NonNullable<TemplateRecord['projectionRuntime']>>(['ts', 'js', 'web-ts', 'web-js', 'php', 'python', 'c']);
const TEMPLATE_OPERATIONS = new Set<NonNullable<TemplateRecord['operation']>>(['off', 'count', 'data']);
const TEMPLATE_REPEAT_ORDERS = new Set<NonNullable<TemplateRecord['repeatOrder']>>(['sequential', 'interleaved']);

function validPageSize(value: unknown): value is string | [string, string] {
	return typeof value === 'string' || (Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === 'string'));
}
function normalizedTemplateId(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value.normalize('NFKC').trim();
	return normalized || null;
}
function normalizedDataVariants(value: unknown): Example['dataVariants'] | undefined {
	if (!value || typeof value !== 'object') return undefined;
	const raw = value as { registry?: unknown; ids?: unknown };
	if (typeof raw.registry !== 'string' || !Array.isArray(raw.ids)
		|| !raw.ids.every((id) => typeof id === 'string')) return undefined;
	return { registry: raw.registry, ids: [...raw.ids] };
}
function normalizeExample(value: unknown, archiveVersion = TEMPLATE_ARCHIVE_VERSION): Example | null {
	if (!value || typeof value !== 'object') return null;
	const raw = value as Partial<Example>;
	if (typeof raw.html !== 'string' || typeof raw.css !== 'string' || !validPageSize(raw.size)) return null;
	if (!raw.name || typeof raw.name.en !== 'string' || typeof raw.name.es !== 'string') return null;
	const canonicalTemplateId = resolveBuiltinTemplateId(raw.id, archiveVersion)
		?? resolveBuiltinTemplateId(raw.templateId, archiveVersion);
	if (raw.builtin === true && canonicalTemplateId === null) return null;
	const sourceRecordId = normalizedTemplateId(raw.id);
	const recordId = raw.builtin === false
		? sourceRecordId ?? createRecordId('user')
		: canonicalTemplateId ?? sourceRecordId ?? createRecordId('user');
	const templateId = canonicalTemplateId ?? normalizedTemplateId(raw.templateId) ?? recordId;
	const name = {
		en: raw.name.en.normalize('NFKC').trim(),
		es: raw.name.es.normalize('NFKC').trim(),
	};
	if (!normalizeRecordName(name.en) || !normalizeRecordName(name.es)) return null;
	const styleType = raw.styleType ?? 'css';
	if (!STYLE_TYPES.has(styleType)) return null;
	let dataJson: string | undefined;
	if (typeof raw.dataJson === 'string') {
		try { if (Array.isArray(JSON.parse(raw.dataJson))) dataJson = raw.dataJson; } catch {}
	}
	const projectionRuntime = raw.projectionRuntime && PROJECTION_RUNTIMES.has(raw.projectionRuntime)
		? raw.projectionRuntime
		: undefined;
	const operation = raw.operation && TEMPLATE_OPERATIONS.has(raw.operation) ? raw.operation : undefined;
	const repeatEnabled = typeof raw.repeatEnabled === 'boolean'
		? raw.repeatEnabled
		: operation === undefined ? undefined : operation !== 'off';
	const repeatOrder = raw.repeatOrder && TEMPLATE_REPEAT_ORDERS.has(raw.repeatOrder) ? raw.repeatOrder : undefined;
	const repeatCount = typeof raw.repeatCount === 'number' && Number.isInteger(raw.repeatCount) && raw.repeatCount > 0
		? Math.min(raw.repeatCount, MAX_PREVIEW_REPEAT_COUNT)
		: undefined;
	const dataVariants = normalizedDataVariants(raw.dataVariants);
	const imageOptimization = parseImageOptimization(raw.imageOptimization);
	if (imageOptimization === null) return null;
	return {
		id: recordId,
		templateId,
		name,
		html: raw.html,
		css: raw.css,
		styleType,
		size: Array.isArray(raw.size) ? [...raw.size] as [string, string] : raw.size,
		...(raw.imageOptimization === undefined ? {} : { imageOptimization }),
		...(dataJson !== undefined ? { dataJson } : {}),
		...(typeof raw.projection === 'string' ? { projection: raw.projection } : {}),
		...(projectionRuntime ? { projectionRuntime } : {}),
		...(operation ? { operation } : {}),
		...(repeatEnabled !== undefined ? { repeatEnabled } : {}),
		...(repeatOrder ? { repeatOrder } : {}),
		...(repeatCount !== undefined ? { repeatCount } : {}),
		...(typeof raw.mediaArchive === 'string' ? { mediaArchive: raw.mediaArchive } : {}),
		...(dataVariants ? { dataVariants } : {}),
		builtin: false,
	};
}
function templateIdentity(example: Example): string {
	return example.templateId ?? example.id;
}

export function loadUserExamples(storage: StorageAdapter): Example[] {
	try {
		const raw = storage.get(KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		const records: Example[] = [];
		const ids = new Set([...BUILTIN_EXAMPLES.map((example) => example.id), ACTUAL_TEMPLATE_ID]);
		for (const candidate of parsed) {
			const normalized = normalizeExample(candidate);
			if (!normalized || ids.has(normalized.id)) continue;
			if (findRecordNameCollision([...BUILTIN_EXAMPLES, ...records], normalized.name)) continue;
			ids.add(normalized.id);
			records.push(normalized);
		}
		return records;
	} catch { return []; }
}

export interface SaveUserExampleOptions {
	overwrite?: boolean;
}

export function saveUserExample(
	storage: StorageAdapter,
	ex: Omit<Example, 'id' | 'builtin'>,
	options: SaveUserExampleOptions = {},
): Example {
	const user = loadUserExamples(storage);
	const normalized = normalizeExample(ex);
	if (!normalized) throw new Error('Invalid YamPdf template');
	const records = [...BUILTIN_EXAMPLES, ...user];
	const collision = findRecordNameCollision(records, normalized.name);
	if (collision && options.overwrite && !collision.builtin) return updateUserExample(storage, collision.id, ex)!;
	assertUniqueRecordName(records, normalized.name, 'template');
	const created: Example = { ...normalized, id: createRecordId('user') };
	user.push(created);
	storage.set(KEY, JSON.stringify(user));
	return created;
}

export function updateUserExample(storage: StorageAdapter, id: string, ex: Omit<Example, 'id' | 'builtin'>): Example | null {
	const user = loadUserExamples(storage);
	const index = user.findIndex((example) => example.id === id);
	if (index === -1) return null;
	const updated = normalizeExample({
		...ex,
		id,
		templateId: user[index]?.templateId ?? id,
	});
	if (!updated) throw new Error('Invalid YamPdf template');
	assertUniqueRecordName([...BUILTIN_EXAMPLES, ...user], updated.name, 'template', id);
	user[index] = updated;
	storage.set(KEY, JSON.stringify(user));
	return updated;
}

export function deleteUserExample(storage: StorageAdapter, id: string): void {
	const user = loadUserExamples(storage).filter((e) => e.id !== id);
	storage.set(KEY, JSON.stringify(user));
}

export function exportUserExamples(storage: StorageAdapter): string {
	return JSON.stringify({
		format: TEMPLATE_ARCHIVE_FORMAT,
		version: TEMPLATE_ARCHIVE_VERSION,
		exportedAt: new Date().toISOString(),
		templates: loadUserExamples(storage),
	}, null, 2);
}

function parseTemplateCandidates(source: string): { candidates: unknown[]; templates: Example[] } {
	const parsed = JSON.parse(source) as unknown;
	if (!parsed || typeof parsed !== 'object') throw new Error('Invalid YamPdf template archive');
	let archiveVersion = TEMPLATE_ARCHIVE_VERSION;
	let candidates: unknown[];
	if (Array.isArray(parsed)) {
		candidates = parsed;
	} else {
		const archive = parsed as { format?: unknown; version?: unknown; templates?: unknown };
		if (archive.format !== undefined && archive.format !== TEMPLATE_ARCHIVE_FORMAT) {
			throw new Error('Unsupported YamPdf template archive format');
		}
		if (archive.version !== undefined) {
			if (!isTemplateArchiveVersion(archive.version)) throw new Error('Unsupported YamPdf template archive version');
			archiveVersion = archive.version;
		}
		if (!Array.isArray(archive.templates)) throw new Error('Invalid YamPdf template archive');
		candidates = archive.templates;
	}
	const templates = candidates
		.map((candidate) => normalizeExample(candidate, archiveVersion))
		.filter((example): example is Example => example !== null);
	if (templates.length === 0 && candidates.length > 0) throw new Error('No valid YamPdf templates found');
	return { candidates, templates };
}

export function parseTemplateArchive(source: string): Example[] {
	return parseTemplateCandidates(source).templates;
}

export function importUserExamples(
	storage: StorageAdapter,
	source: string,
	options: SaveUserExampleOptions = {},
): { imported: number; skipped: number } {
	const { candidates, templates } = parseTemplateCandidates(source);
	const existing = loadUserExamples(storage);
	let imported = 0;
	let skipped = candidates.length - templates.length;
	for (const candidate of templates) {
		const identity = templateIdentity(candidate);
		const matches = existing.filter((record) => templateIdentity(record) === identity);
		const records = [...BUILTIN_EXAMPLES, ...existing];
		const collision = findRecordNameCollision(records, candidate.name);
		const previous = matches.find(({ id }) => id === candidate.id || id === collision?.id)
			?? (matches.length === 1 ? matches[0] : undefined)
			?? (matches.length === 0 ? collision : undefined);
		const conflict = findRecordNameCollision(records, candidate.name, previous?.id);
		if (conflict || (matches.length > 0 && !previous) || (previous && (previous.builtin || !options.overwrite))) {
			skipped++;
			continue;
		}
		if (previous) {
			const updated = { ...candidate, id: previous.id, templateId: templateIdentity(previous) };
			if (JSON.stringify(updated) === JSON.stringify(previous)) {
				skipped++;
				continue;
			}
			existing[existing.indexOf(previous)] = updated;
		} else {
			existing.push({ ...candidate, id: createRecordId('user') });
		}
		imported++;
	}
	if (imported > 0) storage.set(KEY, JSON.stringify(existing));
	return { imported, skipped };
}

export function allExamples(storage: StorageAdapter): Example[] {
	return [...BUILTIN_EXAMPLES, ...loadUserExamples(storage)];
}

export function examplePublicationIdentity(
	example: Pick<Example, 'id' | 'templateId'>,
	publicationIndependentToken: string,
): PublicationIdentity {
	return createTemplatePublicationIdentity(example.templateId ?? example.id, publicationIndependentToken);
}