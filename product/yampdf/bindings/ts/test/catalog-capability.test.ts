import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect, YamPdfBindingError } from '../src/index.ts';

test.skipIf(process.platform === 'win32')('inspect requires the catalog only when opted in', () => {
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-legacy-catalog-'));
	const worker = join(directory, 'legacy-worker');
	const request = join(directory, 'request.json');
	const ordinaryInspection = { pages: 1, boxesMm: [{ w: 148, h: 210 }], encrypted: false };
	const previousWorker = process.env.YAMPDF_WORKER;
	try {
		writeFileSync(worker, `#!/usr/bin/env bun
const { writeFileSync } = require('node:fs');
const parts = [];
process.stdin.on('data', (part) => parts.push(part));
process.stdin.on('end', () => {
	writeFileSync(${JSON.stringify(request)}, Buffer.concat(parts));
	const payload = Buffer.from(${JSON.stringify(JSON.stringify(ordinaryInspection))});
	const header = Buffer.from(JSON.stringify({ ok: true, kind: 'json', payloadLength: payload.length }));
	const length = Buffer.alloc(4);
	length.writeUInt32BE(header.length);
	process.stdout.write(Buffer.concat([length, header, payload]));
});
`, { mode: 0o755 });
		process.env.YAMPDF_WORKER = worker;

		let diagnostic: string | undefined;
		try {
			inspect('legacy.pdf', { includeCatalog: true });
		} catch (error) {
			if (!(error instanceof YamPdfBindingError)) throw error;
			diagnostic = error.diagnostic.code;
		}
		expect(diagnostic).toBe('UNSUPPORTED_CAPABILITY');
		expect(JSON.parse(readFileSync(request, 'utf8')).includeCatalog).toBe(true);
		expect(inspect('legacy.pdf')).toEqual(ordinaryInspection);
		expect(JSON.parse(readFileSync(request, 'utf8')).includeCatalog).toBeUndefined();
	} finally {
		if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
		else process.env.YAMPDF_WORKER = previousWorker;
		rmSync(directory, { recursive: true, force: true });
	}
});
