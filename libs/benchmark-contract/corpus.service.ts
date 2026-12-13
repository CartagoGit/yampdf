import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { productPaths } from '../native/product-path.helper.ts';
import { BENCHMARK_SCHEMA_VERSION } from './workload.model.ts';
import type { BenchmarkWorkload, CorpusReceipt, FixtureRecipe, PageShape } from './workload.model.ts';

type PdfRecipe = Extract<FixtureRecipe, { readonly kind: 'pdf' }>;

export interface CorpusMember {
	readonly name: string;
	readonly bytes: Uint8Array;
}

const shapes = [
	{ widthPt: 595, heightPt: 842, rotation: 0, cropInsetPt: 0 },
	{ widthPt: 612, heightPt: 792, rotation: 90, cropInsetPt: 12 },
	{ widthPt: 288, heightPt: 144, rotation: 180, cropInsetPt: 6 },
	{ widthPt: 420, heightPt: 595, rotation: 270, cropInsetPt: 9 },
] as const satisfies readonly PageShape[];

function pdfOrdinal(recipe: PdfRecipe, index: number): number {
	return recipe.distribution === 'repeated' ? 0 : index;
}

function pageShape(recipe: PdfRecipe, ordinal: number, page: number): PageShape {
	const colorSeed = (recipe.seed >>> 0) % shapes.length;
	return shapes[recipe.variant === 'plain' ? 0 : (colorSeed + ordinal % shapes.length + page) % shapes.length]!;
}

function serializeAsciiPdf(objects: readonly string[]): Uint8Array {
	let pdf = '%PDF-1.4\n';
	const offsets = ['0000000000 65535 f \n'];
	for (const [index, object] of objects.entries()) {
		offsets.push(`${String(pdf.length).padStart(10, '0')} 00000 n \n`);
		pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
	}
	const xref = pdf.length;
	pdf += `xref\n0 ${offsets.length}\n${offsets.join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
	return Buffer.from(pdf, 'ascii');
}

function fixturePdf(recipe: PdfRecipe, index: number): Uint8Array {
	const ordinal = pdfOrdinal(recipe, index);
	const objects = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
	const add = (value: string) => objects.push(value);
	const pages = Array.from({ length: recipe.pagesPerDocument }, () => add(''));
	const fields: number[] = [];
	for (const [position, pageId] of pages.entries()) {
		const { widthPt, heightPt, rotation, cropInsetPt } = pageShape(recipe, ordinal, position);
		const mark = `Seed ${recipe.seed >>> 0} document ${ordinal + 1} page ${position + 1}`;
		const ink = ((ordinal + position) % 8) / 8;
		const content = `0 ${ink} 0.6 rg 24 48 120 18 re f\nBT /F1 11 Tf 24 90 Td (${mark}) Tj ET\n`;
		const contentId = add(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
		const annotations: number[] = [];
		if (recipe.variant === 'mixed' && (ordinal + position) % 4 === 1) {
			const destination = pages[(position + 1) % pages.length]!;
			annotations.push(add(`<< /Type /Annot /Subtype /Link /Rect [20 72 160 89] /Border [0 0 0] /Dest [${destination} 0 R /Fit] >>`));
		}
		if (recipe.variant === 'mixed' && (ordinal + position) % 4 === 2) {
			const formId = add(`<< /Type /Annot /Subtype /Widget /FT /Tx /T (doc-${ordinal + 1}-page-${position + 1}) /V (Synthetic) /Rect [24 26 148 43] /P ${pageId} 0 R /DA (/F1 10 Tf 0 g) /F 4 >>`);
			fields.push(formId);
			annotations.push(formId);
		}
		const crop = cropInsetPt ? ` /CropBox [${cropInsetPt} ${cropInsetPt} ${widthPt - cropInsetPt} ${heightPt - cropInsetPt}]` : '';
		const annots = annotations.length ? ` /Annots [${annotations.map((id) => `${id} 0 R`).join(' ')}]` : '';
		objects[pageId - 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}]${crop} /Rotate ${rotation} /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R${annots} >>`;
	}
	const acroForm = fields.length ? ` /AcroForm << /Fields [${fields.map((id) => `${id} 0 R`).join(' ')}] /DR << /Font << /F1 3 0 R >> >> /DA (/F1 10 Tf 0 g) /NeedAppearances true >>` : '';
	objects[0] = `<< /Type /Catalog /Pages 2 0 R${acroForm} >>`;
	objects[1] = `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((id) => `${id} 0 R`).join(' ')}] >>`;
	return serializeAsciiPdf(objects);
}

export function* generatePdfCorpus(recipe: PdfRecipe): Generator<CorpusMember> {
	if (!Number.isSafeInteger(recipe.documents) || recipe.documents < 1
		|| !Number.isSafeInteger(recipe.pagesPerDocument) || recipe.pagesPerDocument < 1
		|| !Number.isSafeInteger(recipe.seed) || recipe.seed < 0 || recipe.seed > 0xffffffff) {
		throw new RangeError('PDF fixture requires a 32-bit seed and positive integer document and page counts');
	}
	const width = String(recipe.documents).length;
	const repeated = recipe.distribution === 'repeated' ? fixturePdf(recipe, 0) : undefined;
	for (let index = 0; index < recipe.documents; index++) {
		yield { name: `document-${String(index + 1).padStart(width, '0')}.pdf`, bytes: repeated ? Uint8Array.from(repeated) : fixturePdf(recipe, index) };
	}
}

export async function* fixtureMembers(root: string, fixture: FixtureRecipe): AsyncGenerator<CorpusMember> {
	if (fixture.kind === 'pdf') {
		yield* generatePdfCorpus(fixture);
		return;
	}
	if (fixture.kind === 'derived') throw new Error(`Load the verified output of ${fixture.fromWorkload} explicitly`);
	const directory = fixture.kind === 'html'
		? join(root, 'fixtures/benchmarks')
		: join(productPaths(root).core, 'tests/fixtures/signatures');
	for (const name of fixture.assets) {
		if (!/^[a-z0-9][a-z0-9.-]+$/u.test(name)) throw new Error(`Invalid fixture asset name: ${name}`);
		yield { name, bytes: await readFile(join(directory, name)) };
	}
}

/** Digest ordered (ordinal, name, size, member digest) records, with bounded memory. */
export async function describeCorpus(workload: BenchmarkWorkload, source: Iterable<CorpusMember> | AsyncIterable<CorpusMember>): Promise<CorpusReceipt> {
	const hash = createHash('sha256').update('yampdf-benchmark-corpus-v1\n');
	let members = 0;
	let bytes = 0;
	for await (const member of source) {
		const content = createHash('sha256').update(member.bytes).digest('hex');
		hash.update(`${JSON.stringify([members, member.name, member.bytes.byteLength, content])}\n`);
		members++;
		bytes += member.bytes.byteLength;
	}
	const recipe = workload.fixture;
	const expected = recipe.kind === 'pdf' ? recipe.documents : recipe.kind === 'derived' ? 1 : recipe.assets.length;
	if (members !== expected || !members) throw new Error(`Expected ${expected} members for ${workload.id}, got ${members}`);
	return { schemaVersion: BENCHMARK_SCHEMA_VERSION, workloadId: workload.id, workloadRevision: workload.revision, fixture: recipe, members, bytes, sha256: hash.digest('hex') };
}
