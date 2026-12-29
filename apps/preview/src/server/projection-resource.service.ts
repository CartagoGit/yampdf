import { randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, realpathSync, rmSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import {
	PROJECTION_BOUNDARY_POLICY,
	PROJECTION_ENVIRONMENT_ALLOWLIST,
	PROJECTION_MOUNT_POLICY,
	buildProjectionMountPlan,
	createProjectionDeadline,
	createProjectionEnvironment,
	readProjectionDeadline,
	resolveProjectionRuntimeLocation,
	validateProjectionInputBytes,
	validateProjectionResources,
	validateProjectionWallTimeMs,
} from './projection-boundary.model.ts';
import type { ProjectionContainerRuntime, ProjectionDeadline, ProjectionEnvironmentKey, ProjectionMountRole, ProjectionResolvedPath, ProjectionServerRuntime } from './projection-boundary.model.ts';

const DOCKER = '/usr/bin/docker';
const SETSID = '/usr/bin/setsid';
const STDIN_CHUNK_BYTES = 64 * 1024;
const HOST_INPUT_FILE = 'input.json';
const PROJECTION_MIN_CLEANUP_MS = 750;
const PROJECTION_MAX_CLEANUP_MS = 1_000;
const PROJECTION_RUN_DIRECTORY_CLEANUP_RESERVE_MS = 100;
export const CONTAINER_PROJECTION_INPUT = PROJECTION_MOUNT_POLICY.data.containerPath;
export const CONTAINER_SDK_PACKAGE = '/runtime/yampdf-sdk';
export const DOTNET_SDK_LAUNCHER = 'PreviewDotnetRender.dll';

export interface ProjectionRuntimeDiagnostic {
	code: string;
	operation: 'projection';
	message: string;
}

export class ProjectionRuntimeError extends Error {
	constructor(readonly diagnostic: ProjectionRuntimeDiagnostic) {
		super(`[${diagnostic.code}] ${diagnostic.operation}: ${diagnostic.message}`);
	}
}

export function projectionError(code: string, message: string): ProjectionRuntimeError {
	return new ProjectionRuntimeError({ code, operation: 'projection', message: boundedDiagnostic(message) });
}

interface ProjectionContainerPaths {
	readonly repositoryPath: string;
	readonly workerPath: string;
	readonly enginePath?: string;
	readonly engineBundle?: boolean;
	readonly runDirectory: string;
}

type ProjectionContainerExecution =
	| { readonly runtime: ProjectionServerRuntime; readonly scriptPath: string; readonly stagedSdk?: true }
	| { readonly runtime: 'installed-dotnet'; readonly scriptPath?: never; readonly stagedSdk: true; readonly imageId: string };

export type ProjectionContainerPlanInput = ProjectionContainerPaths & ProjectionContainerExecution & {
	readonly containerName: string;
	readonly environment: Readonly<Record<string, string | undefined>>;
	readonly uid: number;
	readonly gid: number;
};

export interface ProjectionContainerPlan {
	readonly command: string;
	readonly args: readonly string[];
	readonly environment: Readonly<Partial<Record<ProjectionEnvironmentKey, string>>>;
	readonly containerName: string;
	readonly image: string;
}

export type ProjectionContainerRunInput = ProjectionContainerPaths & ProjectionContainerExecution & {
	readonly environment?: Readonly<Record<string, string | undefined>>;
};

export interface ProjectionContainerRunOptions {
	readonly deadline?: ProjectionDeadline;
	readonly phase?: string;
	readonly timeoutMs?: number;
	readonly signal?: AbortSignal;
	readonly preserveStdoutBytes?: boolean;
}

export interface ProjectionContainerOutput {
	readonly stdout: string;
	readonly stdoutBytes?: Uint8Array;
	readonly stderr: string;
}

interface CapturedPipe {
	readonly byteLength: number;
	readonly bytes: Uint8Array;
	readonly overflow: boolean;
}

interface PipeCollector {
	readonly captured: Promise<CapturedPipe>;
	cancel(): void;
}

export interface ProjectionProcessOptions {
	readonly environment: ProjectionContainerPlan['environment'];
	readonly timeoutMs: number;
	readonly phase?: string;
	readonly signal?: AbortSignal;
	readonly containerName?: string;
	readonly deadline?: ProjectionDeadline;
	readonly afterCleanupReserveMs?: number;
	readonly stdin?: Uint8Array;
	readonly preserveStdoutBytes?: boolean;
}

export interface ProjectionProcessOutput {
	readonly exitCode: number;
	readonly stdout: string;
	readonly stdoutBytes?: Uint8Array;
	readonly stderr: string;
}

interface ProcessStdinWriter {
	readonly written: Promise<void>;
	cancel(): void;
}

type TerminationReason =
	| { readonly code: 'RUNTIME_TIMEOUT'; readonly message: string }
	| { readonly code: 'RUNTIME_CANCELLED'; readonly message: string }
	| { readonly code: 'RUNTIME_OUTPUT_LIMIT'; readonly message: string }
	| { readonly code: 'IO_ERROR'; readonly message: string };

function boundedDiagnostic(value: unknown): string {
	const bytes = Buffer.from(String(value ?? ''), 'utf8').subarray(0, PROJECTION_BOUNDARY_POLICY.limits.stderrBytes);
	return bytes.toString('utf8').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, '').trim();
}

const runtimeCommands: Readonly<Record<ProjectionContainerRuntime, readonly string[]>> = {
	'server-ts': ['/usr/local/bin/node'],
	'server-js': ['/usr/local/bin/node'],
	'server-python': ['/usr/bin/python3'],
	'server-php': ['/usr/bin/php'],
	'installed-dotnet': ['/usr/local/bin/dotnet', 'exec', `${CONTAINER_SDK_PACKAGE}/${DOTNET_SDK_LAUNCHER}`, CONTAINER_PROJECTION_INPUT],
};

function pathContains(root: string, candidate: string): boolean {
	const offset = relative(root, candidate);
	return offset === '' || (!offset.startsWith('..') && !isAbsolute(offset));
}

function canonicalDirectory(path: string, message: string): string {
	try {
		const canonicalPath = realpathSync(path);
		if (!statSync(canonicalPath).isDirectory()) throw new Error('not a directory');
		return canonicalPath;
	} catch (error) {
		if (error instanceof ProjectionRuntimeError) throw error;
		throw projectionError('IO_ERROR', message);
	}
}

function canonicalTemporaryRoot(path: string): string {
	let candidate = resolve(path);
	while (true) {
		try {
			const canonicalPath = realpathSync(candidate);
			if (!statSync(canonicalPath).isDirectory()) {
				throw projectionError('IO_ERROR', 'Projection temporary root must be a directory');
			}
			return canonicalPath;
		} catch (error) {
			if (error instanceof ProjectionRuntimeError) throw error;
			const code = (error as NodeJS.ErrnoException).code;
			if (code !== 'ENOENT' && code !== 'ENOTDIR') {
				throw projectionError('IO_ERROR', 'Projection temporary root is unavailable');
			}
			const parent = dirname(candidate);
			if (parent === candidate) throw projectionError('IO_ERROR', 'Projection temporary root has no existing ancestor');
			candidate = parent;
		}
	}
}

function assertOutsideRepository(repositoryPath: string, candidatePath: string): void {
	if (pathContains(repositoryPath, candidatePath)) {
		throw projectionError('IO_ERROR', 'Projection run directory must be outside the repository');
	}
}

function spawnEnvironment(environment: ProjectionContainerPlan['environment']): Record<string, string> {
	const result: Record<string, string> = {};
	for (const key of PROJECTION_ENVIRONMENT_ALLOWLIST) {
		const value = environment[key];
		if (value !== undefined) result[key] = value;
	}
	return result;
}

function timeoutForRun(timeoutMs: number | undefined): number {
	if (timeoutMs === undefined) return PROJECTION_BOUNDARY_POLICY.limits.wallTimeMs;
	if (timeoutMs > PROJECTION_BOUNDARY_POLICY.limits.wallTimeMs) return PROJECTION_BOUNDARY_POLICY.limits.wallTimeMs;
	const validation = validateProjectionWallTimeMs(timeoutMs);
	if (!validation.ok) throw projectionError(validation.code, validation.message);
	return timeoutMs;
}

export function startProjectionDeadline(timeoutMs?: number): ProjectionDeadline {
	const allowed = timeoutForRun(timeoutMs);
	assertResourcePolicy(allowed);
	const started = createProjectionDeadline(allowed);
	if (!started.ok) throw projectionError(started.code, started.message);
	return started.deadline;
}

function elapsedProjectionMilliseconds(startedAtMs: number): number {
	const elapsed = performance.now() - startedAtMs;
	return Number.isFinite(elapsed) ? Math.max(0, Math.round(elapsed)) : 0;
}

export function remainingProjectionTime(deadline: ProjectionDeadline, phase: string, reserveMs = 0): number {
	const reading = readProjectionDeadline(deadline);
	if (!reading.ok) throw projectionError(reading.code, reading.message);
	const available = Math.floor(reading.remainingMs - reserveMs);
	if (available < 1) {
		const elapsedMs = Math.max(0, Math.round(reading.nowMs - deadline.startedAtMs));
		throw projectionError('RUNTIME_TIMEOUT', `Projection deadline expired during ${phase} after ${elapsedMs} ms`);
	}
	return available;
}

function assertResourcePolicy(timeoutMs: number): void {
	const validation = validateProjectionResources({
		wallTimeMs: timeoutMs,
		memoryBytes: PROJECTION_BOUNDARY_POLICY.limits.memoryBytes,
		processCount: PROJECTION_BOUNDARY_POLICY.limits.processCount,
		cpuCount: PROJECTION_BOUNDARY_POLICY.limits.cpuCount,
		network: PROJECTION_BOUNDARY_POLICY.limits.network,
	});
	if (!validation.ok) throw projectionError(validation.code, validation.message);
}

export async function withProjectionRunDirectory<T>(
	repositoryPath: string,
	callback: (runDirectory: string) => Promise<T>,
	deadline?: ProjectionDeadline,
): Promise<T> {
	const canonicalRepository = canonicalDirectory(repositoryPath, 'Projection repository path is unavailable');
	const temporaryRoot = canonicalTemporaryRoot(tmpdir());
	assertOutsideRepository(canonicalRepository, temporaryRoot);
	let runDirectory: string;
	try {
		runDirectory = mkdtempSync(join(temporaryRoot, 'yampdf-projection-'));
	} catch {
		throw projectionError('IO_ERROR', 'Projection run directory could not be created');
	}
	try {
		try {
			chmodSync(runDirectory, PROJECTION_BOUNDARY_POLICY.filesystem.runDirectoryMode);
		} catch {
			throw projectionError('IO_ERROR', 'Projection run directory could not be secured');
		}
		const canonicalRunDirectory = canonicalDirectory(runDirectory, 'Projection run directory is unavailable');
		assertOutsideRepository(canonicalRepository, canonicalRunDirectory);
		return await callback(canonicalRunDirectory);
	} finally {
		try {
			rmSync(runDirectory, { recursive: true, force: true });
		} catch {
			throw projectionError('IO_ERROR', 'Projection run directory cleanup failed');
		}
		if (existsSync(runDirectory)) throw projectionError('IO_ERROR', 'Projection run directory cleanup failed');
		if (deadline) remainingProjectionTime(deadline, 'run directory cleanup');
	}
}

function resolveMount(role: ProjectionMountRole, candidate: string): ProjectionResolvedPath {
	try {
		const canonicalHostPath = realpathSync(candidate);
		if (canonicalHostPath !== resolve(candidate) && (role === 'engine' || role === 'source' || role === 'data')) {
			throw projectionError('IO_ERROR', `Projection ${role} path may not use a symbolic link`);
		}
		const status = statSync(canonicalHostPath);
		if (!status.isFile() && !status.isDirectory()) return { role, availability: 'unavailable' };
		return { role, availability: 'available', canonicalHostPath, kind: status.isFile() ? 'file' : 'directory' };
	} catch (error) {
		if (error instanceof ProjectionRuntimeError) throw error;
		return { role, availability: 'unavailable' };
	}
}

export function buildProjectionContainerPlan(input: ProjectionContainerPlanInput): ProjectionContainerPlan {
	const canonicalRepository = canonicalDirectory(input.repositoryPath, 'Projection repository path is unavailable');
	const canonicalRun = canonicalDirectory(input.runDirectory, 'Projection run directory is unavailable');
	if (input.runtime === 'installed-dotnet' && (input.stagedSdk !== true || input.scriptPath !== undefined)) {
		throw projectionError('INVALID_INPUT', 'Installed .NET execution requires the staged SDK and no projection source');
	}
	const result = buildProjectionMountPlan({
		toolboxAvailable: existsSync(DOCKER),
		runtime: input.runtime,
		engineRequired: input.enginePath !== undefined,
		engineBundle: input.engineBundle,
		canonicalRepositoryPath: canonicalRepository,
		canonicalRunDirectoryPath: canonicalRun,
		paths: [
			resolveMount('worker', input.workerPath),
			input.enginePath ? resolveMount('engine', input.enginePath) : { role: 'engine', availability: 'not-required' },
			input.runtime === 'installed-dotnet' ? { role: 'source', availability: 'not-required' } : resolveMount('source', input.scriptPath),
			resolveMount('data', join(canonicalRun, HOST_INPUT_FILE)),
		],
	});
	if (!result.ok) throw projectionError(result.code, result.message);
	const paths = Object.fromEntries(result.plan.mounts.map((mount) => [mount.role, mount.containerPath]));
	const scratch = PROJECTION_BOUNDARY_POLICY.filesystem.scratch;
	const inherited = createProjectionEnvironment(input.environment);
	const image = input.runtime === 'installed-dotnet' ? input.imageId : inherited.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
	if (input.runtime === 'installed-dotnet' && !/^sha256:[a-f0-9]{64}$/u.test(image)) {
		throw projectionError('RUNTIME_UNAVAILABLE', 'The installed .NET SDK requires a verified toolbox image');
	}
	const environment = Object.freeze(Object.assign({}, inherited, {
		YAMPDF_WORKER: paths.worker!,
		YAMPDF_CHROME: paths.engine
			? input.engineBundle ? join(paths.engine, 'chrome-headless-shell') : paths.engine
			: '',
		YAMPDF_TOOLBOX_IMAGE: image,
	}));
	const runArgs: string[] = [
		'run',
		'--rm',
		'--pull=never',
		'--init',
		'--cidfile',
		join(input.runDirectory, `container-${input.containerName}.id`),
		'--name',
		input.containerName,
		'--user',
		`${input.uid}:${input.gid}`,
		'--network',
		PROJECTION_BOUNDARY_POLICY.limits.network.mode,
		'--read-only',
		'--cpus',
		String(PROJECTION_BOUNDARY_POLICY.limits.cpuCount),
		'--memory',
		String(PROJECTION_BOUNDARY_POLICY.limits.memoryBytes),
		'--memory-swap',
		String(PROJECTION_BOUNDARY_POLICY.limits.memoryBytes),
		'--pids-limit',
		String(PROJECTION_BOUNDARY_POLICY.limits.processCount),
		'--tmpfs',
		`${scratch.containerPath}:rw,noexec,nosuid,nodev,size=${PROJECTION_BOUNDARY_POLICY.limits.memoryBytes}`,
		'--cap-drop=ALL',
		'--security-opt=no-new-privileges',
	];
	for (const mount of result.plan.mounts) {
		const access = mount.access === 'read-only' ? ',readonly' : '';
		runArgs.push('--mount', `type=bind,source=${mount.hostPath},target=${mount.containerPath}${access}`);
	}
	if (input.stagedSdk) {
		const sdk = join(canonicalRun, 'sdk');
		if (/[,\x00-\x1f\x7f]/u.test(sdk) || canonicalDirectory(sdk, 'The staged SDK directory is unavailable') !== sdk) {
			throw projectionError('INVALID_INPUT', 'The staged SDK must be inside the owned run directory');
		}
		assertOutsideRepository(canonicalRepository, sdk);
		runArgs.push('--mount', `type=bind,source=${sdk},target=${CONTAINER_SDK_PACKAGE},readonly`);
	}
	for (const key of PROJECTION_ENVIRONMENT_ALLOWLIST) {
		const value = environment[key];
		if (value !== undefined) runArgs.push('--env', `${key}=${value}`);
	}
	runArgs.push(
		'--workdir',
		scratch.containerPath,
		image,
		...runtimeCommands[input.runtime],
	);
	if (paths.source !== undefined) runArgs.push(paths.source);
	return {
		command: DOCKER,
		args: runArgs,
		environment,
		containerName: input.containerName,
		image,
	};
}

function combineChunks(chunks: Uint8Array[], byteLength: number): Uint8Array {
	const output = new Uint8Array(byteLength);
	let offset = 0;
	for (const chunk of chunks) {
		output.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return output;
}

function collectPipe(
	stream: ReadableStream<Uint8Array>,
	limit: number,
	streamName: 'stdout' | 'stderr',
	overflow: () => void,
): PipeCollector {
	let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
	let cancelled = false;
	const chunks: Uint8Array[] = [];
	let byteLength = 0;
	let overLimit = false;
	const captured = (async (): Promise<CapturedPipe> => {
		reader = stream.getReader();
		try {
			while (true) {
				const item = await reader.read();
				if (item.done) break;
				const remaining = limit - byteLength;
				if (item.value.byteLength > remaining) {
					if (remaining > 0) chunks.push(item.value.subarray(0, remaining));
					byteLength += Math.max(0, remaining);
					overLimit = true;
					overflow();
					await reader.cancel(`${streamName} limit reached`).catch(() => {});
					break;
				}
				chunks.push(item.value);
				byteLength += item.value.byteLength;
			}
		} catch (error) {
			if (!cancelled) throw error;
		} finally {
			reader?.releaseLock();
			reader = undefined;
		}
		return { byteLength, bytes: combineChunks(chunks, byteLength), overflow: overLimit };
	})();
	return {
		captured,
		cancel() {
			cancelled = true;
			try { void reader?.cancel('projection terminated').catch(() => {}); }
			catch {}
		},
	};
}

function killProcessGroup(pid: number): void {
	try { process.kill(-pid, 'SIGKILL'); }
	catch {
		try { process.kill(pid, 'SIGKILL'); } catch {}
	}
}

function copyBoundedStdin(stdin: Uint8Array | undefined): Uint8Array | undefined {
	if (stdin === undefined) return undefined;
	if (stdin.byteLength > 0) {
		const validation = validateProjectionInputBytes(stdin.byteLength);
		if (!validation.ok) throw projectionError(validation.code, validation.message);
	}
	return new Uint8Array(stdin);
}

function writeProcessStdin(sink: Bun.FileSink, stdin: Uint8Array): ProcessStdinWriter {
	let cancelled = false;
	let closing: Promise<void> | undefined;
	const close = (): Promise<void> => {
		if (!closing) {
			try { closing = Promise.resolve(sink.end()).then(() => undefined); }
			catch (error) { closing = Promise.reject(error); }
		}
		return closing;
	};
	const written = (async (): Promise<void> => {
		let failure: unknown;
		try {
			for (let offset = 0; offset < stdin.byteLength && !cancelled; offset += STDIN_CHUNK_BYTES) {
				const chunkEnd = Math.min(offset + STDIN_CHUNK_BYTES, stdin.byteLength);
				await sink.write(stdin.subarray(offset, chunkEnd));
			}
		} catch (error) {
			failure = error;
		}
		try { await close(); }
		catch (error) { failure ??= error; }
		if (failure) throw failure;
	})();
	return {
		written,
		cancel() {
			cancelled = true;
			void close().catch(() => {});
		},
	};
}

async function removeContainer(
	containerName: string,
	environment: ProjectionContainerPlan['environment'],
	timeoutMs: number,
): Promise<void> {
	if (!existsSync(DOCKER) || !existsSync(SETSID)) return;
	const child = Bun.spawn([SETSID, DOCKER, 'rm', '-f', containerName], {
		stdin: 'ignore',
		stdout: 'ignore',
		stderr: 'ignore',
		env: spawnEnvironment(environment),
	});
	const timer = setTimeout(() => killProcessGroup(child.pid), timeoutMs);
	try { await child.exited; }
	finally { clearTimeout(timer); }
}

export async function runProjectionProcess(
	command: string,
	args: readonly string[],
	options: ProjectionProcessOptions,
): Promise<ProjectionProcessOutput> {
	const stdin = copyBoundedStdin(options.stdin);
	if (!existsSync(SETSID)) throw projectionError('RUNTIME_UNAVAILABLE', 'Projection process isolation requires /usr/bin/setsid');
	if (options.signal?.aborted) throw projectionError('RUNTIME_CANCELLED', 'Projection was cancelled');
	const spawnOptions = {
		stdout: 'pipe' as const,
		stderr: 'pipe' as const,
		env: spawnEnvironment(options.environment),
	};
	const child = stdin === undefined
		? Bun.spawn([SETSID, command, ...args], { ...spawnOptions, stdin: 'ignore' })
		: Bun.spawn([SETSID, command, ...args], { ...spawnOptions, stdin: 'pipe' });
	let termination: TerminationReason | undefined;
	const startedAtMs = options.deadline?.startedAtMs ?? performance.now();
	let removal: Promise<void> | undefined;
	let stdoutCollector: PipeCollector | undefined;
	let stderrCollector: PipeCollector | undefined;
	let stdinWriter: ProcessStdinWriter | undefined;
	const removeOwnedContainer = (): Promise<void> => {
		if (!options.containerName) return Promise.resolve();
		const reading = readProjectionDeadline(options.deadline);
		const remaining = reading.ok ? Math.floor(reading.remainingMs - (options.afterCleanupReserveMs ?? 0)) : 0;
		const budget = remaining > 0 ? Math.min(remaining, PROJECTION_MAX_CLEANUP_MS) : PROJECTION_MAX_CLEANUP_MS;
		removal ??= removeContainer(options.containerName, options.environment, budget);
		return removal;
	};
	const terminate = (reason: TerminationReason): void => {
		if (termination) return;
		termination = reason;
		stdinWriter?.cancel();
		stdoutCollector?.cancel();
		stderrCollector?.cancel();
		killProcessGroup(child.pid);
	};
	stdoutCollector = collectPipe(child.stdout, PROJECTION_BOUNDARY_POLICY.limits.stdoutBytes, 'stdout', () => {
		terminate({ code: 'RUNTIME_OUTPUT_LIMIT', message: 'Projection stdout exceeded the finite byte limit' });
	});
	stderrCollector = collectPipe(child.stderr, PROJECTION_BOUNDARY_POLICY.limits.stderrBytes, 'stderr', () => {
		terminate({ code: 'RUNTIME_OUTPUT_LIMIT', message: 'Projection stderr exceeded the finite byte limit' });
	});
	if (stdin !== undefined) {
		if (child.stdin) stdinWriter = writeProcessStdin(child.stdin, stdin);
		else terminate({ code: 'IO_ERROR', message: 'Projection stdin could not be opened' });
	}
	const onAbort = (): void => terminate({ code: 'RUNTIME_CANCELLED', message: 'Projection was cancelled' });
	options.signal?.addEventListener('abort', onAbort, { once: true });
	if (options.signal?.aborted) onAbort();
	const timer = setTimeout(() => terminate({
		code: 'RUNTIME_TIMEOUT',
		message: `Projection deadline expired during ${options.phase ?? 'contained process execution'} after ${elapsedProjectionMilliseconds(startedAtMs)} ms`,
	}), options.timeoutMs);
	const stdinComplete = stdinWriter?.written.catch(() => {
		terminate({ code: 'IO_ERROR', message: 'Projection stdin could not be written' });
	}) ?? Promise.resolve();
	try {
		const [stdout, stderr, exitCode] = await Promise.all([
			stdoutCollector.captured,
			stderrCollector.captured,
			child.exited,
			stdinComplete,
		]);
		if (termination) throw projectionError(termination.code, termination.message);
		return {
			exitCode,
			stdout: options.preserveStdoutBytes ? '' : new TextDecoder().decode(stdout.bytes),
			...(options.preserveStdoutBytes ? { stdoutBytes: stdout.bytes } : {}),
			stderr: new TextDecoder().decode(stderr.bytes),
		};
	} finally {
		clearTimeout(timer);
		options.signal?.removeEventListener('abort', onAbort);
		if (termination) {
			killProcessGroup(child.pid);
			stdinWriter?.cancel();
			stdoutCollector.cancel();
			stderrCollector.cancel();
		}
		if (options.containerName) await removeOwnedContainer();
	}
}

async function assertToolboxAvailable(
	input: ProjectionContainerRunInput,
	plan: ProjectionContainerPlan,
	timeoutMs: number,
	signal: AbortSignal | undefined,
): Promise<void> {
	const location = resolveProjectionRuntimeLocation(input.runtime, {
		toolboxAvailable: existsSync(DOCKER),
		sameUserHostAvailable: true,
	});
	if (!location.ok) throw projectionError(location.code, location.message);
	try {
		const result = await runProjectionProcess(DOCKER, ['image', 'inspect', plan.image], {
			environment: plan.environment,
			timeoutMs,
			phase: 'toolbox image inspection',
			signal,
		});
		if (result.exitCode !== 0) throw projectionError('RUNTIME_UNAVAILABLE', `YamPdf toolbox image ${plan.image} is unavailable`);
	} catch (error) {
		if (error instanceof ProjectionRuntimeError && ['RUNTIME_CANCELLED', 'RUNTIME_TIMEOUT'].includes(error.diagnostic.code)) throw error;
		if (error instanceof ProjectionRuntimeError && error.diagnostic.code === 'INVALID_INPUT') throw error;
		throw projectionError('RUNTIME_UNAVAILABLE', `YamPdf toolbox ${plan.image} is unavailable`);
	}
}

export async function runProjectionContainer(
	input: ProjectionContainerRunInput,
	options: ProjectionContainerRunOptions = {},
): Promise<ProjectionContainerOutput> {
	const deadline = options.deadline ?? startProjectionDeadline(options.timeoutMs);
	const total = deadline.expiresAtMs - deadline.startedAtMs;
	const cleanupReserve = Math.min(PROJECTION_MAX_CLEANUP_MS, Math.max(PROJECTION_MIN_CLEANUP_MS, Math.floor(total / 4)));
	const totalCleanupReserve = cleanupReserve + PROJECTION_RUN_DIRECTORY_CLEANUP_RESERVE_MS;
	remainingProjectionTime(deadline, 'mount planning', totalCleanupReserve);
	const plan = buildProjectionContainerPlan({
		...input,
		containerName: `yampdf-projection-${process.pid}-${randomUUID().slice(0, 12)}`,
		environment: input.environment ?? process.env,
		uid: process.getuid?.() ?? 1000,
		gid: process.getgid?.() ?? 1000,
	});
	await assertToolboxAvailable(input, plan, remainingProjectionTime(deadline, 'toolbox discovery', totalCleanupReserve), options.signal);
	const result = await runProjectionProcess(plan.command, plan.args, {
		environment: plan.environment,
		timeoutMs: remainingProjectionTime(deadline, 'container startup', totalCleanupReserve),
		phase: options.phase,
		signal: options.signal,
		containerName: plan.containerName,
		deadline,
		afterCleanupReserveMs: PROJECTION_RUN_DIRECTORY_CLEANUP_RESERVE_MS,
		preserveStdoutBytes: options.preserveStdoutBytes,
	});
	remainingProjectionTime(deadline, 'container cleanup', PROJECTION_RUN_DIRECTORY_CLEANUP_RESERVE_MS);
	if (result.exitCode !== 0) {
		if (!existsSync(join(input.runDirectory, `container-${plan.containerName}.id`))) {
			throw projectionError('RUNTIME_UNAVAILABLE', `YamPdf toolbox ${plan.image} could not start`);
		}
		const diagnostic = boundedDiagnostic(result.stderr);
		if (diagnostic === 'Projection worker output exceeded the finite byte limit') {
			throw projectionError('RUNTIME_OUTPUT_LIMIT', diagnostic);
		}
		throw projectionError('PROJECTION_FAILED', diagnostic || `Projection runtime exited ${result.exitCode}`);
	}
	return {
		stdout: result.stdout,
		...(result.stdoutBytes ? { stdoutBytes: result.stdoutBytes } : {}),
		stderr: result.stderr,
	};
}
