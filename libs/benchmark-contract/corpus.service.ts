import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import documents from '../../fixtures/benchmarks/render-documents.json';
import { isPreviewDocument, type BenchmarkWorkload } from './workload.registry.ts';
import { previewBenchmarkDocument, previewBenchmarkText } from './preview-corpus.service.ts';

const fixtureFonts = readFileSync(new URL('../../fixtures/styles/fonts.css', import.meta.url), 'utf8');
const rasterSwatch = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const media = `<figure><svg aria-label="Vector bar chart" role="img" width="72" height="30" viewBox="0 0 72 30"><rect x="3" y="12" width="24" height="18" fill="#114477"/><rect x="36" y="4" width="30" height="26" fill="#208064"/></svg><img src="${rasterSwatch}" width="32" height="16" alt="Raster swatch"></figure>`;

function stableOrder(_name: string, value: unknown): unknown {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
	return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left < right ? -1 : Number(left > right)));
}

export function evidenceDigest(value: unknown): string {
	return `sha256:${createHash('sha256').update(JSON.stringify(value, stableOrder)).digest('hex')}`;
}

function documentContent(workload: BenchmarkWorkload, index: number) {
	const { document, seed, sourceCount, uniqueSources } = workload.corpus;
	if (!Number.isSafeInteger(index) || index < 0 || index >= sourceCount) throw new RangeError('Benchmark corpus index is out of range');
	if (isPreviewDocument(document)) throw new Error('Expected a synthetic benchmark document');
	const template = documents.documents[document];
	if ('sections' in template) {
		const content = `<dl class="${template.style}">${template.sections.map(([key, value]) =>
			`<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
		return { template, content, expectedText: [template.title, ...template.sections.flat()] };
	}
	const sourceIndex = uniqueSources ? index : 0;
	const rows = Array.from({ length: template.rows }, (_, row) => {
		const id = `${seed}-${sourceIndex + 1}-${row + 1}`;
		const label = template.items[row % template.items.length];
		const units = (seed + sourceIndex * 17 + row * 31) % 97 + 1;
		return { id, label, units };
	});
	const content = template.style === 'table'
		? `<table><thead><tr><th scope="col">Item</th><th scope="col">Reference</th><th scope="col">Units</th></tr></thead><tbody>${rows.map(({ label, id, units }) => `<tr><th scope="row">${label}</th><td>${id}</td><td>${units}</td></tr>`).join('')}</tbody></table>`
		: `<ul class="${template.style}">${rows.map(({ label, id, units }) => `<li><strong>${label}</strong> <bdi>${id}</bdi> <span>${units}</span></li>`).join('')}</ul>`;
	const expectedText = [template.title, ...(template.style === 'table' ? ['Item', 'Reference', 'Units'] : []),
		...rows.flatMap(({ label, id, units }) => [label!, id, String(units)])];
	return { template, content, expectedText };
}

const sectionStyles = `
dl,dd {margin:0}
dl div {break-inside:avoid}
dt {font-weight:bold}
.resume div {padding:4mm 0;border-top:1px solid #aac3cb}
.resume dt {color:#185853;font-size:12pt;margin-bottom:1.5mm}
.ticket {display:grid;grid-template-columns:repeat(2,1fr);gap:4mm}
.ticket div {padding:4mm;border:1px dashed #25727c}
.ticket dd {font-size:12pt;margin-top:3mm}
.receipt {font:9pt monospace}
.receipt div,.statement div {display:flex;justify-content:space-between;padding:1.5mm 0;border-bottom:1px solid #ccd4dc}
.receipt div:nth-last-child(2) {border-top:2px solid #142744}
.statement div {padding:3mm;font-variant-numeric:tabular-nums}
.statement div:nth-child(even) {background:#f3f6f9}
.statement div:last-child {font-weight:bold;border-top:2px solid #142744}`;

export function createDocument(workload: BenchmarkWorkload, index: number) {
	if (isPreviewDocument(workload.corpus.document)) return previewBenchmarkDocument(workload.corpus.document, index);
	const { template, content } = documentContent(workload, index);
	const html = `<!doctype html><html lang="${template.language}" dir="${template.direction}"><head><meta charset="utf-8"><title>${template.title}</title></head><body><main><h1>${template.title}</h1>${template.style === 'media' ? media : ''}${content}</main></body></html>`;
	const { widthMm, heightMm } = template;
	// Keep the original reference CSS for archived inputs and non-render operations.
	const fixedLines = workload.corpus.renderLayoutVersion === 2;
	const bodyType = fixedLines ? 'text-rendering:geometricPrecision;font:10pt/16px' : 'font:10pt';
	const heading = fixedLines ? 'line-height:20px;margin:0 0 8px' : 'margin:0 0 2mm';
	const spacing = fixedLines ? '4px' : '1mm';
	const css = `${fixtureFonts}
@page {size:${widthMm}mm ${heightMm}mm;margin:4mm}
body {${bodyType} "Fixture Sans",sans-serif;color:#142744}
h1 {font-size:13pt;${heading}}
table {border-collapse:collapse;width:100%;text-align:start}
th,td {padding:.6mm;border-bottom:1px solid #bac1cb;text-align:start}
ul {margin:0;padding:0;list-style:none}
.grid,.media {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${spacing}}
li {padding:${spacing};break-inside:avoid}
.paged li {min-height:8mm}
.paged li:nth-child(30n + 1):not(:first-child) {break-before:page}
figure {display:flex;align-items:center;gap:3mm;margin:0 0 2mm}${'sections' in template ? sectionStyles : ''}`;
	return { html, css, widthMm, heightMm };
}

export function createDocumentExpectedText(workload: BenchmarkWorkload, index: number): string[] {
	if (isPreviewDocument(workload.corpus.document)) return previewBenchmarkText(workload.corpus.document, index);
	return documentContent(workload, index).expectedText;
}

export function workloadIdentity(workload: BenchmarkWorkload) {
	return {
		workloadDigest: evidenceDigest({ workload, corpusVersion: documents.version, reference: createDocument(workload, 0) }),
		semanticsDigest: evidenceDigest({ operation: workload.operation, semantics: workload.semantics }),
	};
}
