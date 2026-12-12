import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { signPdf, signPdfBytes, YamPdfBindingError } from '../src/index.ts';

let directory: string;
let worker: string;
let capture: string;
let previousWorker: string | undefined;
let previousCapture: string | undefined;
let previousFailure: string | undefined;
let previousCwdCapture: string | undefined;
let cwdCapture: string;

beforeAll(() => {
	directory = mkdtempSync(join(tmpdir(), 'yampdf-signing-binding-'));
	worker = join(directory, 'fake-worker');
	capture = join(directory, 'request.json');
	cwdCapture = join(directory, 'cwd.txt');
	writeFileSync(worker, `#!/usr/bin/env bun
import { readFileSync, writeFileSync } from 'node:fs';
const input = readFileSync(0, 'utf8').trim();
writeFileSync(process.env.YAMPDF_CAPTURE!, input);
writeFileSync(process.env.YAMPDF_CWD_CAPTURE!, process.cwd());
const failed = process.env.YAMPDF_FAKE_FAILURE === '1';
const payload = failed ? Buffer.alloc(0) : Buffer.from('%PDF-signed');
const frame = failed
  ? { ok: false, code: 'SECURITY_POLICY', operation: 'signPdf', message: 'signer alias is not authorized', payloadLength: 0 }
  : { ok: true, kind: 'pdf', payloadLength: payload.length };
const header = Buffer.from(JSON.stringify(frame));
const length = Buffer.alloc(4); length.writeUInt32BE(header.length);
process.stdout.write(Buffer.concat([length, header, payload]));
`);
	chmodSync(worker, 0o755);
	previousWorker = process.env.YAMPDF_WORKER;
	previousCapture = process.env.YAMPDF_CAPTURE;
	previousFailure = process.env.YAMPDF_FAKE_FAILURE;
	previousCwdCapture = process.env.YAMPDF_CWD_CAPTURE;
	process.env.YAMPDF_WORKER = worker;
	process.env.YAMPDF_CAPTURE = capture;
	process.env.YAMPDF_CWD_CAPTURE = cwdCapture;
});

afterAll(() => {
	for (const [key, value] of [['YAMPDF_WORKER', previousWorker], ['YAMPDF_CAPTURE', previousCapture], ['YAMPDF_FAKE_FAILURE', previousFailure], ['YAMPDF_CWD_CAPTURE', previousCwdCapture]] as const) {
		if (value === undefined) delete process.env[key]; else process.env[key] = value;
	}
	rmSync(directory, { recursive: true, force: true });
});

describe('configured PDF signing adapter', () => {
	test('path and byte entry points send only alias-based jobs and return PDF bytes', () => {
		expect(signPdf('source.pdf', 'operator', { signatureKind: 'approval', certifierAlias: 'product', outputPath: 'signed.pdf', overwrite: true }).toString()).toBe('%PDF-signed');
		const pathJob = JSON.parse(readFileSync(capture, 'utf8')) as Record<string, unknown>;
		expect(pathJob).toMatchObject({ operation: 'signPdf', inputs: ['source.pdf'], signatureKind: 'approval', signerAlias: 'operator', certifierAlias: 'product', outputPath: 'signed.pdf', overwrite: true });
		expect(Object.keys(pathJob).sort()).toEqual(['certifierAlias', 'contractVersion', 'inputs', 'operation', 'outputPath', 'overwrite', 'signatureKind', 'signerAlias'].sort());

		expect(signPdfBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46]), 'operator', { outputPath: 'signed-bytes.pdf' }).toString()).toBe('%PDF-signed');
		const byteJob = JSON.parse(readFileSync(capture, 'utf8')) as Record<string, unknown>;
		expect(byteJob).toMatchObject({ operation: 'signPdf', signatureKind: 'certification', signerAlias: 'operator', bytesBase64: Buffer.from('%PDF').toString('base64'), outputPath: 'signed-bytes.pdf', overwrite: false });
		expect(readFileSync(cwdCapture, 'utf8')).toBe(process.cwd());
		expect(Object.keys(byteJob).some((key) => /private|config|command/iu.test(key))).toBe(false);
	});

	test('worker authorization diagnostics retain the shared code and operation', () => {
		process.env.YAMPDF_FAKE_FAILURE = '1';
		try {
			expect(() => signPdf('source.pdf', 'missing')).toThrow(YamPdfBindingError);
			try { signPdf('source.pdf', 'missing'); } catch (error) {
				expect((error as YamPdfBindingError).diagnostic).toEqual({ code: 'SECURITY_POLICY', operation: 'signPdf', message: 'signer alias is not authorized' });
			}
		} finally { delete process.env.YAMPDF_FAKE_FAILURE; }
	});
});
