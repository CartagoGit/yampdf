// YamPdf stable error codes — docs/planning/03-api-contract.md "Errores estables".
// PROVISIONAL contract v0 (roadmap S1). Diagnostics carry no sensitive data by
// default; every error includes version, operation and a safe cause. Never a
// silent fallback to raster, another size, remote or insecure mode.

export const ERROR_CODES = [
	'INVALID_INPUT',
	'UNSUPPORTED_PLATFORM',
	'UNSUPPORTED_CAPABILITY',
	'ENGINE_UNAVAILABLE',
	'ENGINE_VERSION_MISMATCH',
	'SECURITY_POLICY',
	'RESOURCE_MISSING',
	'COMPILE_FAILED',
	'RENDER_TIMEOUT',
	'OVERFLOW',
	'PDF_INVALID',
	'CANCELLED',
	'IO_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export interface YamPdfDiagnostic {
	code: ErrorCode;
	operation: string;
	contractVersion: 0;
	/** Safe, human-readable cause. No document content, no credentials. */
	message: string;
	/** Engine/tool version when relevant (safe metadata). */
	engineVersion?: string;
}

export class YamPdfError extends Error {
	readonly diagnostic: YamPdfDiagnostic;
	constructor(code: ErrorCode, operation: string, message: string, engineVersion?: string) {
		super(`[${code}] ${operation}: ${message}`);
		this.name = 'YamPdfError';
		this.diagnostic = { code, operation, contractVersion: 0, message, ...(engineVersion ? { engineVersion } : {}) };
	}
}

export function isErrorCode(value: string): value is ErrorCode {
	return (ERROR_CODES as readonly string[]).includes(value);
}

/** Map an engine/spike failure string to a stable code (no silent fallbacks). */
export function classifyEngineFailure(raw: string, operation: string): YamPdfError {
	const message = raw.slice(0, 300);
	if (/RENDER_TIMEOUT/.test(raw)) return new YamPdfError('RENDER_TIMEOUT', operation, message);
	if (/ENGINE_UNAVAILABLE/.test(raw)) return new YamPdfError('ENGINE_UNAVAILABLE', operation, message);
	if (/RESOURCE_MISSING/.test(raw)) return new YamPdfError('RESOURCE_MISSING', operation, message);
	if (/SECURITY_POLICY/.test(raw)) return new YamPdfError('SECURITY_POLICY', operation, message);
	return new YamPdfError('ENGINE_UNAVAILABLE', operation, message);
}