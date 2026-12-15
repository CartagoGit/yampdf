import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NativeError, nativeExecutePdfAsync, nativeInspect, nativeInspectAsync, nativeWorkerTimeoutMs } from '../../../../libs/native/native.helper.ts';
import type { SdkExecutionObservation } from '../domain/document-publication.model.ts';

const cache = join(import.meta.dir, '../../../../.cache/yampdf');
const inspectionPrefix = join(cache, 'preview-inspect-');

/** Use the native inspector with a file owned by this request. */
export function inspectPreviewPdf(pdf: Uint8Array): ReturnType<typeof nativeInspect> {
	mkdirSync(cache, { recursive: true });
	const dir = mkdtempSync(inspectionPrefix);
	try {
		const path = join(dir, 'session.pdf');
		writeFileSync(path, pdf);
		return nativeInspect(path);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

/** Own the renderer's files and share one deadline through native inspection. */
export async function renderPreviewPdf(
	job: Record<string, unknown>,
	requestSignal: AbortSignal,
	includeImageEvidence: boolean,
	renderWithSdk?: (signal: AbortSignal) => Promise<{ pdf: Buffer; execution: SdkExecutionObservation }>,
) {
	const started = performance.now();
	const timeoutMs = nativeWorkerTimeoutMs();
	const deadline = AbortSignal.timeout(timeoutMs);
	const signal = AbortSignal.any([requestSignal, deadline]);
	await mkdir(cache, { recursive: true });
	const dir = await mkdtemp(join(cache, 'preview-final-'));
	try {
		const rendered = renderWithSdk
			? { ...await renderWithSdk(signal), imageEvidence: null }
			: { ...await nativeExecutePdfAsync(job, { signal, includeImageEvidence, scratchDirectory: dir }), execution: undefined };
		const renderDurationMs = Math.max(0, Math.round(performance.now() - started));
		const path = join(dir, 'session.pdf');
		await writeFile(path, rendered.pdf, { signal });
		const info = await nativeInspectAsync(path, signal);
		signal.throwIfAborted();
		return { ...rendered, info, renderDurationMs };
	} catch (error) {
		if (!requestSignal.aborted && deadline.aborted) {
			throw new NativeError({ ok: false, code: 'RUNTIME_TIMEOUT', operation: 'render', message: `final render exceeded ${timeoutMs} ms` });
		}
		throw error;
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}
