import type { BenchmarkWorkload } from './workload.registry.ts';

export function mergeFixturePage(index: number) {
	return {
		box: [0, 0, 100 + index * 7, 150 + index * 11] as const,
		marker: `YAMPDF_BENCH_PAGE_${String(index + 1).padStart(2, '0')}`,
	};
}

export function expectedPageBoxes(workload: BenchmarkWorkload): number[][] {
	return Array.from({ length: workload.corpus.sourceCount }, (_, index) => [...mergeFixturePage(index).box]);
}

export function parseQpdfPageEvidence(jsonText: string): { boxes: number[][]; markers: string[] } {
	const parsed: unknown = JSON.parse(jsonText);
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('qpdf JSON root is invalid');
	const root = parsed as { pages?: unknown; qpdf?: unknown };
	if (!Array.isArray(root.pages) || !Array.isArray(root.qpdf) || !root.qpdf[1] || typeof root.qpdf[1] !== 'object') {
		throw new Error('qpdf JSON does not contain page and object evidence');
	}
	const objectTable = root.qpdf[1] as Record<string, unknown>;
	const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
	const resolveObject = (value: unknown): Record<string, unknown> | null => {
		if (typeof value !== 'string' || !/^\d+\s+\d+\s+R$/u.test(value)) return record(value);
		const entry = record(objectTable[`obj:${value}`]);
		return entry ? record(entry.value) : null;
	};
	const readStream = (reference: string, inheritedResources: unknown, visited: Set<string>): string => {
		if (visited.has(reference)) return '';
		visited.add(reference);
		const object = record(objectTable[`obj:${reference}`]);
		const stream = record(object?.stream);
		const data = stream?.data;
		if (!stream || typeof data !== 'string') throw new Error(`qpdf content stream ${reference} is missing or not inline-decoded`);
		const content = Buffer.from(data, 'base64').toString('ascii');
		const streamDict = record(stream.dict);
		const resources = resolveObject(streamDict?.['/Resources'] ?? inheritedResources);
		const xObjects = resolveObject(resources?.['/XObject']);
		if (!xObjects) return content;
		const nested: string[] = [];
		for (const match of content.matchAll(/\/([A-Za-z0-9._-]+)\s+Do\b/gu)) {
			const referenceValue = xObjects[`/${match[1]}`];
			if (typeof referenceValue !== 'string' || !/^\d+\s+\d+\s+R$/u.test(referenceValue)) continue;
			const xObject = record(objectTable[`obj:${referenceValue}`]);
			const xObjectStream = record(xObject?.stream);
			const xObjectDict = record(xObjectStream?.dict);
			if (xObjectDict?.['/Subtype'] === '/Image') continue;
			nested.push(readStream(referenceValue, xObjectDict?.['/Resources'] ?? resources, visited));
		}
		return [content, ...nested].join('\n');
	};
	const boxes: number[][] = [];
	const markers: string[] = [];
	for (const [index, rawPage] of root.pages.entries()) {
		if (!rawPage || typeof rawPage !== 'object' || Array.isArray(rawPage)) throw new Error(`qpdf page ${index + 1} is invalid`);
		const page = rawPage as { object?: unknown };
		if (typeof page.object !== 'string') throw new Error(`qpdf page ${index + 1} lacks an object reference`);
		const pageObject = record(objectTable[`obj:${page.object}`]);
		const value = record(pageObject?.value);
		const box = value?.['/MediaBox'];
		if (!Array.isArray(box) || box.length !== 4 || box.some((part) => typeof part !== 'number' || !Number.isFinite(part))) {
			throw new Error(`qpdf page ${index + 1} has no concrete media box`);
		}
		boxes.push(box as number[]);
		const rawContents = value?.['/Contents'];
		const references = typeof rawContents === 'string' ? [rawContents]
			: Array.isArray(rawContents) && rawContents.every((part) => typeof part === 'string') ? rawContents as string[] : [];
		const resources = value?.['/Resources'];
		const decoded = references.map((reference) => readStream(reference, resources, new Set<string>())).join('\n');
		const marker = decoded.match(/YAMPDF_BENCH_PAGE_[0-9]{2,}\b/u)?.[0];
		if (!marker) throw new Error(`qpdf page ${index + 1} has no expected text marker`);
		markers.push(marker);
	}
	return { boxes, markers };
}

export function verifyMergeEvidence(jsonText: string, extractedText: string, workload: BenchmarkWorkload) {
	const actual = parseQpdfPageEvidence(jsonText);
	const expected = {
		boxes: expectedPageBoxes(workload),
		markers: Array.from({ length: workload.corpus.sourceCount }, (_, index) => mergeFixturePage(index).marker),
	};
	// Poppler separates pages with a form feed. Keep blank pages and reject duplicate labels.
	const pages = extractedText.replace(/\f$/u, '').split('\f').map((page) => page.trim());
	const readable = pages.length === expected.markers.length && pages.every((text, index) => text === expected.markers[index]);
	const passed = readable && JSON.stringify(actual) === JSON.stringify(expected);
	return { passed, actual, expected, pages, ...(passed ? {} : { reason: readable
		? 'Independent qpdf page geometry, order, or text evidence differs from the declared fixture.'
		: 'Poppler did not extract exactly one complete, ordered marker per page.' }) };
}
