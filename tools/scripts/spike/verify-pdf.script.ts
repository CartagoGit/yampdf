#!/usr/bin/env bun
// YamPdf independent PDF oracle: parse xref/MediaBox directly from PDF bytes
// (no Chromium, no rendering library) and verify dimensions.
// 1 mm = 72/25.4 pt. Tolerance: 0.2 mm (provisional roadmap target).
// Tools convention §3.1 (TS + Bun).
// Usage: bun tools/scripts/spike/verify-pdf.script.ts <file.pdf> <widthMm> <heightMm> [minPages]
import { readFileSync } from 'node:fs';

const [file, wMm, hMm, minPagesArg] = process.argv.slice(2);
if (!file) { console.error('usage: verify-pdf.script.ts <file.pdf> <widthMm> <heightMm> [minPages]'); process.exit(2); }
const buf = readFileSync(file);
const text = buf.toString('latin1');

const PT_PER_MM = 72 / 25.4;
const tolPt = 0.2 * PT_PER_MM;

// Collect MediaBox entries (spike-grade: fixtures use uncompressed object
// headers; production will use a real PDF library — independence deliberate).
const boxes = [...text.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)]
	.map((m) => ({ w: Number(m[3]) - Number(m[1]), h: Number(m[4]) - Number(m[2]) }));
const pageCount = (text.match(/\/Type\s*\/Page[^s]/g) ?? []).length;

if (boxes.length === 0) { console.error(JSON.stringify({ file, error: 'no MediaBox found (compressed xref? spike parser limit)' })); process.exit(1); }

const results: Record<string, unknown> = {
	file, pages: pageCount,
	boxes: boxes.map((b) => ({ wMm: +(b.w / PT_PER_MM).toFixed(3), hMm: +(b.h / PT_PER_MM).toFixed(3) })),
};
let ok = true;
if (wMm !== undefined) {
	const wantW = Number(wMm) * PT_PER_MM, wantH = Number(hMm) * PT_PER_MM;
	for (const b of boxes) {
		if (Math.abs(b.w - wantW) > tolPt || Math.abs(b.h - wantH) > tolPt) ok = false;
	}
	results.expectedMm = { w: Number(wMm), h: Number(hMm) };
	results.toleranceMm = 0.2;
}
if (minPagesArg && pageCount < Number(minPagesArg)) { ok = false; results.minPages = Number(minPagesArg); }

// Selectable text: Tj/TJ operators in plain streams, or embedded fonts when
// content streams are compressed (Chrome compresses; fonts are the signal).
results.hasTextOperators = /\bTj\b|\bTJ\b/.test(text);
results.hasEmbeddedFonts = /\/FontFile[23]?\b/.test(text);
results.textSelectable = results.hasTextOperators || results.hasEmbeddedFonts;
results.pass = ok;
console.log(JSON.stringify(results, null, 2));
process.exit(ok ? 0 : 1);