#!/usr/bin/env bun
// YamPdf batch benchmark — REAL lifecycle waits (S1), one RenderSession per
// job (engine reuse). Measures wall time and peak RSS of the engine process
// tree; optional direct-CLI cold baseline; asserts zero orphan processes.
// Tools convention §3.1 (TS + Bun).
// Usage: bun tools/scripts/spike/bench.script.ts [--counts 1,100,1000] [--direct N]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderSession, DEFAULT_ENGINE } from './render-session.script.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const outDir = join(root, '.cache/yampdf/bench');
mkdirSync(outDir, { recursive: true });
const CHROME = process.env.YAMPDF_CHROME ?? DEFAULT_ENGINE;

const countsArg = process.argv.indexOf('--counts');
const counts = (countsArg > -1 ? process.argv[countsArg + 1]! : '1,100').split(',').map(Number);
const directArg = process.argv.indexOf('--direct');
const directCount = directArg > -1 ? Number(process.argv[directArg + 1]) : 3;

function treeRssKb(pid: number): number {
	const out = spawnSync('bash', ['-c', `
		pids=${pid}
		frontier=${pid}
		while [ -n "$frontier" ]; do
			kids=$(pgrep -P "$(echo $frontier | tr ' ' ',')" 2>/dev/null | tr '\\n' ' ')
			frontier="$kids"
			[ -n "$kids" ] && pids="$pids $kids"
		done
		ps -o rss= -p $(echo $pids | tr ' ' ',') 2>/dev/null | awk '{s+=$1} END {print s+0}'
	`], { encoding: 'utf8' });
	return Number(out.stdout.trim()) || 0;
}

interface BatchResult { count: number; ms: number; perLabelMs: number; peakRssKb: number; totalBytes: number }

async function batch(count: number, htmlPath: string): Promise<BatchResult> {
	const session = await new RenderSession({ chrome: CHROME }).start();
	let peakRss = 0, bytes = 0;
	const t0 = performance.now();
	let ms = 0;
	try {
		for (let i = 0; i < count; i++) {
			bytes += (await session.render({ htmlPath, js: false })).length;
			if (i % 10 === 0 || i === count - 1) peakRss = Math.max(peakRss, treeRssKb(session.proc!.pid!));
		}
		ms = performance.now() - t0;
	} finally {
		await session.close();
	}
	return { count, ms: Math.round(ms), perLabelMs: +(ms / count).toFixed(1), peakRssKb: peakRss, totalBytes: bytes };
}

async function directCli(count: number, htmlPath: string) {
	const results: number[] = [];
	for (let i = 0; i < count; i++) {
		const profileDir = mkdtempSync(join(tmpdir(), 'yampdf-direct-'));
		const out = join(outDir, `direct-${i}.pdf`);
		const t0 = performance.now();
		const r = spawnSync(CHROME, ['--headless', `--user-data-dir=${profileDir}`, '--no-first-run',
			'--disable-background-networking', '--disable-component-update', '--disable-sync',
			'--password-store=basic', '--use-mock-keychain',
			`--print-to-pdf=${out}`, '--no-pdf-header-footer', `file://${htmlPath}`], { timeout: 30000 });
		results.push(Math.round(performance.now() - t0));
		rmSync(profileDir, { recursive: true, force: true });
		if (r.status !== 0) throw new Error(`direct chrome failed: ${r.status}`);
	}
	return { count, perLabelMsSamples: results, medianMs: results.slice().sort((a, b) => a - b)[Math.floor(results.length / 2)] };
}

function orphanCheck(): string {
	const out = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
	return out.stdout.trim();
}

async function main(): Promise<void> {
	const sass = join(root, 'tools/scripts/toolbox/sass-docker.script.ts');
	const css = spawnSync('bun', [sass, '--no-source-map', join(root, 'tools/scripts/spike/fixtures/label.scss')], { encoding: 'utf8' });
	if (css.status !== 0) { console.error(css.stderr); process.exit(1); }
	writeFileSync(join(outDir, 'label.css'), css.stdout);
	writeFileSync(join(outDir, 'label.html'), readFileSync(join(root, 'tools/scripts/spike/fixtures/label.html')));
	const htmlPath = join(outDir, 'label.html');

	const report: Record<string, unknown> = {
		engine: 'chrome-headless-shell (pinned)', waits: 'lifecycle load+networkIdle (S1, no page-JS)',
		chromeVersion: spawnSync(CHROME, ['--version'], { encoding: 'utf8' }).stdout.trim(),
		date: new Date().toISOString(), batches: [] as BatchResult[], direct: null,
	};
	for (const c of counts) (report.batches as BatchResult[]).push(await batch(c, htmlPath));
	if (directCount > 0) report.direct = await directCli(directCount, htmlPath);
	await new Promise((r) => setTimeout(r, 500));
	report.orphans = orphanCheck();
	report.cleanupPass = report.orphans === '';
	writeFileSync(join(outDir, 'bench-report-s1.json'), JSON.stringify(report, null, 2));
	console.log(JSON.stringify(report, null, 2));
	if (!report.cleanupPass) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });