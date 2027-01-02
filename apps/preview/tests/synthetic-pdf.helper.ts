import { readFileSync } from 'node:fs';

/** Minimal real PDF with one visible mark and an exact page box for Preview tests. */
export function onePagePdf(width: number): string {
	return markedPagesPdf(width, 1);
}

/** Minimal PDF with a painted marker on each equally sized page. */
export function markedPagesPdf(width: number, pageCount: number): string {
	let pdf = '%PDF-1.4\n';
	const offsets: number[] = [];
	const content = '0 0 1 rg 10 10 120 100 re f';
	const pageIds = Array.from({ length: pageCount }, (_, index) => index + 3);
	const contentId = pageCount + 3;
	const objects = [
		'<< /Type /Catalog /Pages 2 0 R >>',
		`<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>`,
		...pageIds.map(() => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} 792] /Contents ${contentId} 0 R >>`),
		`<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
	];
	for (const [index, object] of objects.entries()) {
		offsets.push(pdf.length);
		pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
	}
	const xref = pdf.length;
	const size = objects.length + 1;
	pdf += `xref\n0 ${size}\n0000000000 65535 f \n`;
	for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
	pdf += `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
	return Buffer.from(pdf).toString('base64');
}

/** Synthetic one-page PDF encrypted with Ghostscript for server refusal tests. */
export function encryptedOnePagePdf(): string {
	return readFileSync(new URL('./fixtures/encrypted-one-page.pdf', import.meta.url)).toString('base64');
}
