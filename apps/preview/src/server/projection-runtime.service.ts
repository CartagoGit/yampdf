import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { nativeExecute } from '../../../../tools/scripts/rust/native.helper.ts';
import { pageSizeForItem } from '../client/page-size.ui.ts';
import type {
	ProjectionBaseDocument,
	ProjectionDocument,
	ProjectionRuntime,
	RenderBatchJob,
} from '../client/projection-adapter.ui.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../../../..');
const TOP = ROOT.includes('/.cache/') ? ROOT.slice(0, ROOT.indexOf('/.cache/')) : ROOT;
const WORKER = join(ROOT, 'core/target/release/yampdf-worker');
const LOCAL_ENGINE = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const SHARED_ENGINE = join(TOP, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const ENGINE = existsSync(LOCAL_ENGINE) ? LOCAL_ENGINE : SHARED_ENGINE;
const SETSID = '/usr/bin/setsid';
const DOCKER = '/usr/bin/docker';
const MAX_CODE_BYTES = 50_000;
const MAX_INPUT_BYTES = 2_000_000;
const DEFAULT_TIMEOUT_MS = 15_000;
const TOOLBOX_IMAGE = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';

export interface ServerProjectionRequest {
	runtime: Exclude<ProjectionRuntime, 'browser-ts' | 'browser-js' | 'c-job'>;
	code: string;
	data: unknown[];
	assets?: Record<string, string>;
	baseDocument: ProjectionBaseDocument;
	repeatOrder?: RenderBatchJob['repeatOrder'];
}

export interface ServerProjectionResult {
	runtime: ServerProjectionRequest['runtime'];
	job: RenderBatchJob;
	pdfBase64: string;
}

export class ProjectionRuntimeError extends Error {
	constructor(
		readonly diagnostic: { code: string; operation: 'projection'; message: string },
	) {
		super(`[${diagnostic.code}] ${diagnostic.operation}: ${diagnostic.message}`);
	}
}

function projectionError(code: string, message: string): ProjectionRuntimeError {
	return new ProjectionRuntimeError({ code, operation: 'projection', message });
}

function ensureProjectionWorker(): string {
	if (existsSync(WORKER)) return WORKER;
	const result = spawnSync('cargo', ['build', '--release', '--bin', 'yampdf-worker'], {
		cwd: join(ROOT, 'core'),
		encoding: 'utf8',
		timeout: 600_000,
	});
	if (result.status !== 0 || !existsSync(WORKER)) {
		throw projectionError('ENGINE_UNAVAILABLE', (result.stderr ?? 'native yampdf-worker build failed').slice(-600));
	}
	return WORKER;
}

function assertRequest(request: ServerProjectionRequest): void {
	if (!Array.isArray(request.data)) throw projectionError('INVALID_INPUT', 'Projection data must be an array');
	if (request.repeatOrder !== undefined && request.repeatOrder !== 'sequential' && request.repeatOrder !== 'interleaved') {
		throw projectionError('INVALID_INPUT', 'Projection repeat order must be sequential or interleaved');
	}
	if (!request.code.trim()) throw projectionError('INVALID_INPUT', 'Projection source is required');
	if (Buffer.byteLength(request.code, 'utf8') > MAX_CODE_BYTES) throw projectionError('INVALID_INPUT', 'Projection source exceeds 50 KB');
	if (Buffer.byteLength(JSON.stringify(request), 'utf8') > MAX_INPUT_BYTES) throw projectionError('INVALID_INPUT', 'Projection input exceeds 2 MB');
}

interface RuntimeInvocation {
	command: string;
	args: string[];
	containerName?: string;
}

function hostExecutable(envName: string, candidates: string[]): string | null {
	const explicit = process.env[envName];
	if (explicit && existsSync(explicit)) return explicit;
	return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

export function containerMountedPath(path: string): string | null {
	if (path.startsWith(`${ROOT}/`)) return `/work/${path.slice(ROOT.length + 1)}`;
	if (TOP !== ROOT && path.startsWith(`${TOP}/`)) return path;
	return null;
}

function phpInvocation(scriptPath: string): RuntimeInvocation {
	const php = hostExecutable('YAMPDF_PHP', ['/usr/bin/php', '/usr/local/bin/php', '/bin/php']);
	if (php) return { command: SETSID, args: [php, scriptPath] };
	if (!existsSync(DOCKER)) throw projectionError('RUNTIME_UNAVAILABLE', 'PHP is not installed and Docker is unavailable for the YamPdf toolbox');
	const containerName = `yampdf-projection-${randomUUID().slice(0, 12)}`;
	const relative = scriptPath.startsWith(`${ROOT}/`) ? scriptPath.slice(ROOT.length + 1) : null;
	const containerEngine = containerMountedPath(ENGINE);
	if (!relative) throw projectionError('IO_ERROR', 'Projection temporary script is outside the mounted repository');
	return {
		command: SETSID,
		containerName,
		args: [
			DOCKER,
			'run',
			'--rm',
			'--name',
			containerName,
			'--network',
			'none',
			'--user',
			`${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
			'-v',
			`${ROOT}:/work`,
			...(TOP !== ROOT ? ['-v', `${TOP}:${TOP}`] : []),
			'-e',
			'YAMPDF_WORKER=/work/core/target/release/yampdf-worker',
			...(containerEngine ? ['-e', `YAMPDF_CHROME=${containerEngine}`] : []),
			'-w',
			'/work',
			TOOLBOX_IMAGE,
			'php',
			`/work/${relative}`,
		],
	};
}

function runtimeInvocation(runtime: ServerProjectionRequest['runtime'], scriptPath: string): RuntimeInvocation {
	if (runtime === 'server-php') return phpInvocation(scriptPath);
	if (runtime === 'server-python') {
		const python = hostExecutable('YAMPDF_PYTHON', ['/usr/bin/python3', '/usr/local/bin/python3']);
		if (!python) throw projectionError('RUNTIME_UNAVAILABLE', 'Python 3 is unavailable for projection execution');
		return { command: SETSID, args: [python, scriptPath] };
	}
	return { command: SETSID, args: [process.execPath, scriptPath] };
}

function killGroup(pid: number): void {
	try { process.kill(-pid, 'SIGKILL'); }
	catch { try { process.kill(pid, 'SIGKILL'); } catch {} }
}

async function runIsolated(invocation: RuntimeInvocation, options: { timeoutMs?: number; cwd?: string } = {}): Promise<{ stdout: string; stderr: string }> {
	if (!existsSync(SETSID)) throw projectionError('RUNTIME_UNAVAILABLE', 'setsid is required to bound projection processes');
	const child = Bun.spawn([invocation.command, ...invocation.args], {
		cwd: options.cwd ?? ROOT,
		stdout: 'pipe',
		stderr: 'pipe',
		env: {
			...process.env,
			YAMPDF_WORKER: WORKER,
			...(existsSync(ENGINE) ? { YAMPDF_CHROME: ENGINE } : {}),
		},
	});
	let timedOut = false;
	const timer = setTimeout(() => {
		timedOut = true;
		killGroup(child.pid);
		if (invocation.containerName) spawnSync(DOCKER, ['rm', '-f', invocation.containerName], { stdio: 'ignore' });
	}, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
	const [stdout, stderr, exitCode] = await Promise.all([
		new Response(child.stdout).text(),
		new Response(child.stderr).text(),
		child.exited,
	]);
	clearTimeout(timer);
	if (timedOut) throw projectionError('RUNTIME_TIMEOUT', `Projection exceeded ${options.timeoutMs ?? DEFAULT_TIMEOUT_MS} ms`);
	if (exitCode !== 0) throw projectionError('PROJECTION_FAILED', stderr.trim().slice(0, 600) || `Projection runtime exited ${exitCode}`);
	return { stdout, stderr };
}

function bunScript(inputPath: string): string {
	const bindingPath = join(ROOT, 'bindings/ts/src/index.ts');
	return `import { renderBatch } from ${JSON.stringify(bindingPath)};
const request = await Bun.file(${JSON.stringify(inputPath)}).json();
const project = new Function('item', 'index', 'asset', 'base', request.code);
const asset = (reference) => request.assets?.[reference] ?? reference;
const freezeDeep = (value) => {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const nested of Array.isArray(value) ? value : Object.values(value)) freezeDeep(nested);
  return Object.freeze(value);
};
const documents = request.data.map((item, index) => {
  const base = freezeDeep(structuredClone(request.baseDocument));
  const generated = project(item, index, asset, base);
  if (!generated || typeof generated !== 'object' || Array.isArray(generated)) throw new Error('Projection ' + index + ' did not return a document object');
  return { ...request.baseDocument, ...generated, size: request.itemSizes[index] };
});
const repeatOrder = request.repeatOrder === 'interleaved' ? 'interleaved' : 'sequential';
const job = { contractVersion: 0, operation: 'renderBatch', repeatOrder, documents: documents.map((document) => ({ ...document, contractVersion: 0, operation: 'render' })) };
const pdf = repeatOrder === 'interleaved' ? null : renderBatch(documents);
process.stdout.write(JSON.stringify({ job, pdfBase64: pdf ? Buffer.from(pdf).toString('base64') : '' }));
`;
}

function pythonScript(inputPath: string): string {
	const bindingPath = join(ROOT, 'bindings/python/src');
	return `import base64, json, sys
sys.path.insert(0, ${JSON.stringify(bindingPath)})
from yampdf import render_batch
with open(${JSON.stringify(inputPath)}, 'r', encoding='utf-8') as handle:
    request = json.load(handle)
namespace = {}
body = request['code'].splitlines() or ['return None']
source = 'def project(item, index, asset, base):\\n' + '\\n'.join('    ' + line for line in body)
exec(compile(source, '<projection>', 'exec'), namespace)
project = namespace['project']
assets = request.get('assets', {})
def asset(reference):
    return assets.get(reference, reference)
class FrozenList(list):
    def __setitem__(self, key, value): pass
    def __delitem__(self, key): pass
    def __iadd__(self, value): return self
    def __imul__(self, value): return self
    def append(self, value): pass
    def clear(self): pass
    def extend(self, value): pass
    def insert(self, index, value): pass
    def pop(self, index=-1): return None
    def remove(self, value): pass
    def reverse(self): pass
    def sort(self, *args, **kwargs): pass
class FrozenDict(dict):
    def __setitem__(self, key, value): pass
    def __delitem__(self, key): pass
    def __ior__(self, value): return self
    def clear(self): pass
    def pop(self, key, default=None): return self.get(key, default)
    def popitem(self): return None
    def setdefault(self, key, default=None): return self.get(key, default)
    def update(self, *args, **kwargs): pass
def freeze(value):
    if isinstance(value, dict): return FrozenDict((key, freeze(nested)) for key, nested in value.items())
    if isinstance(value, list): return FrozenList(freeze(nested) for nested in value)
    return value
documents = []
for index, item in enumerate(request['data']):
    base = freeze(request['baseDocument'])
    generated = project(item, index, asset, base)
    if not isinstance(generated, dict):
        raise TypeError(f'Projection {index} did not return a document object')
    documents.append({**request['baseDocument'], **generated, 'size': request['itemSizes'][index]})
repeat_order = 'interleaved' if request.get('repeatOrder') == 'interleaved' else 'sequential'
job = {'contractVersion': 0, 'operation': 'renderBatch', 'repeatOrder': repeat_order, 'documents': [{**document, 'contractVersion': 0, 'operation': 'render'} for document in documents]}
pdf = None if repeat_order == 'interleaved' else render_batch(documents)
print(json.dumps({'job': job, 'pdfBase64': '' if pdf is None else base64.b64encode(pdf).decode('ascii')}))
`;
}

function phpScript(inputPath: string, container: boolean): string {
	const requestPath = container && inputPath.startsWith(`${ROOT}/`) ? `/work/${inputPath.slice(ROOT.length + 1)}` : inputPath;
	const functionsPath = container ? '/work/bindings/php/src/functions.php' : join(ROOT, 'bindings/php/src/functions.php');
	return `<?php
declare(strict_types=1);
require ${JSON.stringify(functionsPath)};
final class YamPdfFrozenProjectionArray implements ArrayAccess, Countable, IteratorAggregate, JsonSerializable
{
    private function __construct(private array $values) {}

    public static function from(mixed $value): mixed
    {
        if (!is_array($value)) return $value;
        $values = [];
        foreach ($value as $key => $nested) $values[$key] = self::from($nested);
        return new self($values);
    }

    public function offsetExists(mixed $offset): bool { return array_key_exists($offset, $this->values); }
    public function offsetGet(mixed $offset): mixed { return $this->values[$offset] ?? null; }
    public function offsetSet(mixed $offset, mixed $value): void {}
    public function offsetUnset(mixed $offset): void {}
    public function count(): int { return count($this->values); }
    public function getIterator(): Traversable { yield from $this->values; }
    public function jsonSerialize(): array { return $this->values; }
}
$request = json_decode(file_get_contents(${JSON.stringify(requestPath)}), true, 512, JSON_THROW_ON_ERROR);
$assets = is_array($request['assets'] ?? null) ? $request['assets'] : [];
$asset = static fn (string $reference): string => $assets[$reference] ?? $reference;
$project = eval('return static function ($item, $index, $asset, $base) {' . $request['code'] . '};');
if (!is_callable($project)) throw new RuntimeException('Projection did not compile');
$documents = [];
foreach ($request['data'] as $index => $item) {
    $base = YamPdfFrozenProjectionArray::from($request['baseDocument']);
    $generated = $project($item, $index, $asset, $base);
    if (!is_array($generated)) throw new TypeError("Projection {$index} did not return an array");
    $document = array_merge($request['baseDocument'], $generated);
    $document['size'] = $request['itemSizes'][$index];
    $documents[] = $document;
}
$jobDocuments = array_map(static fn (array $document): array => array_merge($document, ['contractVersion' => 0, 'operation' => 'render']), $documents);
$repeatOrder = ($request['repeatOrder'] ?? 'sequential') === 'interleaved' ? 'interleaved' : 'sequential';
$job = ['contractVersion' => 0, 'operation' => 'renderBatch', 'repeatOrder' => $repeatOrder, 'documents' => $jobDocuments];
$pdf = $repeatOrder === 'interleaved' ? null : \\YamPdf\\renderBatch($documents);
echo json_encode(['job' => $job, 'pdfBase64' => $pdf === null ? '' : base64_encode($pdf)], JSON_THROW_ON_ERROR);
`;
}

function scriptForRuntime(runtime: ServerProjectionRequest['runtime'], inputPath: string, scriptPath: string): string {
	if (runtime === 'server-python') return pythonScript(inputPath);
	if (runtime === 'server-php') return phpScript(inputPath, !hostExecutable('YAMPDF_PHP', ['/usr/bin/php', '/usr/local/bin/php', '/bin/php']));
	return bunScript(inputPath);
}

function scriptExtension(runtime: ServerProjectionRequest['runtime']): string {
	if (runtime === 'server-php') return 'php';
	if (runtime === 'server-python') return 'py';
	return 'ts';
}

export async function executeServerProjection(
	request: ServerProjectionRequest,
	options: { timeoutMs?: number } = {},
): Promise<ServerProjectionResult> {
	assertRequest(request);
	ensureProjectionWorker();
	const baseSize = pageSizeForItem('A4', { size: request.baseDocument.size });
	const runtimeRequest = {
		...request,
		itemSizes: request.data.map((item, index) => pageSizeForItem(baseSize, item, index)),
	};
	const cache = join(ROOT, '.cache/yampdf');
	mkdirSync(cache, { recursive: true });
	const temp = mkdtempSync(join(cache, 'projection-'));
	try {
		const inputPath = join(temp, 'input.json');
		const scriptPath = join(temp, `projection.${scriptExtension(request.runtime)}`);
		writeFileSync(inputPath, JSON.stringify(runtimeRequest));
		writeFileSync(scriptPath, scriptForRuntime(request.runtime, inputPath, scriptPath));
		const invocation = runtimeInvocation(request.runtime, scriptPath);
		const { stdout } = await runIsolated(invocation, { timeoutMs: options.timeoutMs });
		const parsed = JSON.parse(stdout) as Omit<ServerProjectionResult, 'runtime'>;
		if (!parsed?.job || typeof parsed.pdfBase64 !== 'string' || parsed.job.operation !== 'renderBatch') {
			throw projectionError('IO_ERROR', 'Projection runtime returned an invalid result');
		}
		if (request.repeatOrder === 'interleaved') {
			parsed.pdfBase64 = nativeExecute(parsed.job).toString('base64');
		}
		if (!parsed.pdfBase64) throw projectionError('IO_ERROR', 'Projection runtime returned no PDF bytes');
		return { ...parsed, runtime: request.runtime };
	} catch (error) {
		if (error instanceof ProjectionRuntimeError) throw error;
		throw projectionError('PROJECTION_FAILED', String((error as Error).message ?? error));
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
}

export async function validateServerProjectionSource(
	runtime: ServerProjectionRequest['runtime'],
	source: string,
	options: { timeoutMs?: number } = {},
): Promise<void> {
	if (Buffer.byteLength(source, 'utf8') > MAX_CODE_BYTES) throw projectionError('INVALID_INPUT', 'Projection source exceeds 50 KB');
	if (!source.trim()) throw projectionError('INVALID_INPUT', 'Projection source is required');
	if (runtime === 'server-ts' || runtime === 'server-js') {
		try { new Function('item', 'index', 'asset', 'base', source); return; }
		catch (error) { throw projectionError('INVALID_INPUT', String((error as Error).message ?? error)); }
	}
	const cache = join(ROOT, '.cache/yampdf');
	mkdirSync(cache, { recursive: true });
	const temp = mkdtempSync(join(cache, 'projection-validate-'));
	try {
		const extension = runtime === 'server-php' ? 'php' : 'py';
		const scriptPath = join(temp, `projection.${extension}`);
		if (runtime === 'server-php') {
			const hostPhp = hostExecutable('YAMPDF_PHP', ['/usr/bin/php', '/usr/local/bin/php', '/bin/php']);
			writeFileSync(scriptPath, `<?php\n$project = static function ($item, $index, $asset, $base) { ${source}\n};\n`);
			const invocation = hostPhp
				? { command: SETSID, args: [hostPhp, '-l', scriptPath] }
				: phpInvocation(`${scriptPath}.lint-placeholder`);
			if (!hostPhp) {
				const relative = scriptPath.slice(ROOT.length + 1);
				invocation.args = [...invocation.args.slice(0, -1), '-l', `/work/${relative}`];
			}
			await runIsolated(invocation, { timeoutMs: options.timeoutMs });
			return;
		}
		const body = source.split(/\r?\n/u).map((line) => `    ${line}`).join('\n');
		writeFileSync(scriptPath, `def project(item, index, asset, base):\n${body}\n`);
		const python = hostExecutable('YAMPDF_PYTHON', ['/usr/bin/python3', '/usr/local/bin/python3']);
		if (!python) throw projectionError('RUNTIME_UNAVAILABLE', 'Python 3 is unavailable for projection validation');
		await runIsolated({ command: SETSID, args: [python, '-m', 'py_compile', scriptPath] }, { timeoutMs: options.timeoutMs });
	} catch (error) {
		if (error instanceof ProjectionRuntimeError) throw error;
		throw projectionError('INVALID_INPUT', String((error as Error).message ?? error));
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
}
