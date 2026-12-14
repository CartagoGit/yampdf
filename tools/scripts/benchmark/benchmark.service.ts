import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { BENCHMARK_WORKLOADS, type BenchmarkWorkload } from '../../../libs/benchmark-contract/workload.registry.ts';
import { evidenceDigest, workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';

export const smokeWorkloads = BENCHMARK_WORKLOADS.filter(({ id }) => id === 'merge-10-ordered-file' || id === 'merge-10-ordered-memory');
if (smokeWorkloads.length !== 2) throw new Error('The benchmark contract is missing a bounded merge smoke workload');
export const smokeWorkload = smokeWorkloads.find(({ id }) => id === 'merge-10-ordered-file')!;
export function selectWorkload(id: string): BenchmarkWorkload {
	const workload = smokeWorkloads.find((entry) => entry.id === id);
	if (!workload) throw new Error(`Unknown smoke workload: ${id}`);
	return workload;
}

export function pdfPageFixture(pageIndex: number): Uint8Array {
	if (!Number.isSafeInteger(pageIndex) || pageIndex < 0 || pageIndex >= smokeWorkload.corpus.sourceCount) {
		throw new RangeError('PDF fixture page index is outside the declared workload');
	}
	const pageNumber = String(pageIndex + 1).padStart(2, '0');
	const width = 100 + pageIndex * 7;
	const height = 150 + pageIndex * 11;
	const marker = `YAMPDF_BENCH_PAGE_${pageNumber}`;
	const stream = `BT /F1 12 Tf 12 100 Td (${marker}) Tj ET\n`;
	const objects = [
		'<< /Type /Catalog /Pages 2 0 R >>',
		'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
		`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
		'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
		`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
	];
	const chunks = ['%PDF-1.4\n'];
	const offsets = [0];
	for (const [index, body] of objects.entries()) {
		offsets.push(Buffer.byteLength(chunks.join('')));
		chunks.push(`${index + 1} 0 obj\n${body}\nendobj\n`);
	}
	const xrefOffset = Buffer.byteLength(chunks.join(''));
	chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
	for (const offset of offsets.slice(1)) chunks.push(`${String(offset).padStart(10, '0')} 00000 n \n`);
	chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
	return Buffer.from(chunks.join(''), 'ascii');
}

export function expectedPageBoxes(workload: BenchmarkWorkload = smokeWorkload): number[][] {
	return Array.from({ length: workload.corpus.sourceCount }, (_, index) => [0, 0, 100 + index * 7, 150 + index * 11]);
}

export function parseQpdfPageEvidence(jsonText: string): { boxes: number[][]; markers: string[] } {
	const parsed: unknown = JSON.parse(jsonText);
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('qpdf JSON root is invalid');
	const root = parsed as { pages?: unknown; qpdf?: unknown };
	if (!Array.isArray(root.pages) || !Array.isArray(root.qpdf) || !root.qpdf[1] || typeof root.qpdf[1] !== 'object') {
		throw new Error('qpdf JSON does not contain page and object evidence');
	}
	const objectTable = root.qpdf[1] as Record<string, unknown>;
	const boxes: number[][] = [];
	const markers: string[] = [];
	for (const [index, rawPage] of root.pages.entries()) {
		if (!rawPage || typeof rawPage !== 'object' || Array.isArray(rawPage)) throw new Error(`qpdf page ${index + 1} is invalid`);
		const page = rawPage as { object?: unknown };
		if (typeof page.object !== 'string') throw new Error(`qpdf page ${index + 1} lacks an object reference`);
		const entry = objectTable[`obj:${page.object}`];
		if (!entry || typeof entry !== 'object' || !('value' in entry)) throw new Error(`qpdf page object ${page.object} is missing`);
		const value = (entry as { value?: Record<string, unknown> }).value;
		const box = value?.['/MediaBox'];
		if (!Array.isArray(box) || box.length !== 4 || box.some((part) => typeof part !== 'number' || !Number.isFinite(part))) {
			throw new Error(`qpdf page ${index + 1} has no concrete media box`);
		}
		boxes.push(box as number[]);
		const rawContents = value?.['/Contents'];
		const references = typeof rawContents === 'string' ? [rawContents]
			: Array.isArray(rawContents) && rawContents.every((part) => typeof part === 'string') ? rawContents as string[] : [];
		const decoded = references.map((reference) => {
			const stream = objectTable[`obj:${reference}`];
			if (!stream || typeof stream !== 'object' || !('stream' in stream)) throw new Error(`qpdf content stream ${reference} is missing`);
			const data = (stream as { stream?: { data?: unknown } }).stream?.data;
			if (typeof data !== 'string') throw new Error(`qpdf content stream ${reference} is not inline-decoded`);
			return Buffer.from(data, 'base64').toString('ascii');
		}).join('\n');
		const marker = decoded.match(/YAMPDF_BENCH_PAGE_[0-9]{2}/u)?.[0];
		if (!marker) throw new Error(`qpdf page ${index + 1} has no expected text marker`);
		markers.push(marker);
	}
	return { boxes, markers };
}

export function verifyOutputEvidence(jsonText: string, workload: BenchmarkWorkload = smokeWorkload): { passed: boolean; actual: { boxes: number[][]; markers: string[] }; expected: { boxes: number[][]; markers: string[] }; reason?: string } {
	const actual = parseQpdfPageEvidence(jsonText);
	const expected = {
		boxes: expectedPageBoxes(workload),
		markers: Array.from({ length: workload.corpus.sourceCount }, (_, index) => `YAMPDF_BENCH_PAGE_${String(index + 1).padStart(2, '0')}`),
	};
	const passed = JSON.stringify(actual) === JSON.stringify(expected);
	return { passed, actual, expected, ...(passed ? {} : { reason: 'Independent qpdf page geometry, order, or text evidence differs from the declared fixture.' }) };
}

export interface BenchmarkInputManifest {
	workloadId: string;
	workloadVersion: number;
	seed: number;
	inputMode: 'file' | 'memory';
	sourcePaths?: string[];
	sourcesBase64?: string[];
	sourceDigests: string[];
}

export async function writeInputs(directory: string, workload: BenchmarkWorkload = smokeWorkload): Promise<{ paths: string[]; digest: string; manifest: BenchmarkInputManifest }> {
	const paths: string[] = [];
	const sourceDigests: string[] = [];
	const sourcesBase64: string[] = [];
	for (let index = 0; index < workload.corpus.sourceCount; index += 1) {
		const bytes = pdfPageFixture(index);
		if (workload.profile.input === 'file') {
			const path = `${directory}/source-${String(index + 1).padStart(2, '0')}.pdf`;
			await writeFile(path, bytes, { flag: 'wx' });
			paths.push(path);
		} else {
			sourcesBase64.push(Buffer.from(bytes).toString('base64'));
		}
		sourceDigests.push(createHash('sha256').update(bytes).digest('hex'));
	}
	const identity = workloadIdentity(workload);
	const manifest: BenchmarkInputManifest = {
		workloadId: workload.id, workloadVersion: workload.version, seed: workload.corpus.seed,
		inputMode: workload.profile.input,
		...(workload.profile.input === 'file' && { sourcePaths: paths.map((_, index) => `/input/source-${String(index + 1).padStart(2, '0')}.pdf`) }),
		...(workload.profile.input === 'memory' && { sourcesBase64 }),
		sourceDigests,
	};
	return { paths, digest: evidenceDigest({ identity, profile: workload.profile, semantics: workload.semantics, sourceDigests }), manifest };
}

export function sha256(bytes: Uint8Array): string {
	return createHash('sha256').update(bytes).digest('hex');
}
