import { describe, expect, test } from 'bun:test';
import {
	decodeNativeImageEvidenceResult, NativeError, NATIVE_AUX_OUTPUT_BYTES, NATIVE_WORKER_INSPECTION_OUTPUT_BYTES,
	runNativeAuxiliary, runNativeAuxiliaryAsync,
	WINDOWS_PROCESS_EVIDENCE_SCRIPT, windowsProcessNameFilter,
} from '../../../libs/native/native.helper.ts';

function frame(header: Record<string, unknown>, payload: Buffer): Buffer {
	const encoded = Buffer.from(JSON.stringify({ ...header, payloadLength: payload.byteLength }));
	const length = Buffer.alloc(4);
	length.writeUInt32BE(encoded.byteLength);
	return Buffer.concat([length, encoded, payload]);
}

const imagePlacement = {
	placementId: 'img-000001',
	pageIndex: 2,
	source: { kind: 'inline-data', mime: 'image/png', sha256: 'a'.repeat(64), pixelSha256: 'b'.repeat(64), byteLength: 16 },
	natural: { widthPx: 720, heightPx: 480 },
	printed: { cssWidthPx: 960, cssHeightPx: 640, widthPt: 720, heightPt: 480 },
	embedded: { status: 'exact-pixels', widthPx: 720, heightPx: 480, colorComponents: 3, retainedPixelRatio: 1, psnrDb: null },
};

function imageEvidenceFramePair(value: unknown, pdf = Buffer.from('%PDF-test')): Buffer {
	return Buffer.concat([
		frame({ ok: true, kind: 'pdf' }, pdf),
		frame({ ok: true, kind: 'json' }, Buffer.from(JSON.stringify(value))),
	]);
}

function projectionWithPlacement(placement: unknown = imagePlacement) {
	return {
		schemaVersion: 1,
		documents: [{ sourceOrdinal: 1, evidence: { schemaVersion: 1, complete: true, truncated: false, omittedPlacementCount: 0, placements: [placement] } }],
	};
}

describe('native image evidence frames', () => {
	test('preserves a worker compile error frame when image evidence was requested', () => {
		const error = frame({ ok: false, code: 'COMPILE_FAILED', operation: 'styles', message: 'Undefined variable.' }, Buffer.alloc(0));
		expect(() => decodeNativeImageEvidenceResult(error)).toThrow(NativeError);
		expect(() => decodeNativeImageEvidenceResult(error)).toThrow('[COMPILE_FAILED] styles: Undefined variable.');
	});

	test('decodes an unchanged PDF frame and typed source metadata frame', () => {
		const pdf = Buffer.from('%PDF-test');
		const result = decodeNativeImageEvidenceResult(imageEvidenceFramePair(projectionWithPlacement(), pdf));
		expect(result.pdf).toEqual(pdf);
		expect(result.imageEvidence.schemaVersion).toBe(1);
		if ('documents' in result.imageEvidence) {
			expect(result.imageEvidence.documents[0]?.sourceOrdinal).toBe(1);
			expect(result.imageEvidence.documents[0]?.evidence?.placements[0]?.pageIndex).toBe(2);
		}
	});

	test('rejects URLs and unknown fields at the native frame boundary', () => {
		const url = 'https://example.invalid/synthetic-source.png';
		const omitted = { schemaVersion: 1, available: false, reason: 'metadataLimit' } as const;
		expect(decodeNativeImageEvidenceResult(imageEvidenceFramePair(omitted)).imageEvidence).toEqual(omitted);

		for (const value of [
			{ ...projectionWithPlacement(), debug: url },
			projectionWithPlacement({ ...imagePlacement, source: { ...imagePlacement.source, url } }),
			projectionWithPlacement({ ...imagePlacement, printed: { ...imagePlacement.printed, note: url } }),
			projectionWithPlacement({ ...imagePlacement, placementId: url }),
			{ ...omitted, debug: url },
		]) {
			expect(() => decodeNativeImageEvidenceResult(imageEvidenceFramePair(value))).toThrow('invalid metadata shape');
		}
	});

	test('rejects truncated or URL-bearing metadata with a stable diagnostic', () => {
		const pdf = frame({ ok: true, kind: 'pdf' }, Buffer.from('pdf'));
		const urlMetadata = Buffer.from('{"schemaVersion":1,"documents":[],"debug":"data:image/png;base64,secret"}');
		const urlFrame = frame({ ok: true, kind: 'json' }, urlMetadata);
		expect(() => decodeNativeImageEvidenceResult(Buffer.concat([pdf, urlFrame.subarray(0, urlFrame.length - 1)]))).toThrow(NativeError);
		expect(() => decodeNativeImageEvidenceResult(Buffer.concat([pdf, urlFrame]))).toThrow('invalid metadata shape');
	});
});

describe('Windows native process evidence query', () => {
	test('escapes WQL string literals before constructing the process-name filter', () => {
		expect(windowsProcessNameFilter(String.raw`worker\runner'name.exe`)).toBe(String.raw`Name = 'worker\\runner\'name.exe'`);
		expect(() => windowsProcessNameFilter('')).toThrow('non-empty process name');
	});

	test('filters Win32_Process server-side and retains only exact-path evidence properties', () => {
		expect(WINDOWS_PROCESS_EVIDENCE_SCRIPT).toContain('Get-CimInstance -ClassName Win32_Process -Filter $env:YAMPDF_SMOKE_PROCESS_FILTER -Property ProcessId,ExecutablePath');
		expect(WINDOWS_PROCESS_EVIDENCE_SCRIPT).toContain('[System.StringComparer]::OrdinalIgnoreCase.Equals($_.ExecutablePath, $expected)');
	});
});

test('native monitor returns the child payload through both request clients', async () => {
	const payload = 'native auxiliary monitor proof';
	const args = ['-e', `process.stdout.write(${JSON.stringify(payload)})`];
	const options = { timeoutMs: 5_000 };
	const sync = runNativeAuxiliary('proof.resolve', process.execPath, args, options);
	const asynchronous = await runNativeAuxiliaryAsync('proof.resolve', process.execPath, args, options);
	expect(sync.stdout.toString('utf8')).toBe(payload);
	expect(asynchronous.stdout.toString('utf8')).toBe(payload);
}, 15_000);

test('inspection capture carries page geometry beyond the generic limit and stops either oversized stream', async () => {
	const options = {
		timeoutMs: 8_000,
		outputBytes: NATIVE_WORKER_INSPECTION_OUTPUT_BYTES,
		stderrBytes: NATIVE_AUX_OUTPUT_BYTES,
	};
	const write = (stream: 'stdout' | 'stderr', size: number, stayOpen = false) => [
		'-e',
		`process.${stream}.write(Buffer.alloc(${size}, 65));${stayOpen ? 'setTimeout(() => {}, 30_000)' : ''}`,
	];
	const payloadSize = NATIVE_AUX_OUTPUT_BYTES + 1;
	const allowed = await runNativeAuxiliaryAsync('worker.inspect', process.execPath, write('stdout', payloadSize), options);
	expect(allowed.stdout.byteLength).toBe(payloadSize);
	for (const [stream, limit] of [
		['stdout', NATIVE_WORKER_INSPECTION_OUTPUT_BYTES],
		['stderr', NATIVE_AUX_OUTPUT_BYTES],
	] as const) {
		const refusal = runNativeAuxiliaryAsync('worker.inspect', process.execPath, write(stream, limit + 1, true), options);
		await expect(refusal).rejects.toMatchObject({
			diagnostic: { code: 'RUNTIME_OUTPUT_LIMIT', message: `worker inspect ${stream} exceeded ${limit} bytes` },
		});
	}
}, 30_000);
