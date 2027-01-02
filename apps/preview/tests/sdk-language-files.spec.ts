import { afterAll, describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { sdkSourceSet } from '../src/client/sdk-files.ui.ts';
import type { NeutralJob, SdkLanguage } from '../src/client/sdk-source.registry.ts';

const root = join(import.meta.dir, '../../..');
const scratch = join(root, '.cache/yampdf');
mkdirSync(scratch, { recursive: true });
const runRoot = mkdtempSync(join(scratch, 'sdk-files-transport-'));

afterAll(() => rmSync(runRoot, { recursive: true, force: true }));

const fakeWorker = `#!/usr/bin/env python3
import json, struct, sys
from pathlib import Path
raw = sys.stdin.buffer.read()
with Path(__file__).with_name('capture.jsonl').open('ab') as capture:
    capture.write(raw + b'\\n')
for line in raw.splitlines():
    job = json.loads(line)
    if job.get('operation') == 'save':
        kind, payload = 'json', json.dumps({'path': job['path']}).encode()
    else:
        kind, payload = 'pdf', b'%PDF-'
    header = json.dumps({'ok': True, 'kind': kind, 'payloadLength': len(payload)}).encode()
    sys.stdout.buffer.write(struct.pack('>I', len(header)) + header + payload)
`;

function writeBundle(directory: string, language: SdkLanguage, job: NeutralJob, mode: 'inline' | 'files' = 'files'): string {
	const set = sdkSourceSet(language, mode, job);
	for (const file of set.files) {
		const path = join(directory, file.path);
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, file.content);
	}
	return set.entrypoint;
}

const interpreterTimeoutMs = 15_000;
const interpreterCaseTimeoutMs = 2 * interpreterTimeoutMs + 5_000;

function runGenerated(language: 'php' | 'python', directory: string, entrypoint: string): Record<string, unknown>[] {
	const relativeDirectory = relative(root, directory).split('\\').join('/');
	const workerPath = join(directory, 'fake-worker');
	writeFileSync(workerPath, fakeWorker);
	chmodSync(workerPath, 0o700);
	const capturePath = join(directory, 'capture.jsonl');
	const env = { ...process.env, YAMPDF_WORKER: workerPath };
	const processOptions = { encoding: 'utf8' as const, timeout: interpreterTimeoutMs };
	let result;
	if (language === 'php') {
		result = spawnSync('/usr/bin/docker', [
			'run', '--rm', '--network', 'none', '-v', `${root}:/work`, '-w', `/work/${relativeDirectory}`,
			'-e', `YAMPDF_WORKER=/work/${relativeDirectory}/fake-worker`,
			'-e', 'YAMPDF_PHP_AUTOLOAD=/work/product/yampdf/bindings/php/src/functions.php',
			'yampdf-toolbox:latest', 'php', entrypoint,
		], { ...processOptions, cwd: root });
	} else {
		result = spawnSync('/usr/bin/python3', [entrypoint], {
			...processOptions,
			cwd: directory,
			env: { ...env, PYTHONPATH: join(root, 'product/yampdf/bindings/python/src') },
		});
	}
	if (result.error) throw new Error(`${language} generated entrypoint could not complete`, { cause: result.error });
	if (result.status !== 0) throw new Error(`${language} generated entrypoint failed: ${result.stderr || result.stdout}`);
	const captureText = readFileSync(capturePath, 'utf8');
	const requests = captureText.trim().split('\n').map((line) => {
		try { return JSON.parse(line) as Record<string, unknown>; }
		catch (error) { throw new Error(`${language} captured malformed worker input ${JSON.stringify(captureText)}: ${String(error)}`); }
	});
	return requests;
}

describe('generated PHP and Python files transport', () => {
	test.each(['php', 'python'] as const)('%s reconstructs heterogeneous batches and repeat data exactly', (language) => {
		const jobs: NeutralJob[] = [
			{
				contractVersion: 0,
				operation: 'renderBatch',
				repeatOrder: 'interleaved',
				documents: [
					{ contractVersion: 0, operation: 'render', html: '\uFEFF<p>A</p>\r\n', styles: [{ type: 'css', content: 'p{color:red}\r\n' }, { type: 'css', content: 'p{margin:0}' }], size: 'A4' },
					{ contractVersion: 0, operation: 'render', html: '<p>B</p>', styles: [{ type: 'css', content: 'p{color:blue}' }], size: 'Letter' },
				],
			},
			{
				contractVersion: 0,
				operation: 'repeat',
				repeat: { data: [{ marker: 'external-only-1', empty: {}, numeric: { '0': 'zero', '1': 'one' } }, {}] },
				html: '<p>Repeat</p>',
				styles: [{ type: 'css', content: 'p{color:navy}' }],
			},
		];
		for (const [index, job] of jobs.entries()) {
			const directory = join(runRoot, `${language}-${index}`);
			mkdirSync(directory, { recursive: true });
			const entrypoint = writeBundle(directory, language, job);
			const entry = readFileSync(join(directory, entrypoint), 'utf8');
			expect(entry).not.toContain('job.json');
			if (job.operation === 'repeat') expect(entry).not.toContain('external-only-');
			const requests = runGenerated(language, directory, entrypoint);
			expect(requests[0]).toEqual(job as unknown as Record<string, unknown>);
			expect(requests[1]?.operation).toBe('save');
			if (job.operation === 'repeat') {
				expect(JSON.parse(readFileSync(join(directory, 'data.json'), 'utf8'))).toEqual(job.repeat!.data);
			} else {
				expect(() => readFileSync(join(directory, 'data.json'), 'utf8')).toThrow();
			}
		}
	}, interpreterCaseTimeoutMs);

	test('generated PHP preserves literal dollar signs and rejects missing files before rendering', () => {
		const job = { contractVersion: 0, operation: 'render', html: "<p>Sam's $value in \u03a9</p>" } satisfies NeutralJob;
		const inline = join(runRoot, 'php-inline');
		mkdirSync(inline);
		const inlineEntry = writeBundle(inline, 'php', job, 'inline');
		expect(runGenerated('php', inline, inlineEntry)[0]).toEqual(job);

		const incomplete = join(runRoot, 'php-missing');
		mkdirSync(incomplete);
		const fileEntry = writeBundle(incomplete, 'php', job);
		unlinkSync(join(incomplete, 'document.html'));
		expect(() => runGenerated('php', incomplete, fileEntry)).toThrow('Could not read document.html');
		expect(() => readFileSync(join(incomplete, 'capture.jsonl'))).toThrow();
	}, interpreterCaseTimeoutMs);

	test('generated TypeScript file entries typecheck against the checked-in binding for batch and repeat data', () => {
		const jobs: NeutralJob[] = [
			{
				contractVersion: 0,
				operation: 'renderBatch',
				repeatOrder: 'interleaved',
				documents: [{ contractVersion: 0, operation: 'render', html: '<p>Typed</p>', styles: [{ type: 'css', content: 'p{color:navy}' }] }],
			},
			{ contractVersion: 0, operation: 'repeat', repeat: { data: [{ empty: {}, numeric: { '0': 'zero', '1': 'one' } }] }, html: '<p>Data</p>' },
		];
		const binding = join(root, 'product/yampdf/bindings/ts/src/index.ts');
		const entryPaths = jobs.map((job, index) => {
			const directory = join(runRoot, `ts-${index}`);
			mkdirSync(directory, { recursive: true });
			const entrypoint = writeBundle(directory, 'ts', job);
			const entryPath = join(directory, entrypoint);
			const source = readFileSync(entryPath, 'utf8').replace("from 'yampdf';", `from '${binding}';`);
			writeFileSync(entryPath, source);
			return entryPath;
		});
		const check = spawnSync('bun', [
			'x', 'tsc', '--noEmit', '--strict', '--target', 'ES2022', '--module', 'ESNext',
			'--moduleResolution', 'Bundler', '--resolveJsonModule', '--allowImportingTsExtensions',
			'--skipLibCheck', '--types', 'bun', ...entryPaths,
		], { cwd: root, encoding: 'utf8', timeout: 15_000 });
		expect(check.status, check.error?.message || check.stderr || check.stdout).toBe(0);
	}, 20_000);
});
