import { createHash } from 'node:crypto';
import { lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { CompiledCapabilityCatalog, SdkExecutionRuntime } from '../../../../libs/capabilities/capability.model.ts';
import { nativePlatformTargets, nativeTargetForCurrentRuntime } from '../../../../libs/native/platform-package.service.ts';
import jobSchema from '../../../../product/yampdf/core/contract/job.schema.json';
import { selectSdkExecution } from '../../../../libs/capabilities/sdk-execution.model.ts';
import type { SdkExecutionObservation } from '../domain/document-publication.model.ts';
import { PROJECTION_BOUNDARY_POLICY, type ProjectionServerRuntime } from './projection-boundary.model.ts';
import type { ProjectionDeadline } from './projection-boundary.model.ts';
import type { ProjectionContainerRunInput } from './projection-resource.service.ts';
import { prepareProjectionEngine } from './projection-engine.service.ts';
import { authorizeProjectionRenderBatch } from './projection-render-policy.model.ts';
import {
	CONTAINER_PROJECTION_INPUT, CONTAINER_SDK_PACKAGE, DOTNET_SDK_LAUNCHER, projectionError, remainingProjectionTime, runProjectionContainer,
	runProjectionProcess, startProjectionDeadline, withProjectionRunDirectory,
} from './projection-resource.service.ts';

const packageLimit = 1024 * 1024;
const pythonSitePackages = 'consumer/site-packages';
export const DOTNET_SDK_FILES = [DOTNET_SDK_LAUNCHER, 'PreviewDotnetRender.deps.json', 'PreviewDotnetRender.runtimeconfig.json', 'YamPdf.dll'] as const;
const readableName = /^[A-Za-z0-9._-]+$/u;
const sha256Pattern = /^[a-f0-9]{64}$/u;
const revisionPattern = /^[a-f0-9]{40}$/u;
const versionPattern = /^v?\d+\.\d+\.\d+(?:\.\d+)?(?:[-+][\da-z.-]+)?$/iu;

interface DotnetSdkProvenance {
	readonly archivePath: string;
	readonly archiveSha256: string;
	readonly launcherSha256: string;
	readonly toolboxImageId: string;
}

interface BoundSdkInstallation {
	/** Trusted local install root, supplied by the caller that verifies or builds the SDK artifact. */
	directory: string;
	version: string;
	revision: string;
	origin: 'package' | 'workspace';
	sha256?: string;
	dotnet?: DotnetSdkProvenance;
}

export interface SdkRenderEnvironment {
	repositoryPath: string;
	installation: BoundSdkInstallation;
	worker: { path: string; sha256: string; version: string; origin: 'package' | 'workspace' };
	engine: { path: string; sha256: string; version: string };
	signal?: AbortSignal;
	deadline?: ProjectionDeadline;
}

function object(input: unknown, label: string): Record<string, unknown> {
	if (!input || typeof input !== 'object' || Array.isArray(input)) throw projectionError('INVALID_INPUT', `Invalid ${label}`);
	return input as Record<string, unknown>;
}

/** Validate the same inline-only profile used for server projection output. */
export function authorizeSdkRenderJob(value: unknown): Record<string, unknown> {
	const job = object(value, 'neutral SDK job');
	if (job.contractVersion !== 0) throw projectionError('INVALID_INPUT', 'SDK job requires contract version 0');
	if (job.operation === 'renderBatch') {
		authorizeProjectionRenderBatch(job, Array.isArray(job.documents) ? job.documents.length : 0);
		return job;
	}
	if (job.operation === 'render') {
		authorizeProjectionRenderBatch({ contractVersion: 0, operation: 'renderBatch', documents: [job] }, 1);
		return job;
	}
	if (job.operation === 'repeat') {
		const { repeat, repeatOrder, ...document } = job;
		const options = object(repeat, 'SDK repeat options');
		if (Object.keys(options).some((key) => key !== 'count' && key !== 'allowLargeOutput')
			|| (options.allowLargeOutput !== undefined && options.allowLargeOutput !== false)
			|| typeof options.count !== 'number' || !Number.isSafeInteger(options.count) || options.count < 1
			|| options.count > jobSchema.definitions.defaultRepeatCount.maximum) {
			throw projectionError('UNSUPPORTED_SDK_OPERATION', 'Selected SDK repeat requires bounded buffered output');
		}
		authorizeProjectionRenderBatch({ contractVersion: 0, operation: 'renderBatch', repeatOrder,
			documents: [{ ...document, operation: 'render' }] }, 1);
		return job;
	}
	throw projectionError('UNSUPPORTED_SDK_OPERATION', 'Selected SDK does not execute this operation');
}

async function hashPath(path: string): Promise<string> {
	const hash = createHash('sha256');
	const source = Bun.file(path).stream().getReader();
	try {
		for (let chunk = await source.read(); !chunk.done; chunk = await source.read()) hash.update(chunk.value);
	} finally {
		source.releaseLock();
	}
	return hash.digest('hex');
}

async function measureWorkerVersion(environment: SdkRenderEnvironment): Promise<string> {
	const { worker, repositoryPath } = environment;
	if (worker.origin === 'package') {
		const manifest = object(await Bun.file(join(dirname(worker.path), 'package.json')).json(), 'native worker package');
		if (!nativePlatformTargets().some((target) => target.packageName === manifest.name && target.binaryFilename === basename(worker.path))) {
			throw projectionError('RUNTIME_UNAVAILABLE', 'The SDK worker has no matching native package identity');
		}
		return String(manifest.version);
	}
	const ledger = await Bun.file(join(repositoryPath, 'releases/compatibility.json')).json() as { components: { core: { version: string } } };
	return ledger.components.core.version;
}

async function stagePackage(installation: BoundSdkInstallation, runtime: SdkExecutionRuntime, staged: string): Promise<string> {
	const root = resolve(installation.directory);
	const directory = runtime === 'node' ? 'dist' : runtime === 'python' ? 'yampdf' : runtime === 'dotnet' ? '.' : 'src';
	const source = join(root, directory);
	const destination = runtime === 'python' ? join(staged, pythonSitePackages) : staged;
	await mkdir(join(destination, directory), { recursive: true, mode: 0o700 });
	const hash = createHash('sha256');
	let remaining = packageLimit;
	const files = runtime === 'node' ? ['dist/index.cjs', 'package.json']
		: runtime === 'dotnet' ? [...DOTNET_SDK_FILES] : (await readdir(source, { withFileTypes: true }))
		.filter((file) => file.name.endsWith(runtime === 'python' ? '.py' : '.php'))
		.map((file) => join(directory, file.name));
	if (!files.length || files.length > 32 || !(await lstat(source)).isDirectory()) throw projectionError('RUNTIME_UNAVAILABLE', 'Invalid installed SDK layout');
	for (const file of files.sort()) {
		const target = join(root, file);
		const info = await lstat(target);
		if (!readableName.test(basename(file)) || !info.isFile() || info.size < 1 || info.size > remaining) {
			throw projectionError('RUNTIME_UNAVAILABLE', 'Invalid installed SDK file');
		}
		const content = await readFile(target);
		if (content.byteLength !== info.size) throw projectionError('RUNTIME_UNAVAILABLE', 'Installed SDK file changed');
		remaining -= content.byteLength;
		const fileSha256 = createHash('sha256').update(content).digest('hex');
		if (runtime === 'dotnet' && file === DOTNET_SDK_LAUNCHER && fileSha256 !== installation.dotnet?.launcherSha256) {
			throw projectionError('RUNTIME_UNAVAILABLE', 'The installed .NET launcher did not match its provenance');
		}
		hash.update(JSON.stringify([relative(root, target), fileSha256]));
		await writeFile(join(destination, file), content, { mode: 0o600 });
	}
	return hash.digest('hex');
}

const nodeScript = String.raw`
const fs = require('node:fs');
const sdk = require('${CONTAINER_SDK_PACKAGE}');
const { job, entrypoint } = JSON.parse(fs.readFileSync('${CONTAINER_PROJECTION_INPUT}', 'utf8'));
const pdf = sdk[entrypoint](job);
if (!Buffer.isBuffer(pdf)) throw Error('SDK did not return PDF bytes');
process.stdout.write(JSON.stringify({ version: sdk.version(), system: process.platform, architecture: process.arch,
  runtimeVersion: process.versions.node, pdfBase64: pdf.toString('base64') }));
`;
const pythonScript = String.raw`
import base64, json, platform, sys
sys.path.insert(0, '${CONTAINER_SDK_PACKAGE}/${pythonSitePackages}')
import yampdf
with open('${CONTAINER_PROJECTION_INPUT}', 'r') as input:
    request = json.load(input)
pdf = getattr(yampdf, request['entrypoint'])(request['job'])
print(json.dumps(dict(version=yampdf.version(), system=platform.system().lower(), architecture=platform.machine(),
                      runtimeVersion=platform.python_version(), pdfBase64=base64.b64encode(pdf).decode('ascii'))))
`;
const phpScript = String.raw`<?php
require '${CONTAINER_SDK_PACKAGE}/src/functions.php';
$request = json_decode(file_get_contents('${CONTAINER_PROJECTION_INPUT}'), true, 512, JSON_THROW_ON_ERROR);
$render = 'YamPdf\\' . $request['entrypoint'];
$pdf = $render($request['job']);
echo json_encode(['version' => YamPdf\version(), 'system' => strtolower(PHP_OS_FAMILY), 'architecture' => php_uname('m'),
                  'runtimeVersion' => PHP_VERSION, 'pdfBase64' => base64_encode($pdf)], JSON_THROW_ON_ERROR);
`;
const drivers: Record<Exclude<SdkExecutionRuntime, 'dotnet'>, { runtime: ProjectionServerRuntime; script: string }> = {
	node: { runtime: 'server-js', script: nodeScript },
	python: { runtime: 'server-python', script: pythonScript },
	php: { runtime: 'server-php', script: phpScript },
};

async function verifyDotnetArchive(installation: BoundSdkInstallation): Promise<DotnetSdkProvenance> {
	const proof = installation.dotnet;
	if (!proof || installation.origin !== 'package' || !installation.sha256
		|| nativeTargetForCurrentRuntime()?.id !== 'linux-x64-glibc') {
		throw projectionError('RUNTIME_UNAVAILABLE', 'The installed .NET SDK requires a verified Linux x64 package');
	}
	const archive = await lstat(proof.archivePath);
	if (!archive.isFile() || archive.size < 1 || archive.size > packageLimit
		|| await hashPath(proof.archivePath) !== proof.archiveSha256) {
		throw projectionError('RUNTIME_UNAVAILABLE', 'The installed .NET package did not match its provenance');
	}
	return proof;
}

export async function executeSdkRender(
	catalog: CompiledCapabilityCatalog,
	language: string,
	value: unknown,
	environment: SdkRenderEnvironment,
): Promise<{ pdf: Buffer; execution: SdkExecutionObservation }> {
	const job = authorizeSdkRenderJob(value);
	const selection = selectSdkExecution(catalog, language, String(job.operation));
	if (!selection.ok) throw projectionError(selection.code, 'The selected SDK cannot execute this job');
	const { target } = selection;
	const deadline = environment.deadline ?? startProjectionDeadline();
	if (environment.signal?.aborted) throw projectionError('RUNTIME_CANCELLED', 'SDK execution cancelled');
	const { worker, engine, installation } = environment;
	const dotnet = target.runtime === 'dotnet' ? await verifyDotnetArchive(installation) : undefined;
	if (!revisionPattern.test(installation.revision) || !versionPattern.test(installation.version)) {
		throw projectionError('RUNTIME_UNAVAILABLE', 'The selected SDK install lacks exact version provenance');
	}
	for (const [label, binary] of [['worker', worker], ['engine', engine]] as const) {
		if (!sha256Pattern.test(binary.sha256) || !versionPattern.test(binary.version) || await hashPath(binary.path) !== binary.sha256) {
			throw projectionError('RUNTIME_UNAVAILABLE', `The selected SDK ${label} did not match its provenance`);
		}
	}
	const workerVersion = await measureWorkerVersion(environment);
	if (workerVersion !== worker.version) throw projectionError('RUNTIME_UNAVAILABLE', 'The SDK worker did not match its independently recorded version');
	const engineProbe = await runProjectionProcess(engine.path, ['--version', '--password-store=basic', '--use-mock-keychain'], {
		environment: {}, timeoutMs: Math.min(2_000, remainingProjectionTime(deadline, 'SDK engine version')),
		signal: environment.signal, deadline,
	});
	const engineVersion = /\b(\d+\.\d+\.\d+\.\d+)\s*$/u.exec(engineProbe.stdout)?.[1];
	if (engineProbe.exitCode !== 0 || !engineVersion || engineVersion !== engine.version) {
		throw projectionError('RUNTIME_UNAVAILABLE', 'The SDK engine did not match its measured version');
	}
	const request = JSON.stringify({ job, entrypoint: target.neutralEntrypoint });
	if (Buffer.byteLength(request) > PROJECTION_BOUNDARY_POLICY.limits.inputBytes) throw projectionError('INVALID_INPUT', 'SDK job exceeds its byte limit');
	return await withProjectionRunDirectory(environment.repositoryPath, async (runDirectory) => {
		const packageSha256 = await stagePackage(installation, target.runtime, join(runDirectory, 'sdk'));
		if (installation.sha256 !== undefined && installation.sha256 !== packageSha256) {
			throw projectionError('RUNTIME_UNAVAILABLE', 'The selected SDK install did not match its provenance');
		}
		const selectedEngine = prepareProjectionEngine(undefined, engine.path, runDirectory);
		await writeFile(join(runDirectory, 'input.json'), request, { mode: 0o600 });
		const paths = {
			repositoryPath: environment.repositoryPath, workerPath: worker.path,
			enginePath: selectedEngine.hostPath, engineBundle: selectedEngine.bundle, runDirectory, stagedSdk: true as const,
		};
		let plan: ProjectionContainerRunInput;
		if (target.runtime === 'dotnet') {
			if (!dotnet) throw projectionError('RUNTIME_UNAVAILABLE', 'The installed .NET SDK must be verified');
			plan = { ...paths, runtime: 'installed-dotnet', imageId: dotnet.toolboxImageId };
		} else {
			const driver = drivers[target.runtime];
			const scriptPath = join(runDirectory, 'sdk-execution');
			await writeFile(scriptPath, driver.script, { mode: 0o600 });
			plan = { ...paths, runtime: driver.runtime, scriptPath };
		}
		remainingProjectionTime(deadline, 'SDK preparation');
		const result = await runProjectionContainer(plan, { deadline, signal: environment.signal });
		const response = object(JSON.parse(result.stdout), 'SDK response');
		const reportedVersion = object(response.version, 'SDK version');
		const { system, architecture, runtimeVersion, pdfBase64 } = response;
		if (reportedVersion.binding !== target.binding || reportedVersion.bindingVersion !== installation.version
			|| (!dotnet && reportedVersion.workerProtocolVersion !== 0) || typeof system !== 'string' || typeof architecture !== 'string'
			|| typeof runtimeVersion !== 'string' || !versionPattern.test(runtimeVersion) || typeof pdfBase64 !== 'string'
			|| (dotnet && (system !== 'linux' || architecture !== 'x64' || !runtimeVersion.startsWith('10.')))) {
			throw projectionError('RUNTIME_UNAVAILABLE', 'SDK response did not match installed runtime provenance');
		}
		const pdf = Buffer.from(pdfBase64, 'base64');
		if (pdf.byteLength > PROJECTION_BOUNDARY_POLICY.limits.decodedOutputBytes || pdf.toString('ascii', 0, 5) !== '%PDF-') {
			throw projectionError('RUNTIME_OUTPUT_LIMIT', 'SDK did not return a bounded PDF');
		}
		return { pdf, execution: {
			language, binding: target.binding, sdkVersion: installation.version, source: installation.origin, sdkRevision: installation.revision, packageSha256,
			runtime: target.runtime, runtimeVersion, system, architecture,
			...(dotnet ? { archiveSha256: dotnet.archiveSha256, launcherSha256: dotnet.launcherSha256, toolboxImageId: dotnet.toolboxImageId } : {}),
			worker: { version: workerVersion, sha256: worker.sha256, protocol: 0, versionSource: worker.origin === 'package' ? 'native-package-manifest' : 'workspace-core-manifest' },
			engine: { version: engineVersion, sha256: engine.sha256 },
			jobSha256: createHash('sha256').update(JSON.stringify(job)).digest('hex'),
			pdfSha256: createHash('sha256').update(pdf).digest('hex'),
		} };
	}, deadline);
}
