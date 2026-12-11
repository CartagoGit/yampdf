#!/usr/bin/env bun
// Prove ordered PDF merge parity across the public bindings using the shared
// generated image corpus. Outputs stay in memory; no merged PDFs are staged.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { merge, mergeBytes } from '../../../product/yampdf/bindings/ts/src/index.ts';
import { parseFrames } from '../../../product/yampdf/bindings/ts/src/worker-frame.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const fixtureGenerator = join(ROOT, 'tools/scripts/fixtures/image-corpus.script.ts');
const generated = spawnSync('bun', [fixtureGenerator, '--verify'], { cwd: ROOT, encoding: 'utf8' });
if (generated.status !== 0) throw new Error(`shared image corpus generation failed: ${(generated.stderr || generated.stdout).slice(-2000)}`);
const cache = join(ROOT, '.cache/yampdf/image-corpus/v1');
const corpus = ['pdf-v1.4-flate-masks-colors.pdf', 'pdf-v1.7-dct-icc.pdf', 'pdf-v1.7-mixed-ascii85-dct-flate.pdf'];
const paths = corpus.map((name) => join(cache, name));
const sourceBytes = paths.map((path) => readFileSync(path));
const expectedBoxes = [{ w: 215.9, h: 279.4 }, { w: 127, h: 176.389 }, { w: 127, h: 176.389 }];

function insist(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}
function run(command: string, args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv; encoding?: BufferEncoding } = {}) {
	const result = spawnSync(command, args, { cwd: options.cwd ?? ROOT, env: options.env ?? process.env, encoding: options.encoding ?? null, maxBuffer: 128 * 1024 * 1024 });
	if (result.error || result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.error ?? result.stderr?.toString().slice(-2000)}`);
	return result.stdout as Buffer | string;
}
function workerReply(worker: string, jobs: object[], expected: number): (Buffer | unknown)[] {
	const raw = spawnSync(worker, [], { cwd: ROOT, env: process.env, input: jobs.map((job) => JSON.stringify(job)).join('\n'), encoding: null, maxBuffer: 128 * 1024 * 1024 });
	if (raw.error || raw.status !== 0) throw new Error(`worker baseline failed: ${raw.error ?? raw.stderr?.toString().slice(-2000)}`);
	return parseFrames(raw.stdout, expected);
}
function sameBytes(actual: Buffer, expected: Buffer, label: string): void {
	insist(actual.equals(expected), `${label}: merged bytes differ from direct worker baseline (${actual.length} vs ${expected.length} bytes)`);
}
function checkBoxes(pdf: Buffer, label: string, worker: string): void {
	const result = workerReply(worker, [{ contractVersion: 0, operation: 'inspect', bytesBase64: pdf.toString('base64') }], 1)[0] as { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean };
	insist(result.pages === expectedBoxes.length, `${label}: expected ${expectedBoxes.length} pages, got ${result.pages}`);
	insist(!result.encrypted, `${label}: merged PDF unexpectedly encrypted`);
	insist(result.boxesMm.length === expectedBoxes.length && result.boxesMm.every((box, i) =>
		Math.abs(box.w - expectedBoxes[i]!.w) < 1e-4 && Math.abs(box.h - expectedBoxes[i]!.h) < 1e-4),
	`${label}: page boxes differ: ${JSON.stringify(result.boxesMm)}`);
}

const supplied = process.env.YAMPDF_PARITY_WORKER ?? process.env.YAMPDF_WORKER;
const built = join(ROOT, 'product/yampdf/core/target/release/yampdf-worker');
let worker = supplied ?? (existsSync(built) ? built : '');
insist(worker !== '' && existsSync(worker), 'native worker not found; set YAMPDF_PARITY_WORKER or build core/target/release/yampdf-worker');
worker = join(ROOT, relative(ROOT, worker));
if (!worker.startsWith(ROOT)) {
	const staged = join(ROOT, '.cache/yampdf/binding-parity/yampdf-worker');
	mkdirSync(dirname(staged), { recursive: true }); copyFileSync(worker, staged); chmodSync(staged, 0o755); worker = staged;
}
process.env.YAMPDF_WORKER = worker;

const directPath = workerReply(worker, [{ contractVersion: 0, operation: 'merge', inputs: paths }], 1)[0] as Buffer;
const directBytes = workerReply(worker, [{ contractVersion: 0, operation: 'merge', inputsBase64: sourceBytes.map((bytes) => bytes.toString('base64')) }], 1)[0] as Buffer;
sameBytes(directBytes, directPath, 'direct worker path/byte baseline');

const tsPath = merge(paths);
const tsBytes = mergeBytes(sourceBytes);
sameBytes(tsPath, directPath, 'TypeScript path merge');
sameBytes(tsBytes, directBytes, 'TypeScript byte merge');

const pythonCode = String.raw`
import base64, json, os, sys
sys.path.insert(0, '/work/product/yampdf/bindings/python/src')
from yampdf import merge, merge_bytes
paths = json.loads(os.environ['YAMPDF_PARITY_PATHS'])
def read(path):
    with open(path, 'rb') as f: return f.read()
print(json.dumps({'path': base64.b64encode(merge(paths)).decode(), 'bytes': base64.b64encode(merge_bytes([read(p) for p in paths])).decode()}))
`;
const phpCode = String.raw`
require '/work/product/yampdf/bindings/php/src/functions.php';
$paths = json_decode(getenv('YAMPDF_PARITY_PATHS'), true, 512, JSON_THROW_ON_ERROR);
$bytes = array_map(static fn(string $p): string => (string)file_get_contents($p), $paths);
echo json_encode(['path' => base64_encode(\YamPdf\merge($paths)), 'bytes' => base64_encode(\YamPdf\mergeBytes($bytes))], JSON_THROW_ON_ERROR), "\n";
`;

const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
const docker = '/usr/bin/docker';
const env = { ...process.env, YAMPDF_WORKER: worker, YAMPDF_PARITY_PATHS: JSON.stringify(paths) };
const dockerArgs = ['run', '--rm', '--network=none', '--user', user, '-v', `${ROOT}:/work`, '-w', '/work', '-e', `YAMPDF_WORKER=/work/${relative(ROOT, worker)}`, '-e', `YAMPDF_PARITY_PATHS=${JSON.stringify(paths.map((path) => `/work/${relative(ROOT, path)}`))}`, 'yampdf-toolbox'];
function toolboxRuntime(runtime: 'python3' | 'php', code: string): Record<string, string> {
	const output = run(docker, [...dockerArgs, runtime, runtime === 'php' ? '-r' : '-c', code], { env, encoding: 'utf8' }) as string;
	const line = output.trim().split('\n').at(-1);
	insist(line, `${runtime} parity helper returned no result`);
	return JSON.parse(line) as Record<string, string>;
}
const python = toolboxRuntime('python3', pythonCode);
const php = toolboxRuntime('php', phpCode);
for (const [lang, result] of [['Python', python], ['PHP', php]] as const) {
	const pathBytes = Buffer.from(result.path!, 'base64');
	const byteBytes = Buffer.from(result.bytes!, 'base64');
	sameBytes(pathBytes, directPath, `${lang} path merge`);
	sameBytes(byteBytes, directBytes, `${lang} byte merge`);
}
for (const [label, bytes] of [
	['worker path', directPath], ['worker bytes', directBytes], ['TS path', tsPath], ['TS bytes', tsBytes],
	['Python path', Buffer.from(python.path!, 'base64')], ['Python bytes', Buffer.from(python.bytes!, 'base64')],
	['PHP path', Buffer.from(php.path!, 'base64')], ['PHP bytes', Buffer.from(php.bytes!, 'base64')],
] as const) checkBoxes(bytes, label, worker);

console.log(`cross-binding merge parity: PASS (TS/Python/PHP path+bytes match worker; ${expectedBoxes.length} ordered pages and boxes verified in memory)`);
