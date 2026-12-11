import { MAX_PREVIEW_REPEAT_COUNT } from './document-state.model.ts';
import type { ProjectionDocument } from './projection-adapter.ui.ts';
import type { LocalizedName } from './template-manager.ui.ts';

export type RepeatPresetId = 'product-label' | 'invoice-line' | 'catalog-card' | 'event-badge' | 'document-section' | 'custom';

export interface RepeatPresetField {
	field: string;
	type: 'string' | 'number' | 'page-size' | 'image';
	required?: boolean;
	label?: LocalizedName;
	help?: LocalizedName;
}

export interface RepeatPreset {
	id: Exclude<RepeatPresetId, 'custom'>;
	name: LocalizedName;
	suggestedFor: string[];
	data: unknown[];
	template: string;
	schema: RepeatPresetField[];
	help: LocalizedName;
}

export interface RepeatRenderIntent {
	sourceDocuments: 1;
	coreRenders: 1;
	copiedPdfPages: number;
	job: ProjectionDocument & {
		contractVersion: 0;
		operation: 'repeat';
		repeat: { count: number };
	};
}

const PRODUCT_CSS = `@page{size:100mm 50mm;margin:0}*{box-sizing:border-box;margin:0}.label{width:100mm;height:50mm;padding:5mm;border-left:3mm solid #0A1E5E;font-family:system-ui,sans-serif;display:flex;flex-direction:column;gap:1.5mm}.brand{font-size:8pt;color:#2E6FD8}h1{font-size:15pt;color:#0A1E5E}.sku{font-size:8pt;color:#555}.price{margin-top:auto;font-size:14pt;font-weight:700;color:#2E6FD8}`;
const INVOICE_CSS = `@page{size:A4;margin:18mm}*{box-sizing:border-box}body{font-family:system-ui,sans-serif;color:#1a1a2e}h1{color:#0A1E5E;border-bottom:2px solid #3FE0D0;padding-bottom:4mm}.row{display:grid;grid-template-columns:1fr auto auto;gap:8mm;margin-top:12mm;padding:6mm;border:1px solid #d8dce8;border-radius:2mm}.amount{font-weight:700;color:#2E6FD8}.meta{margin-top:4mm;color:#666}`;
const CATALOG_CSS = `@page{size:120mm 90mm;margin:0}*{box-sizing:border-box;margin:0}.card{width:120mm;height:90mm;padding:8mm;font-family:system-ui,sans-serif;background:#F7F0E3;color:#0A1E5E;border-top:6mm solid #3FE0D0;display:flex;flex-direction:column;gap:3mm}.price{margin-top:auto;font-size:18pt;font-weight:700;color:#E63946}.index{font-size:9pt;color:#2E6FD8}`;
const BADGE_CSS = `@page{size:105mm 148mm;margin:0}*{box-sizing:border-box;margin:0}.badge{width:105mm;height:148mm;padding:9mm;font-family:system-ui,sans-serif;background:#0A1E5E;color:#F7F0E3;display:flex;flex-direction:column}.role{align-self:flex-start;padding:2mm 4mm;background:#3FE0D0;color:#0A1E5E;font-size:8pt;font-weight:700;border-radius:2mm}h1{font-size:24pt;margin-top:34mm}.org{margin-top:3mm;color:#3FE0D0}.index{margin-top:auto;font:8pt monospace;color:#F7F0E3}`;
const SECTION_CSS = `@page{size:A4;margin:18mm}body{font-family:system-ui,sans-serif;color:#1a1a2e}.section{min-height:250mm;display:flex;flex-direction:column}h1{font-size:26pt;color:#0A1E5E;line-height:1.15}.lead{font-size:12pt;color:#555;margin:6mm 0}.rule{width:32mm;height:2mm;background:#3FE0D0}.index{margin-top:auto;font-size:9pt;color:#2E6FD8}`;
const COMMON_SCHEMA: RepeatPresetField[] = [
	{ field: 'size', type: 'page-size', label: { en: 'Page size', es: 'Tamaño de página' }, help: { en: 'Optional page-size override for this row.', es: 'Tamaño de página opcional para esta fila.' } },
];

export const REPEAT_PRESETS: readonly RepeatPreset[] = [
	{
		id: 'product-label',
		name: { en: 'Product label', es: 'Etiqueta de producto' },
		suggestedFor: ['label', 'labels'],
		data: [
			{ name: 'Product A', sku: 'SKU 000-123', price: '4.50 EUR' },
			{ name: 'Product B', sku: 'SKU 000-456', price: '6.20 EUR' },
			{ name: 'Product C', sku: 'SKU 000-789', price: '3.90 EUR' },
		],
		schema: [
			{ field: 'name', type: 'string', required: true, label: { en: 'Product', es: 'Producto' } },
			{ field: 'sku', type: 'string', required: true, label: { en: 'SKU', es: 'SKU' } },
			{ field: 'price', type: 'string', required: true, label: { en: 'Price', es: 'Precio' } },
			...COMMON_SCHEMA,
		],
		help: { en: 'One product label is projected per row.', es: 'Se proyecta una etiqueta de producto por fila.' },
		template: `return {
  html: \`<main class="label"><div class="brand">YAMPDF</div><h1>\${item.name}</h1><p class="sku">\${item.sku}</p><p class="price">\${item.price}</p></main>\`,
  styles: [{ type: 'css', content: ${JSON.stringify(PRODUCT_CSS)} }],
  size: ['100mm', '50mm']
};`,
	},
	{
		id: 'invoice-line',
		name: { en: 'Invoice line', es: 'Línea de factura' },
		suggestedFor: ['invoice'],
		data: [
			{ description: 'Design services', quantity: 10, unit: '45.00 EUR', total: '450.00 EUR' },
			{ description: 'Label printing', quantity: 1000, unit: '0.12 EUR', total: '120.00 EUR' },
		],
		schema: [
			{ field: 'description', type: 'string', required: true, label: { en: 'Description', es: 'Descripción' } },
			{ field: 'quantity', type: 'number', required: true, label: { en: 'Quantity', es: 'Cantidad' } },
			{ field: 'unit', type: 'string', label: { en: 'Unit price', es: 'Precio unitario' } },
			{ field: 'total', type: 'string', required: true, label: { en: 'Total', es: 'Total' } },
			...COMMON_SCHEMA,
		],
		help: { en: 'One invoice line is projected per row.', es: 'Se proyecta una línea de factura por fila.' },
		template: `return {
  html: \`<main><h1>Invoice line \${index + 1}</h1><div class="row"><span>\${item.description}</span><span>× \${item.quantity}</span><span class="amount">\${item.total}</span></div><p class="meta">Unit price: \${item.unit}</p></main>\`,
  styles: [{ type: 'css', content: ${JSON.stringify(INVOICE_CSS)} }],
  size: 'A4'
};`,
	},
	{
		id: 'catalog-card',
		name: { en: 'Catalog card', es: 'Tarjeta de catálogo' },
		suggestedFor: ['grid'],
		data: [
			{ title: 'Desk lamp', category: 'Lighting', price: '72.00 EUR' },
			{ title: 'Notebook', category: 'Stationery', price: '18.50 EUR' },
			{ title: 'Travel cup', category: 'Accessories', price: '24.90 EUR' },
		],
		schema: [
			{ field: 'title', type: 'string', required: true, label: { en: 'Title', es: 'Título' } },
			{ field: 'category', type: 'string', label: { en: 'Category', es: 'Categoría' } },
			{ field: 'price', type: 'string', label: { en: 'Price', es: 'Precio' } },
			...COMMON_SCHEMA,
		],
		help: { en: 'One catalogue card is projected per row.', es: 'Se proyecta una tarjeta de catálogo por fila.' },
		template: `return {
  html: \`<main class="card"><p class="index">\${item.category} · \${index + 1}</p><h1>\${item.title}</h1><p class="price">\${item.price}</p></main>\`,
  styles: [{ type: 'css', content: ${JSON.stringify(CATALOG_CSS)} }],
  size: ['120mm', '90mm']
};`,
	},
	{
		id: 'event-badge',
		name: { en: 'Event badge', es: 'Acreditación del evento' },
		suggestedFor: ['badge'],
		data: [
			{ name: 'Ada Lovelace', role: 'SPEAKER', organization: 'Analytical Engines Ltd.' },
			{ name: 'Grace Hopper', role: 'GUEST', organization: 'Compiler Systems' },
		],
		schema: [
			{ field: 'name', type: 'string', required: true, label: { en: 'Attendee', es: 'Asistente' } },
			{ field: 'role', type: 'string', required: true, label: { en: 'Role', es: 'Rol' } },
			{ field: 'organization', type: 'string', label: { en: 'Organization', es: 'Organización' } },
			...COMMON_SCHEMA,
		],
		help: { en: 'One event credential is projected per row.', es: 'Se proyecta una acreditación por fila.' },
		template: `return {
  html: \`<main class="badge"><span class="role">\${item.role}</span><h1>\${item.name}</h1><p class="org">\${item.organization}</p><p class="index">DEVCONF 2026 · \${String(index + 1).padStart(3, '0')}</p></main>\`,
  styles: [{ type: 'css', content: ${JSON.stringify(BADGE_CSS)} }],
  size: ['105mm', '148mm']
};`,
	},
	{
		id: 'document-section',
		name: { en: 'Document section', es: 'Sección del documento' },
		suggestedFor: ['report', 'unicode', 'mixed'],
		data: [
			{ title: 'Executive summary', lead: 'Results, decisions and next milestones.' },
			{ title: 'Delivery report', lead: 'Completed work and measured quality.' },
			{ title: 'Next quarter', lead: 'Priorities for the following release cycle.' },
		],
		schema: [
			{ field: 'title', type: 'string', required: true, label: { en: 'Section title', es: 'Título de sección' } },
			{ field: 'lead', type: 'string', required: true, label: { en: 'Lead', es: 'Entradilla' } },
			...COMMON_SCHEMA,
		],
		help: { en: 'One document section is projected per row.', es: 'Se proyecta una sección del documento por fila.' },
		template: `return {
  html: \`<main class="section"><p class="index">Section \${index + 1}</p><div class="rule"></div><h1>\${item.title}</h1><p class="lead">\${item.lead}</p><p class="index">Generated with YamPdf</p></main>\`,
  styles: [{ type: 'css', content: ${JSON.stringify(SECTION_CSS)} }],
  size: 'A4'
};`,
	},
] as const;

function normalizeRepeatIntentCount(value: number): number {
	if (!Number.isFinite(value)) return 1;
	return Math.min(MAX_PREVIEW_REPEAT_COUNT, Math.max(1, Math.floor(value)));
}

export function buildRepeatRenderIntent(source: ProjectionDocument, count: number): RepeatRenderIntent {
	if (!source.html && !source.htmlFile) throw new Error('Repeat source requires immutable HTML or an HTML file');
	const copiedPdfPages = normalizeRepeatIntentCount(count);
	return {
		sourceDocuments: 1,
		coreRenders: 1,
		copiedPdfPages,
		job: {
			...structuredClone(source),
			contractVersion: 0,
			operation: 'repeat',
			repeat: { count: copiedPdfPages },
		},
	};
}

export function findRepeatPreset(id: RepeatPresetId): RepeatPreset | null {
	return REPEAT_PRESETS.find((preset) => preset.id === id) ?? null;
}

export function suggestRepeatPreset(exampleId: string): Exclude<RepeatPresetId, 'custom'> {
	return REPEAT_PRESETS.find((preset) => preset.suggestedFor.includes(exampleId))?.id ?? 'product-label';
}
