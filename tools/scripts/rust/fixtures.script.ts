#!/usr/bin/env bun
// Shared contract fixtures gate: every declarative case in
// fixtures/contract/cases.json rendered by the native Rust core, judged by
// the independent qpdf oracle
// (pages + mm geometry). Never hash-only, never another yampdf path.
// Usage: bun tools/scripts/rust/fixtures.script.ts
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { nativeExecute } from './native.helper.ts';
import { qpdfInspect } from './qpdf.helper.ts';
import { orphanEnginePidsForScope } from './engine-process.helper.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const ENGINE_SCOPE = `fixtures-${process.pid}-${randomUUID()}`;
process.env.YAMPDF_TEST_ENGINE_SCOPE = ENGINE_SCOPE;
function fail(msg: string): never { console.error(`FIXTURES FAIL: ${msg}`); process.exit(1); }

// Engine must be provisioned (native manager; verified download).
const ENGINE = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
if (!existsSync(ENGINE)) {
	const fe = spawnSync('bun', ['tools/scripts/engine/fetch-engine.script.ts'], { cwd: ROOT, stdio: 'inherit', timeout: 300000 });
	if (fe.status !== 0) fail('fetch-engine');
}

interface Case {
	id: string;
	html: string;
	styles?: { type: 'css' | 'scss' | 'sass'; content?: string; file?: string }[];
	size?: string | [string, string];
	expect: { pages: number; widthMm: number; textMarker: string };
}
const cases = (JSON.parse(readFileSync(join(ROOT, 'fixtures/contract/cases.json'), 'utf8')) as { cases: Case[] }).cases;
if (cases.length === 0) fail('no fixture cases');

let pass = 0;
for (const c of cases) {
	const job = {
		contractVersion: 0, operation: 'render',
		html: c.html,
		...(c.styles ? { styles: c.styles.map((s) => s.file ? { ...s, file: join(ROOT, s.file) } : s) } : {}),
		...(c.size ? { size: c.size } : {}),
	};
	const pdf = nativeExecute(job);
	if (pdf.subarray(0, 5).toString() !== '%PDF-') fail(`${c.id}: not a PDF`);
	const info = qpdfInspect(pdf);
	if (info.pages !== c.expect.pages) fail(`${c.id}: pages=${info.pages} expected=${c.expect.pages}`);
	if (Math.abs(info.boxesMm[0]!.w - c.expect.widthMm) > 0.5) fail(`${c.id}: width=${info.boxesMm[0]!.w} expected≈${c.expect.widthMm}`);
	console.log(`· case ${c.id}: ${info.pages} pages, ${info.boxesMm[0]!.w}mm — qpdf-verified`);
	pass++;
}

// Zero orphan engines after the suite.
const leakedEngines = orphanEnginePidsForScope(ENGINE_SCOPE);
if (leakedEngines.length > 0) fail(`orphan engines owned by this fixture run: ${leakedEngines.join(', ')}`);
console.log(`FIXTURES PASS (${pass}/${cases.length} native renders, qpdf oracle, zero owned orphans)`);
