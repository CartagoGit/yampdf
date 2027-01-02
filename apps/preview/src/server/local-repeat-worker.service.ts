import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { callWorkerAsync } from '../../../../product/yampdf/bindings/ts/src/client.service.ts';
import jobSchema from '../../../../product/yampdf/core/contract/job.schema.json';
import type { RepeatedPageGeometry, SourcePageBoxRun } from '../domain/document-publication.model.ts';

import { localPdfPublication, removeOwnedDirectory, reportOwnedPublicationCleanup, type LocalPdfPublication } from './local-pdf-publication.service.ts';

export type LargeRepeatGeometry = RepeatedPageGeometry;

export interface LocalRepeatPublication extends LocalPdfPublication {
	readonly geometry: LargeRepeatGeometry;
}

type Receipt = {
	path?: unknown;
	copies?: unknown;
	pages?: unknown;
	byteLength?: unknown;
	sourceBoxesMm?: unknown;
	sourceBoxesComplete?: unknown;
};

const MAX_SOURCE_BOX_RUNS = jobSchema['x-yampdf-file-repeat-limits'].sourceBoxRuns;

function invalid(message: string): Error {
	return new Error(`[INVALID_INPUT] repeat: ${message}`);
}

function isSafeInteger(value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value);
}

export function sourceBoxMetadata(
	value: unknown,
	completeValue: unknown,
	sourcePageCount: number,
): Pick<LargeRepeatGeometry, 'sourceBoxesMm' | 'sourceBoxesComplete'> {
	if (!Array.isArray(value) || value.length > MAX_SOURCE_BOX_RUNS) return { sourceBoxesComplete: false };
	if (completeValue !== undefined && typeof completeValue !== 'boolean') return { sourceBoxesComplete: false };
	const runs: SourcePageBoxRun[] = [];
	let pages = 0;
	for (const item of value) {
		if (!item || typeof item !== 'object' || Array.isArray(item)) return { sourceBoxesComplete: false };
		const run = item as Record<string, unknown>;
		if (typeof run.width !== 'number' || !Number.isFinite(run.width) || run.width <= 0
			|| typeof run.height !== 'number' || !Number.isFinite(run.height) || run.height <= 0
			|| !isSafeInteger(run.pages) || run.pages < 1
			|| run.pages > sourcePageCount - pages) return { sourceBoxesComplete: false };
		pages += run.pages;
		runs.push(Object.freeze({ w: run.width, h: run.height, pages: run.pages }));
	}
	const complete = completeValue === true && pages === sourcePageCount;
	if (completeValue === true && !complete) return { sourceBoxesComplete: false };
	return {
		sourceBoxesMm: Object.freeze(runs),
		sourceBoxesComplete: complete,
	};
}

/** Execute an explicit large repeat into a private, worker-owned file. */
export async function renderLocalRepeatToFile(
	job: Record<string, unknown>,
	signal: AbortSignal,
	options: { readonly scratchRoot?: string; readonly timeoutMs?: number } = {},
): Promise<LocalRepeatPublication> {
	const repeat = job.repeat;
	if (!repeat || typeof repeat !== 'object' || Array.isArray(repeat)) throw invalid('repeat is required');
	const copies = (repeat as Record<string, unknown>).count;
	if ((repeat as Record<string, unknown>).allowLargeOutput !== true || !isSafeInteger(copies) || copies < 1) {
		throw invalid('large output requires a positive repeat count and explicit opt-in');
	}
	if (Object.hasOwn(job, 'outputPath')) throw invalid('caller-supplied outputPath is not allowed');
	const root = resolve(options.scratchRoot ?? tmpdir());
	await mkdir(root, { recursive: true });
	const directory = await mkdtemp(join(root, 'yampdf-preview-repeat-'));
	const path = join(directory, 'publication.pdf');
	try {
		const request = { ...job, contractVersion: 0, operation: 'repeat', outputPath: path, overwrite: false };
		const frames = await callWorkerAsync([request], { signal, timeoutMs: options.timeoutMs, linuxOwnedProcessGroup: true }, 1, '.');
		if (frames.length !== 1 || !frames[0] || Buffer.isBuffer(frames[0]) || typeof frames[0] !== 'object') throw invalid('worker returned an invalid receipt');
		const receipt = frames[0] as Receipt;
		if (receipt.copies !== copies || !isSafeInteger(receipt.pages) || receipt.pages < copies || receipt.pages % copies !== 0) throw invalid('worker returned invalid repeat geometry');
		const sourcePageCount = receipt.pages / copies;
		const sourceBoxes = sourceBoxMetadata(receipt.sourceBoxesMm, receipt.sourceBoxesComplete, sourcePageCount);
		const publication = await localPdfPublication(directory, path, receipt, signal, invalid);
		return {
			...publication,
			geometry: Object.freeze({ copyCount: copies, sourcePageCount, totalPageCount: receipt.pages, order: 'sequential', ...sourceBoxes }),
		};
	} catch (error) {
		await removeOwnedDirectory(directory).catch(reportOwnedPublicationCleanup);
		throw error;
	}
}
