// YamPdf preview — examples gallery. Built-in bilingual named examples plus
// user examples persisted through a storage adapter (localStorage in browser,
// in-memory in tests). No business data leaves the machine.

export interface Example {
	id: string;
	name: { en: string; es: string };
	html: string;
	css: string;
	size: string; // 'css' | 'A4' | 'A5' | 'Letter' | '100x50'
	builtin?: boolean;
}

export interface StorageAdapter {
	get(key: string): string | null;
	set(key: string, value: string): void;
}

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
];

const KEY = 'yampdf-examples';

export function loadUserExamples(storage: StorageAdapter): Example[] {
	try {
		const raw = storage.get(KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw) as Example[];
		return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.html === 'string' && typeof e.css === 'string') : [];
	} catch { return []; }
}

export function saveUserExample(storage: StorageAdapter, ex: Omit<Example, 'id' | 'builtin'>): Example {
	const user = loadUserExamples(storage);
	const created: Example = { ...ex, id: `user-${Date.now().toString(36)}` };
	user.push(created);
	storage.set(KEY, JSON.stringify(user));
	return created;
}

export function deleteUserExample(storage: StorageAdapter, id: string): void {
	const user = loadUserExamples(storage).filter((e) => e.id !== id);
	storage.set(KEY, JSON.stringify(user));
}

export function allExamples(storage: StorageAdapter): Example[] {
	return [...BUILTIN_EXAMPLES, ...loadUserExamples(storage)];
}