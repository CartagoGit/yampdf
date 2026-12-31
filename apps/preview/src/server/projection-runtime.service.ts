import { parseImageOptimization } from '../client/image-optimization.model.ts';
import { applyProjectionImageOptimization } from '../client/projection-adapter.ui.ts';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productCorePath } from '../../../../libs/native/product-path.helper.ts';
import { decodeNativeImageEvidenceResult, NativeError, type NativeProjectionEvidence } from '../../../../libs/native/native.helper.ts';
import { parseFrames, YamPdfBindingError } from '../../../../product/yampdf/bindings/ts/src/worker-frame.service.ts';
import { pageSizeForItem } from '../client/page-size.ui.ts';
import { projectionCallbackContract } from '../domain/projection-callback.contract.ts';
import type {
	ProjectionBaseDocument,
	RenderBatchJob,
} from '../client/projection-adapter.ui.ts';
import {
	PROJECTION_BOUNDARY_POLICY,
	validateProjectionCode,
	validateProjectionDecodedOutputBytes,
	validateProjectionInputBytes,
} from './projection-boundary.model.ts';
import type { ProjectionDeadline, ProjectionServerRuntime } from './projection-boundary.model.ts';
import {
	ProjectionRuntimeError,
	projectionError,
	runProjectionContainer,
	CONTAINER_PROJECTION_INPUT,
	remainingProjectionTime,
	startProjectionDeadline,
	withProjectionRunDirectory,
} from './projection-resource.service.ts';
import { authorizeProjectionRenderBatch, ProjectionRenderProfileError } from './projection-render-policy.model.ts';
import { prepareProjectionEngine, ProjectionEngineSelectionError } from './projection-engine.service.ts';
import type { SdkExecutionObservation } from '../domain/document-publication.model.ts';
import { repositoryRootsFrom } from '../../../../libs/native/repository-root.helper.ts';

export { ProjectionRuntimeError } from './projection-resource.service.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const { localRoot: ROOT, sharedRoot: TOP } = repositoryRootsFrom(HERE, join(HERE, '../../../..'));
const LOCAL_WORKER = join(productCorePath(ROOT), 'target/release/yampdf-worker');
const SHARED_WORKER = join(productCorePath(TOP), 'target/release/yampdf-worker');
const WORKER = existsSync(LOCAL_WORKER) ? LOCAL_WORKER : SHARED_WORKER;
const LOCAL_ENGINE = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const SHARED_ENGINE = join(TOP, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const ENGINE = existsSync(LOCAL_ENGINE) ? LOCAL_ENGINE : SHARED_ENGINE;


export interface ServerProjectionRequest {
	runtime: ProjectionServerRuntime;
	code: string;
	data: unknown[];
	assets?: Record<string, string>;
	baseDocument: ProjectionBaseDocument;
	repeatOrder?: RenderBatchJob['repeatOrder'];
}

export interface ServerProjectionResult {
	runtime: ServerProjectionRequest['runtime'];
	job: RenderBatchJob;
	info: ProjectionInspection;
	pdfBase64: string;
	imageEvidence: NativeProjectionEvidence | null;
	execution?: SdkExecutionObservation;
}

export interface ProjectionInspection {
	readonly pages: number;
	readonly boxesMm: readonly { readonly w: number; readonly h: number }[];
	readonly encrypted: boolean;
}

export interface ServerProjectionOptions {
	readonly timeoutMs?: number;
	readonly signal?: AbortSignal;
	readonly deadline?: ProjectionDeadline;
	/** Set only by the trusted Preview host for final or staged projections. */
	readonly includeImageEvidence?: boolean;
	/** Optional final renderer for the already authorised, normalized job. */
	readonly renderWithSdk?: (job: RenderBatchJob, deadline: ProjectionDeadline) => Promise<{ pdf: Buffer; execution: SdkExecutionObservation }>;
}

interface ProjectionContainerOptions extends ServerProjectionOptions {
	readonly containedWorker?: boolean;
	readonly engineBundle?: boolean;
	readonly enginePath?: string;
	readonly phase?: string;
	readonly preserveStdoutBytes?: boolean;
}

function assertRequest(request: ServerProjectionRequest): void {
	if (!Array.isArray(request.data)) throw projectionError('INVALID_INPUT', 'Projection data must be an array');
	if (request.repeatOrder !== undefined && request.repeatOrder !== 'sequential' && request.repeatOrder !== 'interleaved') {
		throw projectionError('INVALID_INPUT', 'Projection repeat order must be sequential or interleaved');
	}
	const validation = validateProjectionCode(request.code);
	if (!validation.ok) throw projectionError(validation.code, validation.message);
}

/** Normalize callback syntax. Callback execution remains inside the projection runtime. */
export async function compileTypeScriptProjectionSource(source: string): Promise<string> {
	const validation = validateProjectionCode(source);
	if (!validation.ok) throw projectionError(validation.code, validation.message);
	const { default: ts } = await import('typescript');
	const { outputText, diagnostics } = ts.transpileModule(source, {
		fileName: 'projection.ts',
		compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.Preserve },
		reportDiagnostics: true,
	});
	const error = diagnostics?.find(({ category }) => category === ts.DiagnosticCategory.Error);
	if (!error) return outputText;
	const message = ts.flattenDiagnosticMessageText(error.messageText, ' ');
	const position = error.start === undefined ? undefined : error.file?.getLineAndCharacterOfPosition(error.start);
	throw projectionError('INVALID_INPUT', position
		? `${message} (line ${position.line + 1}, column ${position.character + 1})`
		: message);
}

function assertInputBytes(serialized: string): void {
	const validation = validateProjectionInputBytes(Buffer.byteLength(serialized, 'utf8'));
	if (!validation.ok) throw projectionError(validation.code, validation.message);
}

function assertDecodedOutputBytes(bytes: Uint8Array): void {
	const validation = validateProjectionDecodedOutputBytes(bytes.byteLength);
	if (!validation.ok) throw projectionError('RUNTIME_OUTPUT_LIMIT', validation.message);
}

function parseWorkerFrame<T>(bytes: Uint8Array, operation: string): T {
	try {
		const [frame] = parseFrames(Buffer.from(bytes), 1);
		if (frame === undefined) throw projectionError('IO_ERROR', `Projection ${operation} worker returned no frame`);
		return frame as T;
	} catch (error) {
		if (error instanceof YamPdfBindingError) {
			throw projectionError(error.diagnostic.code, error.diagnostic.message);
		}
		if (error instanceof ProjectionRuntimeError) throw error;
		throw projectionError('IO_ERROR', `Projection ${operation} worker returned an invalid frame`);
	}
}

function assertProjectionInspection(value: unknown): ProjectionInspection {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw projectionError('IO_ERROR', 'Projection inspect worker returned invalid metadata');
	}
	const candidate = value as Partial<ProjectionInspection>;
	if (!Number.isSafeInteger(candidate.pages) || !Array.isArray(candidate.boxesMm)
		|| candidate.pages !== candidate.boxesMm.length || typeof candidate.encrypted !== 'boolean'
		|| candidate.boxesMm.some((box) => !box || !Number.isFinite(box.w) || !Number.isFinite(box.h))) {
		throw projectionError('IO_ERROR', 'Projection inspect worker returned invalid metadata');
	}
	return candidate as ProjectionInspection;
}

const PROJECTION_WORKER_MAX_BUFFER = PROJECTION_BOUNDARY_POLICY.limits.stdoutBytes;

function projectionWorkerScript(): string {
	return `const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const request = fs.readFileSync(${JSON.stringify(CONTAINER_PROJECTION_INPUT)});
const worker = process.env.YAMPDF_WORKER;
const result = spawnSync(worker, [], { input: request, maxBuffer: ${PROJECTION_WORKER_MAX_BUFFER}, env: process.env });
if (result.error?.code === 'ENOBUFS') {
  process.stderr.write('Projection worker output exceeded the finite byte limit');
  process.exit(1);
}
if (result.error || result.signal || result.status === null) {
  process.stderr.write('Projection worker could not complete within its container');
  process.exit(1);
}
if (result.stdout?.length) process.stdout.write(result.stdout);
if (!result.stdout?.length && result.status !== 0) {
  process.stderr.write('Projection worker returned no response frame');
  process.exit(1);
}
`;
}

async function runProjectionWorker(
	job: unknown,
	operation: string,
	runDirectory: string,
	options: ServerProjectionOptions & { readonly deadline: ProjectionDeadline },
	stdinLimitBytes = PROJECTION_BOUNDARY_POLICY.limits.decodedOutputBytes,
	includeImageEvidence = false,
): Promise<unknown> {
	if (!existsSync(WORKER)) throw projectionError('RUNTIME_UNAVAILABLE', 'The native worker is not available');
	let engineSelection: ReturnType<typeof prepareProjectionEngine> | undefined;
	if (operation === 'render') {
		try {
			engineSelection = prepareProjectionEngine(
				process.env.YAMPDF_ENGINE ?? process.env.YAMPDF_CHROME,
				ENGINE,
				runDirectory,
			);
		} catch (error) {
			if (error instanceof ProjectionEngineSelectionError) {
				throw projectionError('ENGINE_UNAVAILABLE', error.message);
			}
			throw error;
		}
	}
	const input = Buffer.from(`${JSON.stringify(job)}\n`, 'utf8');
	if (input.byteLength > stdinLimitBytes) {
		throw projectionError('RUNTIME_OUTPUT_LIMIT', `Projection ${operation} worker request exceeds its finite ${stdinLimitBytes} byte limit`);
	}
	const phase = operation === 'render' ? 'PDF render' : 'PDF inspection';
	remainingProjectionTime(options.deadline, `${phase.toLowerCase()} preparation`);
	const inputPath = join(runDirectory, 'input.json');
	const scriptPath = join(runDirectory, 'projection.js');
	writeRunFile(inputPath, input.toString('utf8'));
	writeRunFile(scriptPath, projectionWorkerScript());
	const result = await runProjectionRuntime('server-js', runDirectory, scriptPath, {
		...options,
		deadline: options.deadline,
		containedWorker: true,
		phase,
		enginePath: engineSelection?.hostPath,
		engineBundle: engineSelection?.bundle,
		preserveStdoutBytes: true,
	});
	if (!result.stdoutBytes) throw projectionError('IO_ERROR', `Projection ${operation} worker returned no binary frame`);
	if (includeImageEvidence) {
		try {
			return decodeNativeImageEvidenceResult(Buffer.from(result.stdoutBytes));
		} catch (error) {
			if (error instanceof NativeError) {
				throw projectionError(error.diagnostic.code, error.diagnostic.message);
			}
			throw error;
		}
	}
	return parseWorkerFrame(result.stdoutBytes, operation);
}


function writeRunFile(path: string, content: string): void {
	writeFileSync(path, content, { mode: 0o600 });
}

function projectionScriptPath(runtime: ProjectionServerRuntime, runDirectory: string): string {
	if (runtime === 'server-python') return join(runDirectory, 'projection.py');
	if (runtime === 'server-php') return join(runDirectory, 'projection.php');
	return join(runDirectory, 'projection.js');
}

async function runProjectionRuntime(
	runtime: ProjectionServerRuntime,
	runDirectory: string,
	scriptPath: string,
	options: ProjectionContainerOptions & { readonly deadline: ReturnType<typeof startProjectionDeadline> },
): Promise<{ stdout: string; stdoutBytes?: Uint8Array; stderr: string }> {
	const enginePath = options.containedWorker ? options.enginePath : undefined;
	const { containedWorker: _containedWorker, includeImageEvidence: _includeImageEvidence, ...containerOptions } = options;
	return await runProjectionContainer({
		runtime,
		repositoryPath: ROOT,
		workerPath: WORKER,
		...(enginePath ? { enginePath } : {}),
		engineBundle: options.engineBundle,
		runDirectory,
		scriptPath,
	}, containerOptions);
}

function nodeScript(): string {
	const callback = projectionCallbackContract('server-js')!;
	const argumentParameters = callback.argumentNames.map((name) => JSON.stringify(name)).join(', ');
	const argumentValues = callback.argumentNames.join(', ');
	return `const fs = require('node:fs');
const request = JSON.parse(fs.readFileSync(${JSON.stringify(CONTAINER_PROJECTION_INPUT)}, 'utf8'));
const project = new Function(${argumentParameters}, request.code);
const asset = (reference) => request.assets?.[reference] ?? reference;
const freezeDeep = (value) => {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const nested of Array.isArray(value) ? value : Object.values(value)) freezeDeep(nested);
  return Object.freeze(value);
};
const documents = request.data.map((item, index) => {
  const base = freezeDeep(structuredClone(request.baseDocument));
  const generated = project(${argumentValues});
  if (!generated || typeof generated !== 'object' || Array.isArray(generated)) throw new Error('Projection ' + index + ' did not return a document object');
  return { ...request.baseDocument, ...generated, size: request.itemSizes[index] };
});
const repeatOrder = request.repeatOrder === 'interleaved' ? 'interleaved' : 'sequential';
const job = { contractVersion: 0, operation: 'renderBatch', repeatOrder, documents: documents.map((document) => ({ ...document, contractVersion: 0, operation: 'render' })) };
process.stdout.write(JSON.stringify({ job }));
`;
}

function pythonScript(): string {
	const callback = projectionCallbackContract('server-python')!;
	const argumentsList = callback.argumentNames.join(', ');
	return `import json
with open(${JSON.stringify(CONTAINER_PROJECTION_INPUT)}, 'r', encoding='utf-8') as handle:
    request = json.load(handle)
namespace = {}
body = request['code'].splitlines() or ['return None']
source = 'def project(${argumentsList}):\\n' + '\\n'.join('    ' + line for line in body)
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
    generated = project(${argumentsList})
    if not isinstance(generated, dict):
        raise TypeError(f'Projection {index} did not return a document object')
    documents.append({**request['baseDocument'], **generated, 'size': request['itemSizes'][index]})
repeat_order = 'interleaved' if request.get('repeatOrder') == 'interleaved' else 'sequential'
job = {'contractVersion': 0, 'operation': 'renderBatch', 'repeatOrder': repeat_order, 'documents': [{**document, 'contractVersion': 0, 'operation': 'render'} for document in documents]}
print(json.dumps({'job': job}))
`;
}

function phpScript(): string {
	const callback = projectionCallbackContract('server-php')!;
	const argumentLabels = callback.displayLabels.join(', ');
	return `<?php
declare(strict_types=1);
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
$request = json_decode(file_get_contents(${JSON.stringify(CONTAINER_PROJECTION_INPUT)}), true, 512, JSON_THROW_ON_ERROR);
$assets = is_array($request['assets'] ?? null) ? $request['assets'] : [];
$asset = static fn (string $reference): string => $assets[$reference] ?? $reference;
$project = eval('return static function (${argumentLabels}) {' . $request['code'] . '};');
if (!is_callable($project)) throw new RuntimeException('Projection did not compile');
$documents = [];
foreach ($request['data'] as $index => $item) {
    $base = YamPdfFrozenProjectionArray::from($request['baseDocument']);
    $generated = $project(${argumentLabels});
    if (!is_array($generated)) throw new TypeError("Projection {$index} did not return an array");
    $document = array_merge($request['baseDocument'], $generated);
    $document['size'] = $request['itemSizes'][$index];
    $documents[] = $document;
}
$jobDocuments = array_map(static fn (array $document): array => array_merge($document, ['contractVersion' => 0, 'operation' => 'render']), $documents);
$repeatOrder = ($request['repeatOrder'] ?? 'sequential') === 'interleaved' ? 'interleaved' : 'sequential';
$job = ['contractVersion' => 0, 'operation' => 'renderBatch', 'repeatOrder' => $repeatOrder, 'documents' => $jobDocuments];
echo json_encode(['job' => $job], JSON_THROW_ON_ERROR);
`;
}

function scriptForRuntime(runtime: ServerProjectionRequest['runtime']): string {
	if (runtime === 'server-python') return pythonScript();
	if (runtime === 'server-php') return phpScript();
	return nodeScript();
}

export async function executeServerProjection(
	request: ServerProjectionRequest,
	options: ServerProjectionOptions = {},
): Promise<ServerProjectionResult> {
	try {
		const deadline = options.deadline ?? startProjectionDeadline(options.timeoutMs);
		assertRequest(request);
		const selectedPolicy = request.baseDocument.imageOptimization === undefined
			? undefined
			: parseImageOptimization(request.baseDocument.imageOptimization);
		if (selectedPolicy === null) throw projectionError('INVALID_INPUT', 'Invalid projection image optimization');
		const baseSize = pageSizeForItem('A4', { size: request.baseDocument.size });
		const runtimeRequest = {
			...request,
			code: request.runtime === 'server-ts' ? await compileTypeScriptProjectionSource(request.code) : request.code,
			itemSizes: request.data.map((item, index) => pageSizeForItem(baseSize, item, index)),
		};
		const serializedInput = JSON.stringify(runtimeRequest);
		assertInputBytes(serializedInput);
		remainingProjectionTime(deadline, 'source and data preparation');
		return await withProjectionRunDirectory(ROOT, async (runDirectory) => {
			const inputPath = join(runDirectory, 'input.json');
			const scriptPath = projectionScriptPath(request.runtime, runDirectory);
			writeRunFile(inputPath, serializedInput);
			writeRunFile(scriptPath, scriptForRuntime(request.runtime));
			const { stdout } = await runProjectionRuntime(request.runtime, runDirectory, scriptPath, {
				...options, deadline, phase: 'projection callback',
			});
			const encoded = Buffer.from(stdout, 'utf8');
			assertDecodedOutputBytes(encoded);
			const parsed = JSON.parse(stdout) as { job?: unknown };
			let authorizedJob: RenderBatchJob;
			try {
				authorizedJob = authorizeProjectionRenderBatch(parsed.job, request.data.length);
			} catch (error) {
				if (error instanceof ProjectionRenderProfileError) throw projectionError('IO_ERROR', error.message);
				throw error;
			}
			const job = applyProjectionImageOptimization(authorizedJob, selectedPolicy);
			remainingProjectionTime(deadline, 'projection normalization');
			let pdf: Buffer;
			let imageEvidence: NativeProjectionEvidence | null = null;
			let execution: SdkExecutionObservation | undefined;
			if (options.renderWithSdk) {
				const sdkResult = await options.renderWithSdk(job, deadline);
				pdf = sdkResult.pdf;
				execution = sdkResult.execution;
			} else {
				const evidenceJob = options.includeImageEvidence ? { ...job, includeImageEvidence: true } : job;
				const rendered = await runProjectionWorker(
					evidenceJob,
					'render',
					runDirectory,
					{ ...options, deadline },
					PROJECTION_BOUNDARY_POLICY.limits.decodedOutputBytes,
					options.includeImageEvidence === true,
				);
				if (options.includeImageEvidence) {
					if (!rendered || typeof rendered !== 'object' || !('pdf' in rendered) || !('imageEvidence' in rendered)
						|| !Buffer.isBuffer(rendered.pdf)) {
						throw projectionError('IO_ERROR', 'Projection render worker returned invalid evidence metadata');
					}
					pdf = rendered.pdf;
					imageEvidence = rendered.imageEvidence as NativeProjectionEvidence;
				} else {
					if (!Buffer.isBuffer(rendered)) throw projectionError('IO_ERROR', 'Projection render worker returned no PDF bytes');
					pdf = rendered;
				}
			}
			assertDecodedOutputBytes(pdf);
			remainingProjectionTime(deadline, 'projection inspection');
			const inspected = await runProjectionWorker({
				contractVersion: 0,
				operation: 'inspect',
				bytesBase64: pdf.toString('base64'),
			}, 'inspect', runDirectory, { ...options, deadline }, 20 * 1024 * 1024);
			const info = assertProjectionInspection(inspected);
			remainingProjectionTime(deadline, 'projection completion');
			return {
				runtime: request.runtime, job, info, pdfBase64: pdf.toString('base64'), imageEvidence,
				...(execution ? { execution } : {}),
			};
		}, deadline);
	} catch (error) {
		if (error instanceof ProjectionRuntimeError) throw error;
		throw projectionError('PROJECTION_FAILED', String((error as Error).message ?? error));
	}
}

function validationScript(runtime: ServerProjectionRequest['runtime']): string {
	if (runtime === 'server-ts' || runtime === 'server-js') {
		const argumentParameters = projectionCallbackContract(runtime)!.argumentNames.map((name) => JSON.stringify(name)).join(', ');
		return `const fs = require('node:fs');\nconst request = JSON.parse(fs.readFileSync(${JSON.stringify(CONTAINER_PROJECTION_INPUT)}, 'utf8'));\nnew Function(${argumentParameters}, request.code);\nprocess.stdout.write('ok');\n`;
	}
	if (runtime === 'server-python') {
		const argumentsList = projectionCallbackContract(runtime)!.argumentNames.join(', ');
		return `import json
with open(${JSON.stringify(CONTAINER_PROJECTION_INPUT)}, 'r', encoding='utf-8') as handle:
    request = json.load(handle)
body = request['code'].splitlines() or ['return None']
source = 'def project(${argumentsList}):\\n' + '\\n'.join('    ' + line for line in body)
compile(source, '<projection>', 'exec')
print('ok')
`;
	}
	const argumentLabels = projectionCallbackContract(runtime)!.displayLabels.join(', ');
	return `<?php
declare(strict_types=1);
$request = json_decode(file_get_contents(${JSON.stringify(CONTAINER_PROJECTION_INPUT)}), true, 512, JSON_THROW_ON_ERROR);
eval('return static function (${argumentLabels}) {' . $request['code'] . '};');
echo 'ok';
`;
}

export async function validateServerProjectionSource(
	runtime: ServerProjectionRequest['runtime'],
	source: string,
	options: ServerProjectionOptions = {},
): Promise<void> {
	const deadline = options.deadline ?? startProjectionDeadline(options.timeoutMs);
	const codeValidation = validateProjectionCode(source);
	if (!codeValidation.ok) throw projectionError(codeValidation.code, codeValidation.message);
	try {
		const code = runtime === 'server-ts' ? await compileTypeScriptProjectionSource(source) : source;
		const serializedInput = JSON.stringify({ code });
		assertInputBytes(serializedInput);
		remainingProjectionTime(deadline, 'source preparation');
		await withProjectionRunDirectory(ROOT, async (runDirectory) => {
			const inputPath = join(runDirectory, 'input.json');
			const scriptPath = projectionScriptPath(runtime, runDirectory);
			writeRunFile(inputPath, serializedInput);
			writeRunFile(scriptPath, validationScript(runtime));
			await runProjectionRuntime(runtime, runDirectory, scriptPath, {
				...options, deadline, phase: 'contained validation',
			});
		}, deadline);
	} catch (error) {
		if (error instanceof ProjectionRuntimeError) {
			if (error.diagnostic.code === 'PROJECTION_FAILED') {
				throw projectionError('INVALID_INPUT', error.diagnostic.message);
			}
			throw error;
		}
		throw projectionError('INVALID_INPUT', String((error as Error).message ?? error));
	}
}
