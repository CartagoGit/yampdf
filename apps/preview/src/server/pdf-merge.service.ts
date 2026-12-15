import schema from '../../../../product/yampdf/core/contract/job.schema.json';
import { YamPdfBindingError } from '../../../../product/yampdf/bindings/ts/src/client.service.ts';
import { readBoundedJson } from './request-json.service.ts';

export const MERGE_REQUEST_LIMIT = schema['x-yampdf-inline-pdf-limits'].requestBytes;
const MERGE_UPLOAD_TIMEOUT_MS = 30_000;

function invalidMergeRequest(message: string): YamPdfBindingError {
	return new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'merge', message });
}

export function expectedMergeRevision(request: Request): number {
	const header = request.headers.get('x-yampdf-expected-revision');
	const revision = Number(header);
	if (!header || !/^\d+$/u.test(header) || !Number.isSafeInteger(revision)) {
		throw invalidMergeRequest('x-yampdf-expected-revision must be a non-negative integer');
	}
	return revision;
}

export async function readMergeRequest(request: Request, byteLimit = MERGE_REQUEST_LIMIT, timeoutMs = MERGE_UPLOAD_TIMEOUT_MS): Promise<string[]> {
	const result = await readBoundedJson(request, 'merge', byteLimit, timeoutMs);
	if (!result || typeof result !== 'object') throw invalidMergeRequest('merge requires an object');
	const { inputsBase64 } = result as { inputsBase64?: unknown };
	if (!Array.isArray(inputsBase64) || inputsBase64.length === 0) {
		throw invalidMergeRequest('inputsBase64 must be a non-empty array');
	}
	const maxInputs = schema.properties.inputsBase64.maxItems;
	if (inputsBase64.length > maxInputs) throw invalidMergeRequest(`inputsBase64[${maxInputs}] exceeds the input limit`);
	for (const [index, input] of inputsBase64.entries()) {
		if (typeof input !== 'string') throw invalidMergeRequest(`inputsBase64[${index}] must be a base64 string`);
	}
	return inputsBase64;
}
