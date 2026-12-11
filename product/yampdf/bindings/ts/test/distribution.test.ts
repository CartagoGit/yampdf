import { spawnSync } from 'node:child_process';
import { expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const packageRoot = resolve(import.meta.dir, '..');
const productRoot = resolve(packageRoot, '../..');
const repoRoot = resolve(productRoot, '../..');
const names = [
	'YamPdfBindingError', 'compose', 'inspect', 'merge', 'mergeBytes', 'mergeFiles', 'nativeVersion',
	'render', 'renderBatch', 'renderNative', 'repeat', 'save', 'split', 'version',
].sort();

const typedConsumer = `
import {
	compose, inspect, merge, mergeBytes, mergeFiles, render, renderBatch, repeat, save, split,
	type ClientOptions, type FileMergeOptions, type ImageOptimization, type InspectResult, type PdfBytes,
} from 'yampdf';
const options: ClientOptions = { timeoutMs: 2000 };
const imageOptimization: ImageOptimization = { mode: 'lossless' };
const page = { html: '<p>typed</p>', imageOptimization };
const one: Uint8Array = render(page, options);
const batch: Uint8Array = renderBatch([page], options);
const repeated: Uint8Array | Promise<Uint8Array> = repeat({ repeat: { ...page, count: 2 } }, options);
const merged: Uint8Array = merge(['a.pdf', 'b.pdf'], options);
const sources: readonly PdfBytes[] = [one, Buffer.from(one), new ArrayBuffer(16)];
const mergedBytes: Uint8Array = mergeBytes(sources, options);
const fileOptions: FileMergeOptions = { ...options, overwrite: true, deadlineMs: 1500 };
const fileMergePath: string = mergeFiles(['a.pdf', 'b.pdf'], 'merged.pdf', fileOptions);
const pages: Uint8Array[] = split('a.pdf', ['1'], options);
const geometry: InspectResult = inspect('a.pdf', options);
const composed: Uint8Array = compose(['a.pdf'], 'A4', options);
const filepath: string = save(Buffer.from(one), 'test.pdf');
// @ts-expect-error path merge expects path strings
merge([one], options);
// @ts-expect-error binary merge expects bytes
mergeBytes(['a.pdf'], options);
// @ts-expect-error file merge requires a path destination
mergeFiles(['a.pdf'], one, fileOptions);
void [batch, repeated, merged, mergedBytes, fileMergePath, pages, geometry, composed, filepath];
`;

test('built entrypoints and declarations support ESM and CommonJS on Node 18', () => {
	const node = process.env.YAMPDF_NODE_RUNTIME ?? 'node';
	const build = spawnSync('bun', ['tools/scripts/package/build-ts-binding.script.ts'], { cwd: repoRoot, encoding: 'utf8' });
	if (build.status !== 0) throw new Error(build.stderr || build.stdout || String(build.error));
	const consumer = mkdtempSync(join(tmpdir(), 'yampdf-node-binding-'));
	try {
		mkdirSync(join(consumer, 'node_modules'));
		symlinkSync(packageRoot, join(consumer, 'node_modules/yampdf'), 'junction');
		const version = spawnSync(node, ['--version'], { encoding: 'utf8' });
		expect(version.status).toBe(0);
		const major = Number(version.stdout.trim().replace(/^v/, '').split('.')[0]);
		expect(major).toBeGreaterThanOrEqual(18);
		const assertApi = `
			if (typeof Bun !== 'undefined') throw new Error('Node import exposed Bun');
			let diagnostic;
			try { api.nativeVersion(); } catch (error) { diagnostic = error.diagnostic?.code; }
			console.log(JSON.stringify({ names: Object.keys(api).sort(), diagnostic }));
		`;
		const esm = spawnSync(node, ['--input-type=module', '-e', `const api = await import('yampdf'); ${assertApi}`],
			{ cwd: consumer, encoding: 'utf8' });
		const cjs = spawnSync(node, ['-e', `const api = require('yampdf'); ${assertApi}`],
			{ cwd: consumer, encoding: 'utf8' });
		for (const result of [esm, cjs]) {
			if (result.status !== 0) throw new Error(result.stderr || String(result.error));
			expect(JSON.parse(result.stdout.trim())).toEqual({ names, diagnostic: 'UNSUPPORTED_CAPABILITY' });
		}

		const modules = ['esm.mts', 'commonjs.cts'].map((name) => join(consumer, name));
		for (const file of modules) writeFileSync(file, typedConsumer);
		const types = spawnSync('bun', [join(repoRoot, 'node_modules/typescript/bin/tsc'), '--noEmit', '--strict',
			'--skipLibCheck', '--module', 'Node18', '--typeRoots', join(repoRoot, 'node_modules/@types'), '--types', 'bun',
			...modules,
		], { cwd: consumer, encoding: 'utf8' });
		if (types.status !== 0) throw new Error(types.stdout || types.stderr || String(types.error));
	} finally {
		rmSync(consumer, { recursive: true, force: true });
	}
});
