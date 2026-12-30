import badge from '../../templates/badge.template.json';
import caseStudy from '../../templates/case-study.template.json';
import catalog from '../../templates/catalog.template.json';
import certificate from '../../templates/certificate.template.json';
import deliveryNote from '../../templates/delivery-note.template.json';
import eventTicket from '../../templates/event-ticket.template.json';
import invoice from '../../templates/invoice.template.json';
import label from '../../templates/label.template.json';
import labels from '../../templates/labels.template.json';
import lookbook from '../../templates/lookbook.template.json';
import magazine from '../../templates/magazine.template.json';
import menu from '../../templates/menu.template.json';
import mixed from '../../templates/mixed.template.json';
import photoResume from '../../templates/photo-resume.template.json';
import portfolio from '../../templates/portfolio.template.json';
import presentation from '../../templates/presentation.template.json';
import proposal from '../../templates/proposal.template.json';
import recipe from '../../templates/recipe.template.json';
import report from '../../templates/report.template.json';
import resume from '../../templates/resume.template.json';
import serviceAgreement from '../../templates/service-agreement.template.json';
import shippingLabel from '../../templates/shipping-label.template.json';
import unicode from '../../templates/unicode.template.json';
import type { TemplateRecord } from './template-manager.ui.ts';

export const TEMPLATE_ARCHIVE_FORMAT = 'yampdf-templates';
export const TEMPLATE_ARCHIVE_VERSION = 3;

export function isTemplateArchiveVersion(value: unknown): value is 1 | 2 | typeof TEMPLATE_ARCHIVE_VERSION {
	return value === 1 || value === 2 || value === TEMPLATE_ARCHIVE_VERSION;
}

interface BundledTemplate {
	readonly loadMediaArchive?: () => Promise<string>;
}

interface TemplateArchive {
	format: string;
	version: number;
	templates: TemplateRecord[];
}

export interface BuiltinTemplateEntry extends BundledTemplate {
	readonly templateId: BuiltinTemplateId;
	readonly archiveVersion: number;
	readonly archive: Readonly<TemplateArchive>;
	readonly record: Readonly<TemplateRecord>;
}

const LEGACY_TEMPLATE_ALIASES = Object.freeze({
	3: Object.freeze({
		grid: 'catalog',
	}),
}) satisfies Readonly<Record<number, Readonly<Record<string, BuiltinTemplateId>>>>;

const BUILTIN_SOURCES = [
	['badge', badge],
	['case-study', caseStudy],
	['catalog', catalog],
	['certificate', certificate],
	['delivery-note', deliveryNote],
	['event-ticket', eventTicket],
	['invoice', invoice],
	['label', label],
	['labels', labels],
	['lookbook', lookbook],
	['magazine', magazine],
	['menu', menu],
	['mixed', mixed],
	['photo-resume', photoResume],
	['portfolio', portfolio],
	['presentation', presentation],
	['proposal', proposal],
	['recipe', recipe],
	['report', report],
	['resume', resume],
	['service-agreement', serviceAgreement],
	['shipping-label', shippingLabel],
	['unicode', unicode],
] as const;

export type BuiltinTemplateId = (typeof BUILTIN_SOURCES)[number][0];
export const BUILTIN_TEMPLATE_IDS: readonly BuiltinTemplateId[] = Object.freeze(
	BUILTIN_SOURCES.map(([id]) => id),
);

function immutableArchive(source: unknown, expectedId: BuiltinTemplateId): Readonly<TemplateArchive> {
	const parsed = structuredClone(source) as TemplateArchive;
	if (parsed.format !== TEMPLATE_ARCHIVE_FORMAT || parsed.version !== TEMPLATE_ARCHIVE_VERSION || parsed.templates.length !== 1) {
		throw new Error(`Invalid built-in YamPdf template archive: ${expectedId}`);
	}
	const record = parsed.templates[0]!;
	if (record.id !== expectedId || !record.name?.en || !record.name?.es
		|| typeof record.html !== 'string' || typeof record.css !== 'string') {
		throw new Error(`Built-in YamPdf template is incomplete: ${expectedId}`);
	}
	parsed.templates[0] = { ...record, templateId: expectedId, builtin: true };
	return deepFreeze(parsed);
}

function deepFreeze<T>(value: T): Readonly<T> {
	if (value && typeof value === 'object' && !Object.isFrozen(value)) {
		Object.freeze(value);
		for (const nested of Object.values(value as Record<string, unknown>)) deepFreeze(nested);
	}
	return value as Readonly<T>;
}

export const BUILTIN_TEMPLATE_REGISTRY: ReadonlyMap<BuiltinTemplateId, BuiltinTemplateEntry> = new Map(
	BUILTIN_SOURCES.map(([templateId, source]) => {
		const { loadMediaArchive, ...data } = source as typeof source & BundledTemplate;
		const archive = immutableArchive(data, templateId);
		return [templateId, {
			templateId,
			loadMediaArchive,
			archiveVersion: archive.version,
			archive,
			record: archive.templates[0]!,
		}] as const;
	}),
);

export const BUILTIN_TEMPLATE_EXAMPLES: readonly TemplateRecord[] = Object.freeze(
	[...BUILTIN_TEMPLATE_REGISTRY.values()].map((entry) => entry.record as TemplateRecord),
);

function normalizedTemplateToken(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value.normalize('NFKC').trim().toLowerCase();
	return normalized || null;
}

export function resolveBuiltinTemplateId(value: unknown, archiveVersion: number = TEMPLATE_ARCHIVE_VERSION): BuiltinTemplateId | null {
	const token = normalizedTemplateToken(value);
	if (!token || !isTemplateArchiveVersion(archiveVersion)) return null;
	if (BUILTIN_TEMPLATE_IDS.includes(token as BuiltinTemplateId)) return token as BuiltinTemplateId;
	const aliases = LEGACY_TEMPLATE_ALIASES[archiveVersion as keyof typeof LEGACY_TEMPLATE_ALIASES];
	return aliases && Object.hasOwn(aliases, token) ? aliases[token as keyof typeof aliases] : null;
}

export function resolveBuiltinTemplateEntry(value: unknown, archiveVersion: number = TEMPLATE_ARCHIVE_VERSION): BuiltinTemplateEntry | null {
	const templateId = resolveBuiltinTemplateId(value, archiveVersion);
	return templateId ? BUILTIN_TEMPLATE_REGISTRY.get(templateId) ?? null : null;
}

// Only canonical records may resolve a packaged chunk. User imports can
// reference a built-in template ID while owning different, inline media.
export function builtinMediaLoader(record: Readonly<TemplateRecord>): BundledTemplate['loadMediaArchive'] {
	const entry = resolveBuiltinTemplateEntry(record.id);
	return entry?.record === record ? entry.loadMediaArchive : undefined;
}
