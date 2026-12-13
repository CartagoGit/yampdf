import type { ImageOptimizationPolicy } from './image-optimization.model.ts';
import type { SdkLanguage } from './sdk-examples.ui.ts';
import { projectionCallbackContract, type ProjectionCallbackRuntime } from '../domain/projection-callback.contract.ts';
import type { SelectedStyleSource } from '../domain/selected-style.model.ts';
import { pageSizeForItem, type PageSize } from './page-size.ui.ts';

export type ProjectionRuntime = ProjectionCallbackRuntime;

export interface ProjectionStyle {
	type: string;
	content?: string;
	file?: string;
}

export interface ProjectionDocument {
	html?: string;
	htmlFile?: string;
	baseDir?: string;
	styles?: ProjectionStyle[];
	size?: string | [string, string];
	margin?: string;
	js?: boolean;
	network?: boolean;
	waitForNetwork?: boolean;
	imageOptimization?: ImageOptimizationPolicy;
}

export interface ProjectionBaseDocument {
	html?: string;
	styles?: ProjectionStyle[];
	size?: string | [string, string];
	imageOptimization?: ImageOptimizationPolicy;
}

export interface RenderBatchJob {
	contractVersion: 0;
	operation: 'renderBatch';
	documents: Array<ProjectionDocument & { contractVersion: 0; operation: 'render' }>;
	repeatOrder?: 'sequential' | 'interleaved';
}

export type ProjectionValidation =
	| { ok: true; data: unknown[] }
	| { ok: false; reason: 'invalid-data' | 'invalid-projection'; message: string };

export function projectionRuntimeForSdk(language: SdkLanguage): ProjectionRuntime {
	switch (language) {
		case 'web-ts': return 'browser-ts';
		case 'web-js': return 'browser-js';
		case 'ts': return 'server-ts';
		case 'js': return 'server-js';
		case 'php': return 'server-php';
		case 'python': return 'server-python';
		case 'c': return 'c-job';
	}
}

export function isBrowserProjection(runtime: ProjectionRuntime): runtime is 'browser-ts' | 'browser-js' {
	return runtime === 'browser-ts' || runtime === 'browser-js';
}

export function isServerProjection(runtime: ProjectionRuntime): runtime is 'server-ts' | 'server-js' | 'server-php' | 'server-python' {
	return runtime === 'server-ts' || runtime === 'server-js' || runtime === 'server-php' || runtime === 'server-python';
}

function compileProjectionCallback(runtime: 'browser-ts' | 'browser-js' | 'server-js', source: string) {
	const callback = projectionCallbackContract(runtime);
	if (!callback) throw new Error(`Projection ${runtime} has no runnable callback`);
	return new Function(...callback.argumentNames, source);
}

export function validateProjectionDraft(runtime: ProjectionRuntime, dataJson: string, source: string): ProjectionValidation {
	let parsed: unknown;
	try { parsed = JSON.parse(dataJson); }
	catch (error) { return { ok: false, reason: 'invalid-data', message: String((error as Error).message ?? error) }; }
	if (!Array.isArray(parsed)) return { ok: false, reason: 'invalid-data', message: 'Projection data must be a JSON array' };
	if (runtime === 'c-job') return { ok: true, data: parsed };
	if (!source.trim()) return { ok: false, reason: 'invalid-projection', message: 'Projection source is required' };
	if (runtime === 'browser-js' || runtime === 'server-js') {
		try {
			compileProjectionCallback(runtime, source);
		} catch (error) {
			return { ok: false, reason: 'invalid-projection', message: String((error as Error).message ?? error) };
		}
	}
	return { ok: true, data: parsed };
}

export function applyProjectionImageOptimization(
	job: RenderBatchJob,
	policy: ImageOptimizationPolicy | undefined,
): RenderBatchJob {
	if (!policy) return job;
	return { ...job, documents: job.documents.map((document) => ({ ...document, imageOptimization: { ...policy } })) };
}

function projectionBaseSize(baseDocument: ProjectionBaseDocument): PageSize {
	return pageSizeForItem('A4', { size: baseDocument.size });
}

function neutralJob(documents: ProjectionDocument[], repeatOrder: RenderBatchJob['repeatOrder'] = 'sequential'): RenderBatchJob {
	return {
		contractVersion: 0,
		operation: 'renderBatch',
		documents: documents.map((document) => ({ ...document, contractVersion: 0, operation: 'render' })),
		repeatOrder,
	};
}

function freezeProjectionBase<T>(value: T): T {
	if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
	Object.freeze(value);
	for (const child of Object.values(value)) freezeProjectionBase(child);
	return value;
}

export function resolveBrowserProjection(
	runtime: ProjectionRuntime,
	options: {
		data: unknown[];
		code: string;
		baseDocument: ProjectionBaseDocument;
		asset?: (reference: string) => string;
		repeatOrder?: RenderBatchJob['repeatOrder'];
	},
): RenderBatchJob {
	if (!isBrowserProjection(runtime)) throw new Error(`Projection ${runtime} is not a browser runtime`);
	const project = compileProjectionCallback(runtime, options.code) as (
		item: unknown,
		index: number,
		asset: (reference: string) => string,
		base: ProjectionBaseDocument,
	) => ProjectionDocument;
	const asset = options.asset ?? ((reference: string) => reference);
	const baseSize = projectionBaseSize(options.baseDocument);
	const documents = options.data.map((item, index) => {
		const base = freezeProjectionBase(structuredClone(options.baseDocument));
		const generated = project(structuredClone(item), index, asset, base);
		if (!generated || typeof generated !== 'object' || Array.isArray(generated)) {
			throw new Error(`Projection at item ${index} did not return a document object`);
		}
		return structuredClone({
			...base,
			...generated,
			size: pageSizeForItem(baseSize, item, index),
		});
	});
	return applyProjectionImageOptimization(neutralJob(documents, options.repeatOrder), options.baseDocument.imageOptimization);
}

function escapeHtml(value: string): string {
	return value.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');
}

export function resolveJobOnlyProjection(options: {
	data: unknown[];
	code: string;
	baseDocument: ProjectionBaseDocument;
	repeatOrder?: RenderBatchJob['repeatOrder'];
}): RenderBatchJob {
	const baseSize = projectionBaseSize(options.baseDocument);
	return neutralJob(options.data.map((item, index) => ({
		...options.baseDocument,
		html: `<pre>${escapeHtml(JSON.stringify(item, null, 2))}</pre>`,
		size: pageSizeForItem(baseSize, item, index),
	})), options.repeatOrder);
}

export interface ServerProjectionPayload {
	runtime: 'server-ts' | 'server-js' | 'server-php' | 'server-python';
	code: string;
	data: unknown[];
	assets?: Record<string, string>;
	baseDocument: ProjectionBaseDocument;
	repeatOrder?: RenderBatchJob['repeatOrder'];
	final: boolean;
	stageFinal?: boolean;
	sdkExecution?: string | null;
	selectedStyleSource?: SelectedStyleSource | null;
}

export interface ServerProjectionResponse {
	ok: true;
	job: RenderBatchJob;
	pdfBase64: string;
	final: boolean;
	revision?: number;
	stagedToken?: string;
	info?: { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean };
}

async function projectionResponse(response: Response): Promise<Record<string, unknown>> {
	let body: Record<string, unknown>;
	try { body = await response.json() as Record<string, unknown>; }
	catch (error) {
		if (error instanceof DOMException && error.name === 'AbortError') throw error;
		throw new Error(`Projection request failed with HTTP ${response.status}`);
	}
	if (!response.ok || body.ok === false) {
		const code = typeof body.code === 'string' ? body.code : `HTTP_${response.status}`;
		const message = typeof body.message === 'string' ? body.message : 'Projection request failed';
		throw new Error(`[${code}] ${message}`);
	}
	return body;
}

async function requestProjectionValidation(
	runtime: ServerProjectionPayload['runtime'] | 'browser-ts',
	code: string,
	signal?: AbortSignal,
): Promise<Record<string, unknown>> {
	const response = await fetch('/api/projection/validate', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ runtime, code }),
		signal,
	});
	return await projectionResponse(response);
}

export async function validateServerProjection(
	runtime: ServerProjectionPayload['runtime'],
	code: string,
	signal?: AbortSignal,
): Promise<void> {
	await requestProjectionValidation(runtime, code, signal);
}

let browserTypeScriptCache: Readonly<{ source: string; javascript: string }> | undefined;

export async function compileBrowserTypeScriptProjection(source: string, signal?: AbortSignal): Promise<string> {
	signal?.throwIfAborted();
	if (browserTypeScriptCache?.source === source) return browserTypeScriptCache.javascript;
	const body = await requestProjectionValidation('browser-ts', source, signal);
	signal?.throwIfAborted();
	if (body.runtime !== 'browser-ts' || typeof body.javascript !== 'string') {
		throw new Error('Invalid browser TypeScript compilation response');
	}
	compileProjectionCallback('browser-ts', body.javascript);
	browserTypeScriptCache = { source, javascript: body.javascript };
	return body.javascript;
}

export async function runServerProjection(
	payload: ServerProjectionPayload,
	signal?: AbortSignal,
): Promise<ServerProjectionResponse> {
	const response = await fetch('/api/projection', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(payload),
		signal,
	});
	return await projectionResponse(response) as unknown as ServerProjectionResponse;
}

export function decodeProjectionPdf(pdfBase64: string): ArrayBuffer {
	const binary = atob(pdfBase64);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
	return bytes.buffer;
}
