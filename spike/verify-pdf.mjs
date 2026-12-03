#!/usr/bin/env node
// Independent PDF oracle for the S0 spike: parse xref/MediaBox directly from
// the PDF bytes (no Chromium, no rendering library) and verify dimensions.
// 1 mm = 72/25.4 pt. Tolerance: 0.2 mm (provisional roadmap target).
// Usage: node spike/verify-pdf.mjs <file.pdf> <widthMm> <heightMm> [minPages]
import { readFileSync } from 'node:fs';

const [file, wMm, hMm, minPagesArg] = process.argv.slice(2);
if (!file) { console.error('usage: verify-pdf.mjs <file.pdf> <widthMm> <heightMm> [minPages]'); process.exit(2); }
const buf = readFileSync(file);
const text = buf.toString('latin1');

const PT_PER_MM = 72 / 25.4;
const tolPt = 0.2 * PT_PER_MM;

// Collect MediaBox entries (spike-grade: fixtures are uncompressed object streams;
// production will use a real PDF library — this independence is deliberate).
const boxes = [...text.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)]
  .map((m) => ({ x0: +m[1], y0: +m[2], w: +m[3] - +m[1], h: +m[4] - +m[2] }));
const pageCount = (text.match(/\/Type\s*\/Page[^s]/g) ?? []).length;

if (boxes.length === 0) { console.error(JSON.stringify({ file, error: 'no MediaBox found (compressed xref? spike parser limit)' })); process.exit(1); }

const results = { file, pages: pageCount, boxes: boxes.map((b) => ({ wMm: +(b.w / PT_PER_MM).toFixed(3), hMm: +(b.h / PT_PER_MM).toFixed(3) })) };
let ok = true;
if (wMm !== undefined) {
  const wantW = +wMm * PT_PER_MM, wantH = +hMm * PT_PER_MM;
  for (const b of boxes) {
    if (Math.abs(b.w - wantW) > tolPt || Math.abs(b.h - wantH) > tolPt) ok = false;
  }
  results.expectedMm = { w: +wMm, h: +hMm };
  results.toleranceMm = 0.2;
}
if (minPagesArg && pageCount < +minPagesArg) { ok = false; results.minPages = +minPagesArg; }

// Selectable text presence: Tj/TJ operators in plain streams, or embedded
// fonts (FontFile/FontFile2/FontFile3) when content streams are compressed —
// Chrome compresses streams, so fonts are the reliable spike-grade signal.
// Production will use a real PDF library for text extraction.
results.hasTextOperators = /\bTj\b|\bTJ\b/.test(text);
results.hasEmbeddedFonts = /\/FontFile[23]?\b/.test(text);
results.textSelectable = results.hasTextOperators || results.hasEmbeddedFonts;
results.pass = ok;
console.log(JSON.stringify(results, null, 2));
process.exit(ok ? 0 : 1);