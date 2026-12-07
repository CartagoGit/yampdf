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

export type { StorageAdapter, StyleLanguage } from './template-manager.ui.ts';
export interface Example extends TemplateRecord {}

export const BUILTIN_EXAMPLES: Example[] = [
	{
		id: 'label',
		builtin: true,
		name: { en: 'Product label 100×50', es: 'Etiqueta de producto 100×50' },
		size: '100x50',
		html: `<main class="label">
  <div class="brand">YAMPDF</div>
  <h1>Producto A</h1>
  <p class="sku">SKU 000-123 · Lote 42</p>
  <div class="barcode">|||| ||| |||| | |||</div>
</main>`,
		css: `@page { size: 100mm 50mm; margin: 0 }
* { margin: 0; box-sizing: border-box }
.label {
  width: 100mm; height: 50mm; padding: 5mm;
  font-family: system-ui, sans-serif;
  border-left: 3mm solid #0A1E5E;
  display: flex; flex-direction: column; gap: 1.5mm;
}
.brand { font-size: 8pt; letter-spacing: 2pt; color: #2E6FD8 }
h1 { font-size: 16pt; color: #0A1E5E }
.sku { font-size: 8pt; color: #555 }
.barcode { margin-top: auto; font-family: monospace; font-size: 12pt }`,
	},
	{
		id: 'invoice',
		builtin: true,
		name: { en: 'Invoice A4 with table', es: 'Factura A4 con tabla' },
		size: 'A4',
		html: `<header>
  <h1>Factura #2026-001</h1>
  <p>Emitida: 2026-12-03</p>
</header>
<table>
  <thead><tr><th>Concepto</th><th>Cant.</th><th>Precio</th><th>Total</th></tr></thead>
  <tbody>
    <tr><td>Servicio de diseño</td><td>10 h</td><td>45,00 €</td><td>450,00 €</td></tr>
    <tr><td>Impresión de etiquetas</td><td>1000</td><td>0,12 €</td><td>120,00 €</td></tr>
    <tr><td>Envío</td><td>1</td><td>9,50 €</td><td>9,50 €</td></tr>
  </tbody>
  <tfoot><tr><td colspan="3">Total</td><td><strong>579,50 €</strong></td></tr></tfoot>
</table>
<footer>Gracias por su confianza.</footer>`,
		css: `@page { size: A4; margin: 18mm }
body { font-family: system-ui, sans-serif; color: #1a1a2e }
header { display: flex; justify-content: space-between; align-items: baseline;
  border-bottom: 2px solid #0A1E5E; padding-bottom: 4mm; margin-bottom: 8mm }
h1 { font-size: 18pt; color: #0A1E5E }
table { width: 100%; border-collapse: collapse; font-size: 10pt }
th { background: #0A1E5E; color: #F7F0E3; text-align: left; padding: 2.5mm }
td { padding: 2.5mm; border-bottom: 1px solid #ddd }
tfoot td { border-top: 2px solid #0A1E5E; border-bottom: none }
footer { margin-top: 12mm; font-size: 9pt; color: #666 }`,
	},
	{
		id: 'grid',
		builtin: true,
		name: { en: 'CSS Grid catalog', es: 'Catálogo con CSS Grid' },
		size: 'A4',
		html: `<h1>Catálogo</h1>
<div class="grid">
  <div class="card"><div class="sw a"></div><h2>Ítem 1</h2><p>12,00 €</p></div>
  <div class="card"><div class="sw b"></div><h2>Ítem 2</h2><p>18,50 €</p></div>
  <div class="card"><div class="sw c"></div><h2>Ítem 3</h2><p>7,25 €</p></div>
  <div class="card"><div class="sw d"></div><h2>Ítem 4</h2><p>24,00 €</p></div>
  <div class="card"><div class="sw e"></div><h2>Ítem 5</h2><p>9,90 €</p></div>
  <div class="card"><div class="sw f"></div><h2>Ítem 6</h2><p>15,75 €</p></div>
</div>`,
		css: `@page { size: A4; margin: 15mm }
body { font-family: system-ui, sans-serif }
h1 { color: #0A1E5E; margin-bottom: 6mm }
.grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm }
.card { border: 1px solid #e0dcd2; border-radius: 3mm; padding: 4mm }
.card h2 { font-size: 11pt; margin: 2mm 0 1mm }
.card p { color: #2E6FD8; font-weight: 700 }
.sw { height: 22mm; border-radius: 2mm }
.a { background: linear-gradient(135deg, #0A1E5E, #2E6FD8) }
.b { background: linear-gradient(135deg, #3FE0D0, #2E6FD8) }
.c { background: #E63946 }
.d { background: #0A1E5E }
.e { background: linear-gradient(135deg, #F7F0E3, #3FE0D0) }
.f { background: #2E6FD8 }`,
	},
	{
		id: 'badge',
		builtin: true,
		name: { en: 'Event badge with gradient', es: 'Acreditación con degradado' },
		size: 'A5',
		html: `<main class="badge">
  <div class="top">
    <span class="event">DEVCONF 2026</span>
    <span class="role">SPEAKER</span>
  </div>
  <h1>Ada Lovelace</h1>
  <p class="org">Analytical Engines Ltd.</p>
  <div class="qr">▦▦▦ ▦ ▦▦▦<br>▦ ▦▦▦ ▦<br>▦▦▦ ▦ ▦▦▦</div>
</main>`,
		css: `@page { size: A5; margin: 0 }
* { margin: 0; box-sizing: border-box }
.badge { width: 148mm; height: 210mm; padding: 12mm;
  font-family: system-ui, sans-serif; color: #F7F0E3;
  background: linear-gradient(160deg, #0A1E5E 55%, #2E6FD8);
  display: flex; flex-direction: column }
.top { display: flex; justify-content: space-between; font-size: 9pt;
  letter-spacing: 1.5pt }
.role { background: #3FE0D0; color: #0A1E5E; padding: 1mm 3mm;
  border-radius: 2mm; font-weight: 700 }
h1 { font-size: 26pt; margin-top: 30mm }
.org { color: #3FE0D0; margin-top: 2mm }
.qr { margin-top: auto; font-family: monospace; font-size: 14pt;
  line-height: 1.1; background: #F7F0E3; color: #0A1E5E;
  padding: 4mm; border-radius: 2mm; width: fit-content }`,
	},
	{
		id: 'unicode',
		builtin: true,
		name: { en: 'Unicode & typography', es: 'Unicode y tipografía' },
		size: 'A5',
		html: `<h1>Tipografía</h1>
<p class="big">Unïcödé — ñ · ç · ü · ø</p>
<p>日本語のテキスト · Ελληνικά · Русский</p>
<blockquote>«La simplicidad es la máxima sofisticación.»</blockquote>
<p class="small">Fracciones ½ ¼ ¾ · moneda € £ ¥ · flechas → ← ↑ ↓</p>`,
		css: `@page { size: A5; margin: 14mm }
body { font-family: 'Liberation Sans', system-ui, sans-serif; color: #222 }
h1 { color: #0A1E5E; border-bottom: 1px solid #3FE0D0; padding-bottom: 2mm }
.big { font-size: 16pt }
blockquote { border-left: 3px solid #2E6FD8; padding-left: 4mm;
  font-style: italic; color: #444; margin: 6mm 0 }
.small { font-size: 9pt; color: #666 }`,
	},
	{
		id: 'report',
		builtin: true,
		name: { en: 'Multi-page report (3 pages)', es: 'Informe multipágina (3 páginas)' },
		size: 'A4',
		html: `<section class="page cover">
  <p class="kicker">QUARTERLY REPORT</p>
  <h1>Estado del proyecto<br>YamPdf · Q4 2026</h1>
  <p class="meta">Equipo de plataforma · 3 de diciembre de 2026</p>
  <div class="rule"></div>
  <p class="abstract">Resumen ejecutivo del trimestre: entregas, métricas de calidad y próximos hitos del motor de PDF.</p>
</section>
<section class="page">
  <h2>1 · Entregas del trimestre</h2>
  <p>Se completaron las etapas S0–S9 del plan: contrato público, planificador, backend PDF real, bindings para TypeScript, Python y PHP, empaquetado slim y endurecimiento.</p>
  <ul>
    <li>Motor fijado por versión y hash, aprovisionamiento explícito.</li>
    <li>Guardado seguro: nunca sobrescribe sin permiso explícito.</li>
    <li>114 pruebas de núcleo y bindings en verde.</li>
  </ul>
  <h2>2 · Métricas</h2>
  <table>
    <tr><th>Indicador</th><th>Q3</th><th>Q4</th></tr>
    <tr><td>Cobertura de contrato</td><td>81 %</td><td>100 %</td></tr>
    <tr><td>Tiempo de render A4 (p95)</td><td>1,9 s</td><td>1,2 s</td></tr>
    <tr><td>Incidencias abiertas</td><td>7</td><td>0</td></tr>
  </table>
</section>
<section class="page">
  <h2>3 · Próximos hitos</h2>
  <ol>
    <li>Publicación en registros (npm / PyPI / Packagist) — pendiente de aprobación.</li>
    <li>Runners nativos por plataforma.</li>
    <li>Vista previa remota opcional con autenticación.</li>
  </ol>
  <blockquote>«Un PDF fiable es aquel que puedes medir.»</blockquote>
  <p class="foot">Página 3 de 3 · generado con YamPdf</p>
</section>`,
		css: `@page { size: A4; margin: 20mm }
body { font-family: system-ui, sans-serif; color: #1a1a2e; font-size: 11pt }
.page { break-after: page }
.page:last-child { break-after: auto }
.cover { display: flex; flex-direction: column; justify-content: center; height: 240mm }
.kicker { letter-spacing: 3pt; font-size: 9pt; color: #2E6FD8; font-weight: 700 }
h1 { font-size: 28pt; color: #0A1E5E; line-height: 1.15; margin: 6mm 0 }
.meta { color: #666 }
.rule { width: 30mm; height: 2mm; background: #3FE0D0; margin: 8mm 0 }
.abstract { font-size: 12pt; color: #333; max-width: 130mm }
h2 { color: #0A1E5E; font-size: 15pt; border-bottom: 1px solid #3FE0D0; padding-bottom: 2mm }
ul, ol { padding-left: 6mm } li { margin: 2mm 0 }
table { width: 100%; border-collapse: collapse; margin-top: 4mm }
th { background: #0A1E5E; color: #F7F0E3; text-align: left; padding: 2.5mm }
td { padding: 2.5mm; border-bottom: 1px solid #ddd }
blockquote { border-left: 3px solid #2E6FD8; padding-left: 4mm; font-style: italic; color: #444 }
.foot { margin-top: 16mm; font-size: 9pt; color: #888 }`,
	},
	{
		id: 'labels',
		builtin: true,
		name: { en: 'Label sheet 3×4 (12 labels, 2 pages)', es: 'Hoja de 12 etiquetas 3×4 (2 páginas)' },
		size: 'A4',
		html: `<div class="sheet">
  <div class="label"><b>Producto 01</b><span>SKU 100-001</span><i>4,50 €</i></div>
  <div class="label"><b>Producto 02</b><span>SKU 100-002</span><i>6,20 €</i></div>
  <div class="label"><b>Producto 03</b><span>SKU 100-003</span><i>3,90 €</i></div>
  <div class="label"><b>Producto 04</b><span>SKU 100-004</span><i>8,00 €</i></div>
  <div class="label"><b>Producto 05</b><span>SKU 100-005</span><i>2,75 €</i></div>
  <div class="label"><b>Producto 06</b><span>SKU 100-006</span><i>9,95 €</i></div>
  <div class="label"><b>Producto 07</b><span>SKU 100-007</span><i>5,10 €</i></div>
  <div class="label"><b>Producto 08</b><span>SKU 100-008</span><i>7,40 €</i></div>
  <div class="label"><b>Producto 09</b><span>SKU 100-009</span><i>3,30 €</i></div>
  <div class="label"><b>Producto 10</b><span>SKU 100-010</span><i>11,00 €</i></div>
  <div class="label"><b>Producto 11</b><span>SKU 100-011</span><i>4,85 €</i></div>
  <div class="label"><b>Producto 12</b><span>SKU 100-012</span><i>6,60 €</i></div>
  <div class="label"><b>Producto 13</b><span>SKU 100-013</span><i>2,95 €</i></div>
  <div class="label"><b>Producto 14</b><span>SKU 100-014</span><i>8,75 €</i></div>
  <div class="label"><b>Producto 15</b><span>SKU 100-015</span><i>5,50 €</i></div>
  <div class="label"><b>Producto 16</b><span>SKU 100-016</span><i>7,20 €</i></div>
  <div class="label"><b>Producto 17</b><span>SKU 100-017</span><i>3,60 €</i></div>
  <div class="label"><b>Producto 18</b><span>SKU 100-018</span><i>9,10 €</i></div>
  <div class="label"><b>Producto 19</b><span>SKU 100-019</span><i>4,05 €</i></div>
  <div class="label"><b>Producto 20</b><span>SKU 100-020</span><i>6,85 €</i></div>
  <div class="label"><b>Producto 21</b><span>SKU 100-021</span><i>2,50 €</i></div>
  <div class="label"><b>Producto 22</b><span>SKU 100-022</span><i>10,25 €</i></div>
  <div class="label"><b>Producto 23</b><span>SKU 100-023</span><i>5,95 €</i></div>
  <div class="label"><b>Producto 24</b><span>SKU 100-024</span><i>7,65 €</i></div>
</div>`,
		css: `@page { size: A4; margin: 10mm }
* { margin: 0; box-sizing: border-box }
body { font-family: system-ui, sans-serif }
.sheet { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm }
.label {
  height: 62mm; padding: 4mm;
  border: 0.4mm dashed #999; border-radius: 2mm;
  border-left: 2mm solid #0A1E5E;
  display: flex; flex-direction: column; gap: 1.5mm;
  break-inside: avoid;
}
.label b { font-size: 11pt; color: #0A1E5E }
.label span { font-size: 8pt; color: #555 }
.label i { margin-top: auto; font-style: normal; font-weight: 700;
  font-size: 13pt; color: #2E6FD8 }`,
	},
	{
		id: 'mixed',
		builtin: true,
		name: { en: 'Mixed sizes: A4 cover + A5 insert + label', es: 'Tamaños mixtos: portada A4 + inserto A5 + etiqueta' },
		size: 'css',
		html: `<section class="cover">
  <h1>Dossier de producto</h1>
  <p>Portada en A4</p>
  <div class="band"></div>
</section>
<section class="insert">
  <h2>Ficha técnica (A5)</h2>
  <p>Este inserto usa un tamaño de página distinto dentro del mismo PDF: cada sección declara su propio <code>@page</code> con nombre.</p>
  <ul><li>Material: cartón reciclado</li><li>Peso: 350 g/m²</li><li>Acabado: mate</li></ul>
</section>
<section class="tag">
  <b>MUESTRA</b>
  <span>100 × 50 mm</span>
</section>`,
		css: `/* Each named page rule gives one section its own physical size. */
@page cover { size: A4; margin: 20mm }
@page insert { size: A5; margin: 14mm }
@page tag { size: 100mm 50mm; margin: 0 }
* { margin: 0; box-sizing: border-box }
body { font-family: system-ui, sans-serif; color: #1a1a2e }
.cover { page: cover; break-after: page; height: 250mm;
  display: flex; flex-direction: column; justify-content: center }
.cover h1 { font-size: 30pt; color: #0A1E5E }
.cover p { color: #666; margin-top: 4mm }
.band { width: 40mm; height: 3mm; background: linear-gradient(90deg, #3FE0D0, #2E6FD8); margin-top: 8mm }
.insert { page: insert; break-after: page }
.insert h2 { color: #0A1E5E; border-bottom: 1px solid #3FE0D0; padding-bottom: 2mm; margin-bottom: 4mm }
.insert ul { padding-left: 6mm; margin-top: 4mm }
.insert li { margin: 1.5mm 0 }
.tag { page: tag; width: 100mm; height: 50mm; padding: 5mm;
  background: #0A1E5E; color: #F7F0E3;
  display: flex; flex-direction: column; gap: 2mm }
.tag b { font-size: 16pt; letter-spacing: 2pt; color: #3FE0D0 }`,
	},
];

const KEY = 'yampdf-examples';
const STYLE_TYPES = new Set<StyleLanguage>(['css', 'scss', 'sass', 'less']);
export const TEMPLATE_ARCHIVE_FORMAT = 'yampdf-templates';
export const TEMPLATE_ARCHIVE_VERSION = 3;
const PROJECTION_RUNTIMES = new Set<NonNullable<TemplateRecord['projectionRuntime']>>(['ts', 'js', 'web-ts', 'web-js', 'php', 'python', 'c']);
const TEMPLATE_OPERATIONS = new Set<NonNullable<TemplateRecord['operation']>>(['off', 'count', 'data']);
const TEMPLATE_REPEAT_ORDERS = new Set<NonNullable<TemplateRecord['repeatOrder']>>(['sequential', 'interleaved']);

function validPageSize(value: unknown): value is string | [string, string] {
	return typeof value === 'string' || (Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === 'string'));
}
function normalizeExample(value: unknown): Example | null {
	if (!value || typeof value !== 'object') return null;
	const raw = value as Partial<Example>;
	if (typeof raw.html !== 'string' || typeof raw.css !== 'string' || !validPageSize(raw.size)) return null;
	if (!raw.name || typeof raw.name.en !== 'string' || typeof raw.name.es !== 'string') return null;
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
		? Math.min(raw.repeatCount, 1000)
		: undefined;
	return {
		id: typeof raw.id === 'string' && raw.id ? raw.id : createRecordId('user'),
		name,
		html: raw.html,
		css: raw.css,
		styleType,
		size: raw.size,
		...(dataJson !== undefined ? { dataJson } : {}),
		...(typeof raw.projection === 'string' ? { projection: raw.projection } : {}),
		...(projectionRuntime ? { projectionRuntime } : {}),
		...(operation ? { operation } : {}),
		...(repeatEnabled !== undefined ? { repeatEnabled } : {}),
		...(repeatOrder ? { repeatOrder } : {}),
		...(repeatCount !== undefined ? { repeatCount } : {}),
		...(typeof raw.mediaArchive === 'string' ? { mediaArchive: raw.mediaArchive } : {}),
		builtin: false,
	};
}
function templateSignature(example: Example): string {
	return JSON.stringify([
		example.name,
		example.html,
		example.css,
		example.styleType ?? 'css',
		example.size,
		example.dataJson ?? '[]',
		example.projection ?? '',
		example.projectionRuntime ?? 'web-ts',
		example.operation ?? 'off',
		example.repeatEnabled ?? false,
		example.repeatOrder ?? 'sequential',
		example.repeatCount ?? 1,
		example.mediaArchive ?? '',
	]);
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
	const updated = normalizeExample({ ...ex, id });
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
	const candidates = Array.isArray(parsed)
		? parsed
		: parsed && typeof parsed === 'object' && Array.isArray((parsed as { templates?: unknown }).templates)
			? (parsed as { templates: unknown[] }).templates
			: null;
	if (!candidates) throw new Error('Invalid YamPdf template archive');
	const templates = candidates.map(normalizeExample).filter((example): example is Example => example !== null);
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
	const signatures = new Set(existing.map(templateSignature));
	let imported = 0;
	let skipped = candidates.length - templates.length;
	for (const candidate of templates) {
		candidate.builtin = false;
		const signature = templateSignature(candidate);
		if (signatures.has(signature)) { skipped++; continue; }
		const collision = findRecordNameCollision([...BUILTIN_EXAMPLES, ...existing], candidate.name);
		if (collision && (!options.overwrite || collision.builtin)) { skipped++; continue; }
		if (collision) {
			const index = existing.findIndex((record) => record.id === collision.id);
			signatures.delete(templateSignature(existing[index]!));
			candidate.id = collision.id;
			existing[index] = candidate;
		} else {
			candidate.id = createRecordId('user');
			existing.push(candidate);
		}
		signatures.add(signature);
		imported++;
	}
	storage.set(KEY, JSON.stringify(existing));
	return { imported, skipped };
}

export function allExamples(storage: StorageAdapter): Example[] {
	return [...BUILTIN_EXAMPLES, ...loadUserExamples(storage)];
}