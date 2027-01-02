const YAMPDF_ENVIRONMENT_KEYS = Object.freeze([
	'YAMPDF_WORKER',
	'YAMPDF_CHROME',
	'YAMPDF_TOOLBOX_IMAGE',
] as const);
const LOCALE_ENVIRONMENT_KEYS = Object.freeze(['LANG', 'LC_ALL', 'LC_CTYPE', 'TZ'] as const);
const RUNTIME_ENVIRONMENT_KEYS = Object.freeze(['PATH'] as const);

export const PROJECTION_ENVIRONMENT_ALLOWLIST = Object.freeze([
	...YAMPDF_ENVIRONMENT_KEYS,
	...LOCALE_ENVIRONMENT_KEYS,
	...RUNTIME_ENVIRONMENT_KEYS,
] as const);

export type ProjectionEnvironmentKey = (typeof PROJECTION_ENVIRONMENT_ALLOWLIST)[number];

export const PROJECTION_SERVER_RUNTIMES = Object.freeze([
	'server-ts',
	'server-js',
	'server-python',
	'server-php',
] as const);

export type ProjectionServerRuntime = (typeof PROJECTION_SERVER_RUNTIMES)[number];
export type ProjectionContainerRuntime = ProjectionServerRuntime | 'installed-dotnet';

export interface ProjectionNetworkPolicy {
	readonly mode: string;
	readonly maxConnections: number;
}

export interface ProjectionRuntimeAvailability {
	readonly toolboxAvailable?: boolean;
	readonly sameUserHostAvailable?: boolean;
}

export type ProjectionBoundaryValidation =
	| { readonly ok: true }
	| {
		readonly ok: false;
		readonly code: 'INVALID_INPUT';
		readonly field: string;
		readonly message: string;
	};

export type ProjectionRuntimeLocationResult =
	| {
		readonly ok: true;
		readonly runtime: ProjectionContainerRuntime;
		readonly location: 'toolbox-container';
		readonly hostFallback: 'denied';
	}
	| {
		readonly ok: false;
		readonly code: 'RUNTIME_UNAVAILABLE';
		readonly runtime: ProjectionContainerRuntime;
		readonly location: 'unavailable';
		readonly hostFallback: 'denied';
		readonly message: string;
	};

export const PROJECTION_BOUNDARY_POLICY = Object.freeze({
	version: 1,
	limits: Object.freeze({
		inputBytes: 2_000_000,
		codeBytes: 50_000,
		stdoutBytes: 16 * 1024 * 1024,
		stderrBytes: 64 * 1024,
		decodedOutputBytes: 12 * 1024 * 1024,
		wallTimeMs: 15_000,
		memoryBytes: 256 * 1024 * 1024,
		processCount: 256,
		cpuCount: 1,
		network: Object.freeze({ mode: 'none', maxConnections: 0 }),
	}),
	filesystem: Object.freeze({
		runDirectoryOutsideRepository: true,
		runDirectoryMode: 0o700,
		root: 'read-only',
		runtime: 'toolbox-image',
		worker: 'read-only',
		engine: 'read-only-optional',
		source: 'read-only',
		data: 'read-only',
		scratch: Object.freeze({ containerPath: '/tmp', type: 'tmpfs', access: 'read-write' }),
		forbiddenMounts: Object.freeze(['repository-root', 'ancestor', 'home', 'glob']),
	}),
	runtime: Object.freeze({
		location: 'toolbox-container',
		toolboxRequired: true,
		hostFallback: 'denied',
	}),
	environment: Object.freeze({
		yamPdf: YAMPDF_ENVIRONMENT_KEYS,
		locale: LOCALE_ENVIRONMENT_KEYS,
		runtime: RUNTIME_ENVIRONMENT_KEYS,
	}),
} as const);


export interface ProjectionDeadlineReading {
	readonly ok: true;
	readonly nowMs: number;
	readonly remainingMs: number;
	readonly expired: boolean;
}

export interface ProjectionPolicyFailure {
	readonly ok: false;
	readonly code: 'INVALID_INPUT' | 'RUNTIME_UNAVAILABLE';
	readonly field: string;
	readonly message: string;
}

export interface ProjectionDeadline {
	readonly startedAtMs: number;
	readonly expiresAtMs: number;
	read(): ProjectionDeadlineReading | ProjectionPolicyFailure;
}

export type ProjectionDeadlineCreation =
	| { readonly ok: true; readonly deadline: ProjectionDeadline }
	| ProjectionPolicyFailure;

function policyFailure(
	code: ProjectionPolicyFailure['code'],
	field: string,
	message: string,
): ProjectionPolicyFailure {
	return { ok: false, code, field, message };
}

/** Capture one absolute monotonic deadline; callers pass this same object to every phase. */
export function createProjectionDeadline(
	timeoutMs: number | undefined,
	clock: () => number = () => globalThis.performance.now(),
): ProjectionDeadlineCreation {
	const validation = validateProjectionWallTimeMs(timeoutMs);
	if (!validation.ok) return { ...validation, field: 'wallTimeMs' };
	// Keep the validated duration narrowed for TypeScript as well as at runtime.
	if (timeoutMs === undefined) return policyFailure('INVALID_INPUT', 'wallTimeMs', 'Projection wall time is required');
	let startedAtMs: number;
	try { startedAtMs = clock(); }
	catch { return policyFailure('INVALID_INPUT', 'deadline', 'Projection monotonic clock is unavailable'); }
	const expiresAtMs = startedAtMs + timeoutMs;
	if (!Number.isFinite(startedAtMs) || startedAtMs < 0 || !Number.isFinite(expiresAtMs) || expiresAtMs <= startedAtMs) {
		return policyFailure('INVALID_INPUT', 'deadline', 'Projection monotonic deadline is invalid');
	}
	let previousNowMs = startedAtMs;
	const deadline: ProjectionDeadline = Object.freeze({
		startedAtMs,
		expiresAtMs,
		read(): ProjectionDeadlineReading | ProjectionPolicyFailure {
			let nowMs: number;
			try { nowMs = clock(); }
			catch { return policyFailure('INVALID_INPUT', 'deadline', 'Projection monotonic clock is unavailable'); }
			if (!Number.isFinite(nowMs) || nowMs < previousNowMs) {
				return policyFailure('INVALID_INPUT', 'deadline', 'Projection monotonic clock moved backwards or became invalid');
			}
			previousNowMs = nowMs;
			const remainingMs = Math.max(0, expiresAtMs - nowMs);
			return { ok: true, nowMs, remainingMs, expired: remainingMs === 0 };
		},
	});
	return { ok: true, deadline };
}

/** An absent deadline is an invalid plan; it is never replaced with a fresh allowance. */
export function readProjectionDeadline(
	deadline: ProjectionDeadline | undefined,
): ProjectionDeadlineReading | ProjectionPolicyFailure {
	if (!deadline || typeof deadline.read !== 'function') {
		return policyFailure('INVALID_INPUT', 'deadline', 'Projection deadline is required');
	}
	return deadline.read();
}

export type ProjectionMountRole = 'worker' | 'engine' | 'source' | 'data';
export type ProjectionPathAvailability = 'available' | 'unavailable' | 'not-required';

/** A path resolver supplies canonical realpaths and verified file kinds in S2. */
export interface ProjectionResolvedPath {
	readonly role: ProjectionMountRole;
	readonly availability: ProjectionPathAvailability;
	readonly canonicalHostPath?: string;
	readonly kind?: 'file' | 'directory';
}

export interface ProjectionMountPlanInput {
	readonly toolboxAvailable: boolean;
	readonly runtime: ProjectionContainerRuntime;
	readonly engineRequired: boolean;
	readonly engineBundle?: boolean;
	readonly canonicalRepositoryPath: string;
	readonly canonicalRunDirectoryPath: string;
	readonly paths: readonly ProjectionResolvedPath[];
}

export interface ProjectionMountDescriptor {
	readonly role: ProjectionMountRole;
	readonly hostPath: string;
	readonly containerPath: string;
	readonly access: 'read-only' | 'read-write';
	readonly kind: 'file' | 'directory';
}

export interface ProjectionMountPlan {
	readonly runtime: Readonly<{ selection: ProjectionContainerRuntime; origin: 'toolbox-image'; hostMount: false }>;
	readonly mounts: readonly ProjectionMountDescriptor[];
}

export type ProjectionMountPlanResult =
	| { readonly ok: true; readonly plan: ProjectionMountPlan }
	| ProjectionPolicyFailure;

export const PROJECTION_MOUNT_POLICY: Readonly<Record<ProjectionMountRole, Readonly<{
	containerPath: string;
	access: 'read-only' | 'read-write';
	kind: 'file' | 'directory';
}>>> = Object.freeze({
	worker: Object.freeze({ containerPath: '/runtime/yampdf-worker', access: 'read-only', kind: 'file' }),
	engine: Object.freeze({ containerPath: '/runtime/chrome-headless-shell', access: 'read-only', kind: 'file' }),
	source: Object.freeze({ containerPath: '/projection/source', access: 'read-only', kind: 'file' }),
	data: Object.freeze({ containerPath: '/projection/data', access: 'read-only', kind: 'file' }),
});

function lexicallyCanonicalAbsolutePath(path: unknown): boolean {
	if (typeof path !== 'string' || !path.startsWith('/') || path === '/' || path.includes('\\') || path.includes('\0')
		|| path.includes('*') || path.includes('?') || path.includes('[') || path.includes(']')
		|| path.includes(',') || [...path].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f)
		|| path.endsWith('/')) return false;
	const parts = path.slice(1).split('/');
	return parts.every((part) => part.length > 0 && part !== '.' && part !== '..');
}

function hostPathsOverlap(left: string, right: string): boolean {
	return left === right || left.startsWith(`${right}/`) || right.startsWith(`${left}/`);
}

/** Build exact role-based mounts from resolved paths; host runtimes are never accepted as mounts. */
export function buildProjectionMountPlan(input: ProjectionMountPlanInput): ProjectionMountPlanResult {
	if (!input || input.toolboxAvailable !== true) {
		return policyFailure('RUNTIME_UNAVAILABLE', 'toolbox', 'YamPdf toolbox image is unavailable');
	}
	if (input.runtime !== 'installed-dotnet' && !PROJECTION_SERVER_RUNTIMES.includes(input.runtime)) {
		return policyFailure('INVALID_INPUT', 'runtime', 'Projection runtime is unsupported');
	}
	if (typeof input.engineRequired !== 'boolean') {
		return policyFailure('INVALID_INPUT', 'engine', 'Projection engine requirement must be explicit');
	}
	if (!lexicallyCanonicalAbsolutePath(input.canonicalRepositoryPath)
		|| !lexicallyCanonicalAbsolutePath(input.canonicalRunDirectoryPath)) {
		return policyFailure('INVALID_INPUT', 'mounts', 'Repository and per-run paths must be canonical absolute paths');
	}
	if (hostPathsOverlap(input.canonicalRepositoryPath, input.canonicalRunDirectoryPath)) {
		return policyFailure('INVALID_INPUT', 'runDirectory', 'Projection run directory must be outside the repository');
	}
	if (!Array.isArray(input.paths)) return policyFailure('INVALID_INPUT', 'mounts', 'Projection mount paths are required');
	const paths: readonly ProjectionResolvedPath[] = input.paths;
	const roles = new Set<ProjectionMountRole>();
	const mounts: ProjectionMountDescriptor[] = [];
	for (const path of paths) {
		if (!path || !Object.prototype.hasOwnProperty.call(PROJECTION_MOUNT_POLICY, path.role)) {
			return policyFailure('INVALID_INPUT', 'mounts', 'Projection mount role is unknown');
		}
		const role = path.role;
		if (roles.has(role)) return policyFailure('INVALID_INPUT', 'mounts', `Projection mount role is duplicated: ${role}`);
		roles.add(role);
		const policy = PROJECTION_MOUNT_POLICY[role];
		if ((role === 'engine' && !input.engineRequired) || (role === 'source' && input.runtime === 'installed-dotnet')) {
			if (path.availability !== 'not-required' || path.canonicalHostPath !== undefined) {
				return policyFailure('INVALID_INPUT', role, `Unneeded projection ${role} must have explicit not-required state`);
			}
			continue;
		}
		if (path.availability !== 'available') {
			const label = path.availability === 'not-required' ? 'required' : 'unavailable';
			return policyFailure('RUNTIME_UNAVAILABLE', role, `Projection ${label} path is unavailable: ${role}`);
		}
		if (typeof path.canonicalHostPath !== 'string' || !lexicallyCanonicalAbsolutePath(path.canonicalHostPath)) {
			return policyFailure('INVALID_INPUT', role, `Projection ${role} path must be a canonical absolute path`);
		}
		const expectedKind = role === 'engine' && input.engineBundle === true ? 'directory' : policy.kind;
		if (path.kind !== expectedKind) {
			return policyFailure('INVALID_INPUT', role, `Projection ${role} path must be a ${expectedKind}`);
		}
		if ((role === 'source' || role === 'data')
			&& !path.canonicalHostPath.startsWith(`${input.canonicalRunDirectoryPath}/`)) {
			return policyFailure('INVALID_INPUT', role, `Projection ${role} path must be inside its owned run directory`);
		}
		mounts.push(Object.freeze({
			role,
			hostPath: path.canonicalHostPath,
			containerPath: policy.containerPath,
			access: policy.access,
			kind: expectedKind,
		}));
	}
	for (const role of Object.keys(PROJECTION_MOUNT_POLICY) as ProjectionMountRole[]) {
		if (!roles.has(role)) return policyFailure('INVALID_INPUT', 'mounts', `Projection mount role is missing: ${role}`);
	}
	for (let index = 0; index < mounts.length; index++) {
		for (let other = index + 1; other < mounts.length; other++) {
			if (hostPathsOverlap(mounts[index]!.hostPath, mounts[other]!.hostPath)) {
				return policyFailure('INVALID_INPUT', 'mounts', `Projection host mounts overlap: ${mounts[index]!.role} and ${mounts[other]!.role}`);
			}
		}
	}
	return {
		ok: true,
		plan: Object.freeze({
			runtime: Object.freeze({ selection: input.runtime, origin: 'toolbox-image', hostMount: false }),
			mounts: Object.freeze(mounts),
		}),
	};
}

const UTF8_ENCODER = new TextEncoder();

function valid(): { readonly ok: true } {
	return { ok: true };
}

function invalid(field: string, message: string): Exclude<ProjectionBoundaryValidation, { ok: true }> {
	return { ok: false, code: 'INVALID_INPUT', field, message };
}

function validatePositiveNumber(
	field: string,
	value: number | undefined,
	limit: number,
	integer: boolean,
): ProjectionBoundaryValidation {
	if (value === undefined || !Number.isFinite(value) || value <= 0 || (integer && !Number.isInteger(value))) {
		return invalid(field, `${field} must be a finite positive ${integer ? 'integer' : 'number'}`);
	}
	if (value > limit) return invalid(field, `${field} exceeds the projection boundary limit of ${limit}`);
	return valid();
}

export function createProjectionEnvironment(
	environment: Readonly<Record<string, string | undefined>>,
): Readonly<Partial<Record<ProjectionEnvironmentKey, string>>> {
	const projected: Partial<Record<ProjectionEnvironmentKey, string>> = {};
	for (const key of PROJECTION_ENVIRONMENT_ALLOWLIST) {
		const value = environment[key];
		if (typeof value === 'string') projected[key] = value;
	}
	return Object.freeze(projected);
}

export function resolveProjectionRuntimeLocation(
	runtime: ProjectionContainerRuntime,
	availability?: ProjectionRuntimeAvailability,
): ProjectionRuntimeLocationResult {
	if (availability?.toolboxAvailable !== true) {
		return {
			ok: false,
			code: 'RUNTIME_UNAVAILABLE',
			runtime,
			location: 'unavailable',
			hostFallback: 'denied',
			message: `${runtime} requires the YamPdf toolbox container; same-user host fallback is forbidden`,
		};
	}
	return { ok: true, runtime, location: 'toolbox-container', hostFallback: 'denied' };
}

export function validateProjectionInputBytes(value: number | undefined): ProjectionBoundaryValidation {
	return validatePositiveNumber('inputBytes', value, PROJECTION_BOUNDARY_POLICY.limits.inputBytes, true);
}

export function validateProjectionCode(value: string | undefined): ProjectionBoundaryValidation {
	if (typeof value !== 'string' || value.trim().length === 0) {
		return invalid('code', 'Projection code is required');
	}
	return validatePositiveNumber(
		'codeBytes',
		UTF8_ENCODER.encode(value).byteLength,
		PROJECTION_BOUNDARY_POLICY.limits.codeBytes,
		true,
	);
}

export function validateProjectionStdoutBytes(value: number | undefined): ProjectionBoundaryValidation {
	return validatePositiveNumber('stdoutBytes', value, PROJECTION_BOUNDARY_POLICY.limits.stdoutBytes, true);
}

export function validateProjectionStderrBytes(value: number | undefined): ProjectionBoundaryValidation {
	return validatePositiveNumber('stderrBytes', value, PROJECTION_BOUNDARY_POLICY.limits.stderrBytes, true);
}

export function validateProjectionDecodedOutputBytes(value: number | undefined): ProjectionBoundaryValidation {
	return validatePositiveNumber(
		'decodedOutputBytes',
		value,
		PROJECTION_BOUNDARY_POLICY.limits.decodedOutputBytes,
		true,
	);
}

export function validateProjectionWallTimeMs(value: number | undefined): ProjectionBoundaryValidation {
	return validatePositiveNumber('wallTimeMs', value, PROJECTION_BOUNDARY_POLICY.limits.wallTimeMs, true);
}

export function validateProjectionMemoryBytes(value: number | undefined): ProjectionBoundaryValidation {
	return validatePositiveNumber('memoryBytes', value, PROJECTION_BOUNDARY_POLICY.limits.memoryBytes, true);
}

export function validateProjectionProcessCount(value: number | undefined): ProjectionBoundaryValidation {
	return validatePositiveNumber('processCount', value, PROJECTION_BOUNDARY_POLICY.limits.processCount, true);
}

export function validateProjectionCpuLimit(value: number | undefined): ProjectionBoundaryValidation {
	return validatePositiveNumber('cpuCount', value, PROJECTION_BOUNDARY_POLICY.limits.cpuCount, false);
}

export function validateProjectionNetworkPolicy(
	policy: ProjectionNetworkPolicy | undefined,
): ProjectionBoundaryValidation {
	if (policy === undefined) return invalid('network', 'Projection network policy is required');
	if (policy.mode !== 'none') return invalid('network.mode', 'Projection network mode must be none');
	if (policy.maxConnections !== 0) {
		return invalid('network.maxConnections', 'Projection network must allow exactly zero connections');
	}
	return valid();
}

export function validateProjectionRequest(
	request: { readonly code?: string; readonly inputBytes?: number } | undefined,
): ProjectionBoundaryValidation {
	if (request === undefined) return invalid('request', 'Projection request is required');
	const code = validateProjectionCode(request.code);
	if (!code.ok) return code;
	return validateProjectionInputBytes(request.inputBytes);
}

export function validateProjectionOutput(
	output: {
		readonly stdoutBytes?: number;
		readonly stderrBytes?: number;
		readonly decodedOutputBytes?: number;
	} | undefined,
): ProjectionBoundaryValidation {
	if (output === undefined) return invalid('output', 'Projection output is required');
	for (const result of [
		validateProjectionStdoutBytes(output.stdoutBytes),
		validateProjectionStderrBytes(output.stderrBytes),
		validateProjectionDecodedOutputBytes(output.decodedOutputBytes),
	]) {
		if (!result.ok) return result;
	}
	return valid();
}

export function validateProjectionResources(
	resources: {
		readonly wallTimeMs?: number;
		readonly memoryBytes?: number;
		readonly processCount?: number;
		readonly cpuCount?: number;
		readonly network?: ProjectionNetworkPolicy;
	} | undefined,
): ProjectionBoundaryValidation {
	if (resources === undefined) return invalid('resources', 'Projection resources are required');
	for (const result of [
		validateProjectionWallTimeMs(resources.wallTimeMs),
		validateProjectionMemoryBytes(resources.memoryBytes),
		validateProjectionProcessCount(resources.processCount),
		validateProjectionCpuLimit(resources.cpuCount),
		validateProjectionNetworkPolicy(resources.network),
	]) {
		if (!result.ok) return result;
	}
	return valid();
}

export function summarizeProjectionBoundaryPolicy() {
	return Object.freeze({
		version: PROJECTION_BOUNDARY_POLICY.version,
		limits: Object.freeze({
			inputBytes: PROJECTION_BOUNDARY_POLICY.limits.inputBytes,
			codeBytes: PROJECTION_BOUNDARY_POLICY.limits.codeBytes,
			stdoutBytes: PROJECTION_BOUNDARY_POLICY.limits.stdoutBytes,
			stderrBytes: PROJECTION_BOUNDARY_POLICY.limits.stderrBytes,
			decodedOutputBytes: PROJECTION_BOUNDARY_POLICY.limits.decodedOutputBytes,
			wallTimeMs: PROJECTION_BOUNDARY_POLICY.limits.wallTimeMs,
			memoryBytes: PROJECTION_BOUNDARY_POLICY.limits.memoryBytes,
			processCount: PROJECTION_BOUNDARY_POLICY.limits.processCount,
			cpuCount: PROJECTION_BOUNDARY_POLICY.limits.cpuCount,
			network: Object.freeze({ ...PROJECTION_BOUNDARY_POLICY.limits.network }),
		}),
		runtime: Object.freeze({ ...PROJECTION_BOUNDARY_POLICY.runtime }),
		filesystem: Object.freeze({ ...PROJECTION_BOUNDARY_POLICY.filesystem }),
		environment: Object.freeze({
			yamPdf: Object.freeze([...PROJECTION_BOUNDARY_POLICY.environment.yamPdf]),
			locale: Object.freeze([...PROJECTION_BOUNDARY_POLICY.environment.locale]),
			runtime: Object.freeze([...PROJECTION_BOUNDARY_POLICY.environment.runtime]),
		}),
	});
}
