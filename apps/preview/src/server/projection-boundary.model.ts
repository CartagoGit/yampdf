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
		readonly runtime: ProjectionServerRuntime;
		readonly location: 'toolbox-container';
		readonly hostFallback: 'denied';
	}
	| {
		readonly ok: false;
		readonly code: 'RUNTIME_UNAVAILABLE';
		readonly runtime: ProjectionServerRuntime;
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
		processCount: 64,
		cpuCount: 1,
		network: Object.freeze({ mode: 'none', maxConnections: 0 }),
	}),
	filesystem: Object.freeze({
		runDirectoryOutsideRepository: true,
		runDirectoryMode: 0o700,
		root: 'read-only',
		repository: 'read-only',
		worker: 'read-only',
		engine: 'read-only',
		runDirectory: 'read-write',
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
	runtime: ProjectionServerRuntime,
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
