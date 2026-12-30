import resumeTemplate from '../../templates/resume.template.json';
import certificateTemplate from '../../templates/certificate.template.json';
import eventTicketTemplate from '../../templates/event-ticket.template.json';
import invoiceTemplate from '../../templates/invoice.template.json';
import { MEDIA_ARCHIVE_FORMAT, MEDIA_ARCHIVE_VERSION, MEDIA_IMAGE_TYPES } from '../client/media.ui.ts';

export const BROWSER_PREVIEW_SOURCE_LIMIT = 16_000;
export const BROWSER_PREVIEW_CSP = [
	"default-src 'none'",
	"script-src 'none'",
	"connect-src 'none'",
	"img-src data:",
	"style-src 'unsafe-inline'",
	"font-src data:",
	"media-src 'none'",
	"object-src 'none'",
	"frame-src 'none'",
	"worker-src 'none'",
	"form-action 'none'",
	"base-uri 'none'",
	"navigate-to 'none'",
].join('; ');

type SourceTemplate = {
	id: string;
	name: Record<string, string>;
	html: string;
	css: string;
	size: string | string[];
	mediaArchive?: string;
};

export interface BrowserPreviewSample {
	readonly id: string;
	readonly name: Readonly<Record<'en' | 'es' | 'fr' | 'pt', string>>;
	readonly html: string;
	readonly css: string;
	readonly widthMm: number;
	readonly heightMm: number;
	readonly assets: Readonly<Record<string, string>>;
}

function pageSize(size: SourceTemplate['size']): readonly [number, number] {
	if (size === 'A4') return [210, 297];
	if (Array.isArray(size)) {
		const dimensions = size.map((value) => /^([0-9]+(?:\.[0-9]+)?)mm$/u.exec(value)?.[1]);
		const width = Number(dimensions[0]);
		const height = Number(dimensions[1]);
		if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) return [width, height];
	}
	throw new Error('Preview browser sample has an unsupported page size');
}

function sample(source: SourceTemplate): BrowserPreviewSample {
	const [widthMm, heightMm] = pageSize(source.size);
	const references = new Set([...`${source.html}\n${source.css}`.matchAll(/asset:([A-Za-z0-9_-]+)/gu)].map((match) => match[1]!));
	const assets = Object.create(null) as Record<string, string>;
	if (source.mediaArchive) {
		const archive = JSON.parse(source.mediaArchive) as { format?: unknown; version?: unknown; assets?: unknown };
		if (archive.format !== MEDIA_ARCHIVE_FORMAT || archive.version !== MEDIA_ARCHIVE_VERSION || !Array.isArray(archive.assets)) {
			throw new Error(`Preview browser sample ${source.id} has an invalid media archive`);
		}
		for (const value of archive.assets) {
			if (!value || typeof value !== 'object') continue;
			const asset = value as { alias?: unknown; dataUrl?: unknown; mimeType?: unknown };
			if (typeof asset.alias !== 'string' || !references.has(asset.alias) || !/^[-A-Za-z0-9_]+$/u.test(asset.alias)) continue;
			if (typeof asset.mimeType !== 'string' || !MEDIA_IMAGE_TYPES.some((type) => type === asset.mimeType)) continue;
			if (typeof asset.dataUrl !== 'string' || !new RegExp(`^data:${asset.mimeType};base64,[A-Za-z0-9+/=]+$`, 'u').test(asset.dataUrl)) continue;
			assets[asset.alias] = asset.dataUrl;
		}
	}
	for (const reference of references) if (!assets[reference]) throw new Error(`Preview browser sample ${source.id} is missing local asset ${reference}`);
	return Object.freeze({ id: source.id, name: Object.freeze(source.name as BrowserPreviewSample['name']), html: source.html, css: source.css, widthMm, heightMm, assets: Object.freeze(assets) });
}

const sources = [certificateTemplate, eventTicketTemplate, invoiceTemplate, resumeTemplate] as const;
export const BROWSER_PREVIEW_SAMPLES: readonly BrowserPreviewSample[] = Object.freeze(
	sources.map((source) => sample(source.templates[0]! as SourceTemplate)),
);
export const BROWSER_PREVIEW_TEMPLATE = BROWSER_PREVIEW_SAMPLES.find(({ id }) => id === 'resume')!;

export function browserPreviewCanvasStyle(widthMm: number, heightMm: number): string {
	return `html{background:#e8ebf1}body{box-sizing:border-box;width:${widthMm}mm;min-height:${heightMm}mm;margin:16px auto;padding:0;background:#fff;color:#17213a;box-shadow:0 6px 24px #0a1e5e22}@media print{html{background:#fff}body{width:auto;min-height:0;margin:0;padding:0;box-shadow:none;zoom:1!important}}`;
}

export function browserPreviewShellDocument(widthMm = 210, heightMm = 297): string {
	return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${BROWSER_PREVIEW_CSP}"><style id="browser-preview-canvas">${browserPreviewCanvasStyle(widthMm, heightMm)}</style><style id="browser-preview-user-style"></style></head><body></body></html>`;
}
