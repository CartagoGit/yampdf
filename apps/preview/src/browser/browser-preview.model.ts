import { normalizePageSize, type PageSize } from '../client/page-size.ui.ts';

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

const paperMm: Record<string, readonly [number, number]> = {
	A3: [297, 420], A4: [210, 297], A5: [148, 210], Letter: [215.9, 279.4], Legal: [215.9, 355.6],
};

function millimeters(length: string): number {
	const value = Number.parseFloat(length);
	if (length.endsWith('in')) return value * 25.4;
	if (length.endsWith('cm')) return value * 10;
	if (length.endsWith('pt')) return value * 25.4 / 72;
	return value;
}

// A screen canvas represents the first, unnamed page. Mirror the applicable
// descriptors into an isolated element so Chromium resolves importance, source
// order, feature queries and cascade layers itself.
function canvasPaperRules(rules: CSSRuleList, firstSide: string): string {
	const output: string[] = [];
	for (const rule of rules) {
		if (rule instanceof CSSPageRule) {
			const size = rule.style.getPropertyValue('size');
			if (!size) continue;
			for (const selector of rule.selectorText.split(',')) {
				const page = selector.trim();
				if (page !== '' && page !== ':first' && page !== firstSide) continue;
				const target = page === ':first' ? '.page.page' : page === firstSide ? '.page' : ':where(.page)';
				output.push(`${target}{--paper-size:${size}${rule.style.getPropertyPriority('size') ? '!important' : ''}}`);
			}
		} else if (rule instanceof CSSMediaRule) {
			// A print-only group contributes to paper geometry even on screen.
			const media = Array.from(rule.media).map(query => query.replace(/^(not\s+|only\s+)?(print|screen)\b/iu,
				(_, modifier: string | undefined, type: string) => (modifier ?? '') + (type === 'print' ? 'all' : 'print')));
			output.push(`@media ${media.join(',')}{${canvasPaperRules(rule.cssRules, firstSide)}}`);
		} else if (rule instanceof CSSSupportsRule) {
			output.push(`@supports ${rule.conditionText}{${canvasPaperRules(rule.cssRules, firstSide)}}`);
		} else if (typeof CSSLayerBlockRule !== 'undefined' && rule instanceof CSSLayerBlockRule) {
			output.push(`@layer ${rule.name}{${canvasPaperRules(rule.cssRules, firstSide)}}`);
		} else if (typeof CSSLayerStatementRule !== 'undefined' && rule instanceof CSSLayerStatementRule) {
			output.push(rule.cssText);
		}
	}
	return output.join('\n');
}

function declaredPaper(css: string, preview?: Document): string | undefined {
	// Non-browser catalog consumers operate on the catalog's simple page declarations.
	if (typeof document === 'undefined') return /@page\s*\{[^}]*?\bsize\s*:\s*([^;}]+)/iu.exec(css)?.[1];
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(css);
	const doc = preview ?? document;
	const direction = getComputedStyle(doc.documentElement).direction;
	const cascade = canvasPaperRules(sheet.cssRules, direction === 'rtl' ? ':left' : ':right');
	if (!cascade) return undefined;
	const probeStyle = doc.createElement('style');
	probeStyle.textContent = cascade;
	const host = doc.createElement('div');
	host.hidden = true;
	const shadow = host.attachShadow({ mode: 'closed' });
	const page = doc.createElement('div');
	page.className = 'page';
	shadow.append(probeStyle, page);
	doc.documentElement.append(host);
	try { return getComputedStyle(page).getPropertyValue('--paper-size').trim() || undefined; }
	finally { host.remove(); }
}

export function browserPageSize(size: PageSize | null, css: string, preview?: Document): readonly [number, number] {
	const declaration = size === 'css' ? declaredPaper(css, preview) : undefined;
	const orientation = declaration?.match(/\b(landscape|portrait)\b/iu)?.[0];
	const paper = declaration?.replace(/!important\s*$/iu, '').replace(/\b(landscape|portrait)\b/iu, '').trim().toLowerCase();
	const named = Object.keys(paperMm).find(key => key.toLowerCase() === paper);
	const normalized = normalizePageSize(named ?? paper ?? size);
	if (Array.isArray(normalized)) return [millimeters(normalized[0]), millimeters(normalized[1])];
	const dimensions = paperMm[normalized ?? 'A4'] ?? paperMm.A4!;
	return orientation?.toLowerCase() === 'landscape' ? [dimensions[1], dimensions[0]] : dimensions;
}

export function browserPaperSize(widthMm: number, heightMm: number): string {
	return `size:${widthMm}mm ${heightMm}mm`;
}

export function browserPreviewCanvasStyle(widthMm: number, heightMm: number): string {
	// The canvas is the fallback before authored styles. Explicit dimensions
	// are applied separately after those styles, as in the native renderer.
	return `@page{${browserPaperSize(widthMm, heightMm)};margin:0}html{background:#e8ebf1}body{box-sizing:border-box;width:${widthMm}mm;min-height:${heightMm}mm;margin:16px auto;padding:0;background:#fff;color:#17213a;box-shadow:0 6px 24px #0a1e5e22}@media screen{html:root>body{margin-inline:auto!important}}@media print{html{background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{width:auto;min-height:0;margin:0;padding:0;box-shadow:none;zoom:1!important}}`;
}

export function browserPreviewShellDocument(widthMm = 210, heightMm = 297): string {
	return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${BROWSER_PREVIEW_CSP}"><style id="browser-preview-canvas">${browserPreviewCanvasStyle(widthMm, heightMm)}</style><style id="browser-preview-user-style"></style><style id="browser-preview-paper"></style></head><body></body></html>`;
}
