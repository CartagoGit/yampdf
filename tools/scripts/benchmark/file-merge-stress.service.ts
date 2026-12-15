import { createHash } from 'node:crypto';
import { mkdir, open, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { BENCHMARK_WORKLOADS, type BenchmarkWorkload } from '../../../libs/benchmark-contract/workload.registry.ts';
import { syntheticPdf } from './benchmark.service.ts';

const BUCKET_SIZE = 1_000;
const ORACLES = ['page-geometry', 'page-order', 'text', 'links', 'forms'];
const BOXES = [
	{ media: [0, 0, 240, 120], crop: [6, 8, 226, 110], rotation: 90 },
	{ media: [0, 0, 180, 160], crop: [8, 12, 168, 145], rotation: 180 },
	{ media: [0, 0, 320, 100], crop: [10, 4, 292, 92], rotation: 270 },
	{ media: [0, 0, 210, 135], crop: [12, 6, 194, 122], rotation: 0 },
] as const;
const FORM = { name: 'label', defaultValue: 'original', font: 'F1', appearance: '/F1 0 Tf 0 g' } as const;

export const fileMergeStressWorkloads = BENCHMARK_WORKLOADS.filter(({ operation, profile }) =>
	operation === 'mergeFiles' && profile.id === 'file-batch');

export function selectFileMergeStressWorkload(id: string): BenchmarkWorkload {
	const workload = fileMergeStressWorkloads.find((entry) => entry.id === id);
	if (!workload) throw new Error(`Unknown native file stress workload: ${id}`);
	if (workload.semantics.outputPageCount !== workload.corpus.sourceCount
		|| ORACLES.length !== workload.semantics.oracles.length
		|| !workload.semantics.oracles.every((oracle) => ORACLES.includes(oracle))) {
		throw new Error(`Unsupported verification for native file stress workload: ${id}`);
	}
	return workload;
}

export function fileStressPageExpectation(workload: BenchmarkWorkload, index: number) {
	if (!Number.isSafeInteger(index) || index < 0 || index >= workload.corpus.sourceCount) {
		throw new RangeError('File stress source index is out of range.');
	}
	const sourceIndex = workload.corpus.uniqueSources ? index : 0;
	const label = `${workload.corpus.seed}-${String(sourceIndex + 1).padStart(6, '0')}`;
	return {
		pageNumber: index + 1,
		marker: `YAMPDF-${label}`,
		...BOXES[sourceIndex % BOXES.length]!,
		field: {
			...FORM,
			name: `source-${index + 1}-${FORM.name}`,
			value: `VALUE-${label}`,
		},
	};
}

function pdfStream(content: string, attributes = ''): string {
	return `<< ${attributes}/Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`;
}

export function fileStressPdfFixture(workload: BenchmarkWorkload, index: number): Uint8Array {
	const { marker, media, crop, rotation, field } = fileStressPageExpectation(workload, index);
	const resources = `<< /Font << /${field.font} 4 0 R >> >>`;
	return syntheticPdf([
		`<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [7 0 R] /DA (${field.appearance}) /DR ${resources} >> >>`,
		'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
		`<< /Type /Page /Parent 2 0 R /MediaBox [${media.join(' ')}] /CropBox [${crop.join(' ')}] /Rotate ${rotation} /Resources ${resources} /Contents 5 0 R /Annots [6 0 R 8 0 R] >>`,
		'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
		pdfStream(`BT /${field.font} 9 Tf 16 24 Td (${marker}) Tj ET\n`),
		'<< /Type /Annot /Subtype /Link /Rect [16 20 154 36] /Dest [3 0 R /Fit] >>',
		`<< /FT /Tx /T (${FORM.name}) /V (${field.value}) /DV (${field.defaultValue}) /Ff 0 /Kids [8 0 R] >>`,
		'<< /Type /Annot /Subtype /Widget /Rect [16 40 158 63] /Parent 7 0 R /P 3 0 R /F 4 /AP << /N 9 0 R >> >>',
		pdfStream(`q BT /${field.font} 9 Tf 3 6 Td (${field.value}) Tj ET Q\n`, `/Type /XObject /Subtype /Form /BBox [0 0 142 23] /Resources ${resources} `),
	]);
}

export async function materializeFileStressCorpus(
	directory: string, workload: BenchmarkWorkload, expectedCorpusSha256?: string,
) {
	const input = join(directory, 'input');
	const expectationPath = join(directory, 'expectations.jsonl');
	await mkdir(input);
	const ordered = createHash('sha256');
	const length = Buffer.alloc(4);
	const pathRoot = '/input';
	const filePaths: string[] = [];
	const distinct = workload.corpus.uniqueSources;
	const repeated = distinct ? undefined : fileStressPdfFixture(workload, 0);
	let physicalBytes = 0;
	let logicalBytes = 0;
	const expectations = await open(expectationPath, 'ax');
	try {
		for (let index = 0; index < workload.corpus.sourceCount; index += 1) {
			const bytes = repeated ?? fileStressPdfFixture(workload, index);
			length.writeUInt32BE(bytes.byteLength);
			ordered.update(length);
			ordered.update(bytes);
			logicalBytes += bytes.byteLength;
			const physicalIndex = distinct ? index : 0;
			const bucket = String(Math.floor(physicalIndex / BUCKET_SIZE)).padStart(3, '0');
			const name = `${String(physicalIndex + 1).padStart(6, '0')}.pdf`;
			if (distinct || index === 0) {
				if (index % BUCKET_SIZE === 0) await mkdir(join(input, bucket));
				await writeFile(join(input, bucket, name), bytes, { flag: 'wx' });
				physicalBytes += bytes.byteLength;
			}
			filePaths.push(`${pathRoot}/${bucket}/${name}`);
			await expectations.appendFile(`${JSON.stringify(fileStressPageExpectation(workload, index))}\n`);
		}
	} finally {
		await expectations.close();
	}
	const corpusSha256 = ordered.digest('hex');
	if (expectedCorpusSha256 !== undefined && expectedCorpusSha256 !== corpusSha256) {
		throw new Error(`Ordered file stress corpus SHA-256 disagrees with the requested digest: ${corpusSha256}`);
	}
	const manifest = {
		fixtureVersion: 1,
		...workloadIdentity(workload),
		sourceCount: filePaths.length,
		physicalFileCount: distinct ? filePaths.length : 1,
		corpusSha256,
		digestFormat: 'ordered big-endian uint32 byte length followed by each PDF',
		logicalBytes,
		physicalBytes,
	};
	return { input, filePaths, expectationPath, manifest };
}
