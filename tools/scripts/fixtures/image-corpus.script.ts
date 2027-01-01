#!/usr/bin/env bun
// Reproducible, offline PDF/image fixtures shared by image-policy, fidelity
// and merge tests. The ICC file is an unmodified official source profile;
// every raster and PDF is generated deterministically below.
import { createHash } from 'node:crypto';
import { verifiedJpegSource } from './jpeg-source.service.ts';
import { runLocalCargo } from '../rust/cargo-cache.service.ts';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
// Fixture hashes cover compressed bytes. Runtime zlib implementations differ across Bun releases.
import { zlibSync } from 'fflate';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const MANIFEST_PATH = join(ROOT, 'fixtures/image-corpus/manifest.json');
const PROFILE_PATH = join(ROOT, 'fixtures/image-corpus/sources/icc/sRGB_v4_ICC_preference.icc');
const CACHE = join(ROOT, '.cache/yampdf/image-corpus');
const OUT = join(CACHE, 'v1');
const ICC_LICENSE = 'ICC sRGB v4 profile terms: may be copied, distributed and embedded without fee if unmodified and the copyright notice remains intact.';
const ICC_URL = 'https://registry.color.org/rgb-registry/profiles/sRGB_v4_ICC_preference.icc';

function sha(bytes: Uint8Array): string { return createHash('sha256').update(bytes).digest('hex'); }
function u32(value: number): Buffer { const out = Buffer.alloc(4); out.writeUInt32BE(value); return out; }
function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) {
		crc ^= byte;
		for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
	}
	return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Uint8Array): Buffer {
	const name = Buffer.from(type, 'ascii');
	const body = Buffer.concat([name, Buffer.from(data)]);
	return Buffer.concat([u32(data.byteLength), body, u32(crc32(body))]);
}
function makePng(width: number, height: number, channels: 1 | 3 | 4, pixels: Uint8Array): Buffer {
	if (pixels.length !== width * height * channels) throw new Error('PNG pixel count mismatch');
	const rows = Buffer.alloc(height * (1 + width * channels));
	for (let y = 0; y < height; y++) {
		const start = y * (1 + width * channels);
		rows[start] = 0; // PNG filter 0, byte-for-byte deterministic.
		Buffer.from(pixels.buffer, pixels.byteOffset + y * width * channels, width * channels).copy(rows, start + 1);
	}
	const colorType = channels === 1 ? 0 : channels === 3 ? 2 : 6;
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8; ihdr[9] = colorType;
	return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr), pngChunk('IDAT', zlibSync(rows, { level: 9 })), pngChunk('IEND', Buffer.alloc(0))]);
}

function bits(value: number, length: number): number[] {
	return Array.from({ length }, (_, i) => (value >>> (length - 1 - i)) & 1);
}
function gfMul(a: number, b: number): number {
	let result = 0;
	for (let i = 0; i < 8; i++) {
		if ((b & 1) !== 0) result ^= a;
		const high = a & 0x80;
		a = (a << 1) & 0xff;
		if (high !== 0) a ^= 0x1d;
		b >>>= 1;
	}
	return result;
}
function reedSolomonDivisor(degree: number): number[] {
	const result = Array(degree).fill(0) as number[];
	result[degree - 1] = 1;
	let root = 1;
	for (let i = 0; i < degree; i++) {
		for (let j = 0; j < degree; j++) {
			result[j] = gfMul(result[j]!, root);
			if (j + 1 < degree) result[j] = result[j]! ^ result[j + 1]!;
		}
		root = gfMul(root, 2);
	}
	return result;
}
function reedSolomonRemainder(data: number[], degree: number): number[] {
	const divisor = reedSolomonDivisor(degree);
	const result = Array(degree).fill(0) as number[];
	for (const value of data) {
		const factor = value ^ result.shift()!;
		result.push(0);
		for (let i = 0; i < degree; i++) result[i] = result[i]! ^ gfMul(divisor[i]!, factor);
	}
	return result;
}
function qrV1L(text: string): boolean[][] {
	const bytes = Buffer.from(text, 'utf8');
	if (bytes.length > 17) throw new Error('Version 1-L byte-mode payload exceeds 17 bytes');
	const stream = [...bits(0b0100, 4), ...bits(bytes.length, 8)];
	for (const byte of bytes) stream.push(...bits(byte, 8));
	const dataCapacity = 19 * 8;
	stream.push(...Array(Math.min(4, dataCapacity - stream.length)).fill(0));
	while (stream.length % 8 !== 0) stream.push(0);
	const data: number[] = [];
	for (let i = 0; i < stream.length; i += 8) data.push(stream.slice(i, i + 8).reduce((a, bit) => (a << 1) | bit, 0));
	for (let pad = 0; data.length < 19; pad++) data.push(pad % 2 === 0 ? 0xec : 0x11);
	const codewords = [...data, ...reedSolomonRemainder(data, 7)];

	const size = 21;
	const grid: Array<Array<boolean | null>> = Array.from({ length: size }, () => Array(size).fill(null));
	const set = (x: number, y: number, value: boolean) => { if (x >= 0 && x < size && y >= 0 && y < size) grid[y]![x] = value; };
	function finder(cx: number, cy: number): void {
		for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
			const d = Math.max(Math.abs(dx), Math.abs(dy));
			set(cx + dx, cy + dy, d !== 2 && d !== 4);
		}
	}
	finder(3, 3); finder(17, 3); finder(3, 17);
	for (let i = 8; i <= 12; i++) {
		set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0);
	}
	// Reserve and fill format information for error correction L, mask 0.
	const formatData = (0b01 << 3) | 0;
	let rem = formatData;
	for (let i = 0; i < 10; i++) rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
	const format = ((formatData << 10) | rem) ^ 0x5412;
	const formatBit = (i: number) => ((format >>> i) & 1) !== 0;
	for (let i = 0; i <= 5; i++) set(8, i, formatBit(i));
	set(8, 7, formatBit(6)); set(8, 8, formatBit(7)); set(7, 8, formatBit(8));
	for (let i = 9; i < 15; i++) set(14 - i, 8, formatBit(i));
	for (let i = 0; i < 8; i++) set(size - 1 - i, 8, formatBit(i));
	for (let i = 8; i < 15; i++) set(8, size - 15 + i, formatBit(i));
	set(8, size - 8, true);

	const dataBits = codewords.flatMap((byte) => bits(byte, 8));
	let bitIndex = 0;
	for (let right = size - 1; right >= 1; right -= 2) {
		if (right === 6) right = 5;
		for (let vertical = 0; vertical < size; vertical++) {
			const y = (((right + 1) & 2) === 0) ? size - 1 - vertical : vertical;
			for (let offset = 0; offset < 2; offset++) {
				const x = right - offset;
				if (grid[y]![x] !== null) continue;
				const value = bitIndex < dataBits.length ? dataBits[bitIndex++] === 1 : false;
				set(x, y, value !== ((x + y) % 2 === 0)); // mask 0
			}
		}
	}
	return grid.map((row) => row.map((value) => value ?? false));
}

function ean13(value: string): boolean[] {
	if (!/^\d{12}$/.test(value)) throw new Error('EAN-13 payload requires 12 decimal digits');
	const sum = [...value].reduce((acc, digit, index) => acc + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
	const digits = value + String((10 - (sum % 10)) % 10);
	const leftL = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
	const leftG = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
	const parity = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
	const right = leftL.map((pattern) => [...pattern].map((bit) => bit === '1' ? '0' : '1').join(''));
	let pattern = '101';
	const p = parity[Number(digits[0])]!;
	for (let i = 1; i <= 6; i++) pattern += (p[i - 1] === 'L' ? leftL : leftG)[Number(digits[i])]!;
	pattern += '01010';
	for (let i = 7; i <= 12; i++) pattern += right[Number(digits[i])]!;
	pattern += '101';
	return [...pattern].map((bit) => bit === '1');
}

function barcodeAndQrPng(): { png: Buffer; raw: Buffer; qr: boolean[][]; ean: boolean[]; width: number; height: number } {
	const qr = qrV1L('YAMPDF-S3-2026');
	const ean = ean13('590123412345');
	const scale = 5;
	const quiet = 4;
	const qrCells = qr.length + quiet * 2;
	const qrWidth = qrCells * scale;
	const barScale = 2;
	const barWidth = (ean.length + quiet * 2) * barScale;
	const gap = 16;
	const width = qrWidth + gap + barWidth;
	const height = qrWidth;
	const pixels = new Uint8Array(width * height).fill(255);
	const paint = (x: number, y: number, w: number, h: number) => {
		for (let py = y; py < y + h; py++) pixels.fill(0, py * width + x, py * width + x + w);
	};
	for (let y = 0; y < qr.length; y++) for (let x = 0; x < qr.length; x++) if (qr[y]![x]) {
		paint((x + quiet) * scale, (y + quiet) * scale, scale, scale);
	}
	const barTop = Math.floor((height - 60) / 2);
	for (let i = 0; i < ean.length; i++) if (ean[i]) paint(qrWidth + gap + (i + quiet) * barScale, barTop, barScale, 60);
	return { png: makePng(width, height, 1, pixels), raw: Buffer.from(pixels), qr, ean, width, height };
}

type ImageSpec = {
	name: string; width: number; height: number; channels: 1 | 3 | 4;
	raw: Buffer; colorSpace?: string; profile?: Buffer; filter?: 'flate' | 'flate-ascii85' | 'dct' | 'dct-ascii85';
	mask?: Buffer; hardMask?: boolean; maskRaw?: Buffer;
};
function ascii85(bytes: Uint8Array): Buffer {
	let out = '';
	for (let i = 0; i < bytes.length; i += 4) {
		const chunk = bytes.subarray(i, Math.min(i + 4, bytes.length));
		if (chunk.length === 4 && chunk.every((x) => x === 0)) { out += 'z'; continue; }
		let value = 0n;
		for (let j = 0; j < 4; j++) value = (value << 8n) | BigInt(chunk[j] ?? 0);
		const digits = Array(5).fill('!') as string[];
		for (let j = 4; j >= 0; j--) { digits[j] = String.fromCharCode(Number(value % 85n) + 33); value /= 85n; }
		out += digits.slice(0, chunk.length + 1).join('');
	}
	return Buffer.from(`${out}~>`, 'ascii');
}
function streamObject(dictionary: string, data: Uint8Array): Buffer {
	return Buffer.concat([Buffer.from(`<< ${dictionary} /Length ${data.byteLength} >>\nstream\n`, 'binary'), Buffer.from(data), Buffer.from('\nendstream', 'binary')]);
}
function makePdf(version: '1.4' | '1.7', specs: ImageSpec[]): Buffer {
	const objects: Buffer[] = [];
	const add = (data: string | Buffer) => { objects.push(Buffer.isBuffer(data) ? data : Buffer.from(data, 'binary')); return objects.length; };
	const names: string[] = [];
	const positions: string[] = [];
	for (const spec of specs) {
		let profileId: number | undefined;
		if (spec.profile) profileId = add(streamObject(`/N 3 /Alternate /DeviceRGB /Filter /FlateDecode`, zlibSync(spec.profile)));
		let maskId: number | undefined;
		if (spec.maskRaw) {
			maskId = add(streamObject(`/Type /XObject /Subtype /Image /Width ${spec.width} /Height ${spec.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`, zlibSync(spec.maskRaw)));
		}
		let encoded: Uint8Array = spec.raw;
		let filter = spec.filter ?? 'flate';
		let filterText = '/FlateDecode';
		if (filter === 'flate' || filter === 'flate-ascii85') {
			encoded = zlibSync(encoded);
			if (filter === 'flate-ascii85') { encoded = ascii85(encoded); filterText = '[/ASCII85Decode /FlateDecode]'; }
		} else {
			if (filter === 'dct-ascii85') { encoded = ascii85(encoded); filterText = '[/ASCII85Decode /DCTDecode]'; }
			else filterText = '/DCTDecode';
		}
		const colorSpace = profileId ? `[/ICCBased ${profileId} 0 R]` : (spec.colorSpace ?? (spec.channels === 1 ? '/DeviceGray' : spec.channels === 4 ? '/DeviceCMYK' : '/DeviceRGB'));
		const mask = spec.hardMask ? '/Mask [0 0]' : maskId ? `/SMask ${maskId} 0 R` : '';
		const imageId = add(streamObject(`/Type /XObject /Subtype /Image /Width ${spec.width} /Height ${spec.height} /ColorSpace ${colorSpace} /BitsPerComponent 8 /Filter ${filterText} ${mask}`, encoded));
		names.push(`/${spec.name} ${imageId} 0 R`);
		const index = names.length - 1;
		const x = 30 + (index % 2) * 280;
		const y = 500 - Math.floor(index / 2) * 170;
		positions.push(`q 120 0 0 120 ${x} ${y} cm /${spec.name} Do Q`);
	}
	const content = Buffer.from(`${positions.join('\n')}\n`, 'ascii');
	const contentId = add(streamObject('', content));
	const pageId = add('');
	const pagesId = add(`<< /Type /Pages /Kids [${pageId} 0 R] /Count 1 >>`);
	const pageBox = version === '1.4' ? '612 792' : '360 500';
	objects[pageId - 1] = Buffer.from(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageBox}] /Resources << /XObject << ${names.join(' ')} >> >> /Contents ${contentId} 0 R >>`, 'binary');
	const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
	const chunks: Buffer[] = [Buffer.from(`%PDF-${version}\n%\xE2\xE3\xCF\xD3\n`, 'binary')];
	const offsets = [0];
	for (let i = 0; i < objects.length; i++) {
		offsets.push(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
		chunks.push(Buffer.from(`${i + 1} 0 obj\n`, 'binary'), objects[i]!, Buffer.from('\nendobj\n', 'binary'));
	}
	const xrefOffset = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
	const xref = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`, ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)].join('');
	chunks.push(Buffer.from(xref, 'ascii'), Buffer.from(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`, 'ascii'));
	return Buffer.concat(chunks);
}

function generate(stage: string) {
	mkdirSync(stage, { recursive: true });
	const profile = readFileSync(PROFILE_PATH);
	if (profile.toString('ascii', 36, 40) !== 'acsp' || profile.toString('ascii', 16, 20) !== 'RGB ') throw new Error('sRGB profile header/color-space signature invalid');
	const qrBar = barcodeAndQrPng();
	const transparentPixels = Buffer.alloc(16 * 16 * 4);
	const alpha = Buffer.alloc(16 * 16);
	for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
		const i = (y * 16 + x) * 4;
		const quadrant = (x >= 8 ? 1 : 0) + (y >= 8 ? 2 : 0);
		const values = [[240,30,30,0],[20,220,60,85],[30,80,240,170],[230,210,20,255]][quadrant]!;
		transparentPixels.set(values, i); alpha[y * 16 + x] = values[3]!;
	}
	const rgb = Buffer.from([255,0,0, 0,255,0, 0,0,255, 17,34,51, 250,200,10, 30,90,160]);
	const gray = Buffer.from([0, 32, 96, 160, 224, 255]);
	const cmyk = Buffer.from([0,255,255,0, 255,0,255,0, 255,255,0,0, 0,0,0,255]);
	const rawRgb = Buffer.alloc(16 * 16 * 3);
	for (let i = 0; i < 16 * 16; i++) rawRgb.set([i % 256, (i * 3) % 256, (i * 7) % 256], i * 3);
	const sourceFiles: Record<string, Buffer> = {
		'qr-barcode.png': qrBar.png,
		'transparent-rgba.png': makePng(16, 16, 4, transparentPixels),
	};
	for (const [file, bytes] of Object.entries(sourceFiles)) writeFileSync(join(stage, file), bytes);

	const hardGray = Buffer.from([0,255,0,255, 255,0,255,0, 0,255,0,255, 255,0,255,0]);
	const softRgb = Buffer.alloc(alpha.length * 3);
	for (let i = 0; i < alpha.length; i++) softRgb.set([20 + i % 200, 80, 220 - i % 100], i * 3);
	const jpegPath = join(stage, 'photo-source.jpg');
	const cached = verifiedJpegSource(OUT, oldManifest.measurements.jpeg.sha256);
	if (cached) {
		writeFileSync(jpegPath, cached);
		console.log('Reusing the verified JPEG source');
	} else {
		const env = { ...process.env, YAMPDF_CORPUS_JPEG_OUT: jpegPath };
		const encoded = runLocalCargo(ROOT, 'image-corpus', 'release', 'pipe', env);
		if (encoded.status !== 0) throw new Error(`locked jpeg source helper failed (exit ${encoded.status}): ${encoded.out.trim().slice(-1200)}`);
	}
	const jpeg = readFileSync(jpegPath);

	const flate = makePdf('1.4', [
		{ name: 'QR', width: qrBar.width, height: qrBar.height, channels: 1, raw: qrBar.raw },
		{ name: 'RGB', width: 3, height: 2, channels: 3, raw: rgb, profile },
		{ name: 'Gray', width: 6, height: 1, channels: 1, raw: gray },
		{ name: 'CMYK', width: 4, height: 1, channels: 4, raw: cmyk },
		{ name: 'HardMask', width: 4, height: 4, channels: 1, raw: hardGray, hardMask: true },
		{ name: 'SoftMask', width: 16, height: 16, channels: 3, raw: softRgb, maskRaw: alpha },
	]);
	const dct = makePdf('1.7', [
		{ name: 'Photo', width: 32, height: 24, channels: 3, raw: jpeg, profile, filter: 'dct' },
	]);
	const mixed = makePdf('1.7', [
		{ name: 'Photo', width: 32, height: 24, channels: 3, raw: jpeg, profile, filter: 'dct-ascii85' },
		{ name: 'Gray', width: 6, height: 1, channels: 1, raw: gray, filter: 'flate-ascii85' },
	]);
	const outputs: Record<string, Buffer> = {
		'pdf-v1.4-flate-masks-colors.pdf': flate,
		'pdf-v1.7-dct-icc.pdf': dct,
		'pdf-v1.7-mixed-ascii85-dct-flate.pdf': mixed,
	};
	for (const [file, bytes] of Object.entries(outputs)) writeFileSync(join(stage, file), bytes);

	return {
		version: 1,
		generator: 'tools/scripts/fixtures/image-corpus.script.ts (deterministic source pixels; locked jpeg-encoder for DCT fixture)',
		license: 'Generated source rasters and PDFs: YamPdf repository BSD-3-Clause. ICC profile remains unmodified under the ICC profile license below.',
		sources: [{ file: 'fixtures/image-corpus/sources/icc/sRGB_v4_ICC_preference.icc', sha256: sha(profile), source: ICC_URL, creator: 'International Color Consortium', license: ICC_LICENSE, deviceColorSpace: 'RGB ', channelCount: 3 }],
		features: ['high-contrast QR (byte-mode v1-L, payload YAMPDF-S3-2026)', 'EAN-13 barcode (5901234123457)', 'transparent RGBA PNG', 'PDF soft-mask and hard color-key mask graphs', 'real ICC v4 RGB profile, declared N=3', 'RGB, grayscale and DeviceCMYK samples with exact source vectors', 'PDF 1.4 and 1.7', 'FlateDecode, DCTDecode, and ASCII85Decode combinations'],
		measurements: {
			qrPng: { width: qrBar.width, height: qrBar.height, channels: 1, decodedPixelSha256: sha(qrBar.raw), modules: qrBar.qr.length, scale: 5, payload: 'YAMPDF-S3-2026' },
			barcode: { symbology: 'EAN-13', payload: '5901234123457', modules: qrBar.ean.length },
			transparentPng: { width: 16, height: 16, channels: 4, decodedPixelSha256: sha(transparentPixels), alphaValues: [0, 85, 170, 255] },
			colors: { rgb: [...rgb], gray: [...gray], cmyk: [...cmyk], checksums: { rgb: sha(rgb), gray: sha(gray), cmyk: sha(cmyk), softMaskRgb: sha(softRgb), softMaskAlpha: sha(alpha) } },
			jpeg: { width: 32, height: 24, channels: 3, quality: 94, sampling: '4:4:4', sha256: sha(jpeg) },
			pdfs: [
				{ file: 'pdf-v1.4-flate-masks-colors.pdf', version: '1.4', pageBoxPoints: [612, 792], embeddedImages: [
					{ name: 'QR', width: qrBar.width, height: qrBar.height, channels: 1, filter: ['FlateDecode'] },
					{ name: 'RGB', width: 3, height: 2, channels: 3, filter: ['FlateDecode'], iccChannels: 3 },
					{ name: 'Gray', width: 6, height: 1, channels: 1, filter: ['FlateDecode'] },
					{ name: 'CMYK', width: 4, height: 1, channels: 4, filter: ['FlateDecode'] },
					{ name: 'HardMask', width: 4, height: 4, channels: 1, filter: ['FlateDecode'], hardMask: true },
					{ name: 'SoftMask', width: 16, height: 16, channels: 3, filter: ['FlateDecode'], softMask: true },
				] },
				{ file: 'pdf-v1.7-dct-icc.pdf', version: '1.7', pageBoxPoints: [360, 500], embeddedImages: [{ name: 'Photo', width: 32, height: 24, channels: 3, filter: ['DCTDecode'], iccChannels: 3 }] },
				{ file: 'pdf-v1.7-mixed-ascii85-dct-flate.pdf', version: '1.7', pageBoxPoints: [360, 500], embeddedImages: [
					{ name: 'Photo', width: 32, height: 24, channels: 3, filter: ['ASCII85Decode', 'DCTDecode'], iccChannels: 3 },
					{ name: 'Gray', width: 6, height: 1, channels: 1, filter: ['ASCII85Decode', 'FlateDecode'] },
				] },
			],
		},
		files: [...Object.entries(sourceFiles), ['photo-source.jpg', jpeg] as [string, Buffer], ...Object.entries(outputs)].map(([file, bytes]) => ({ file, sha256: sha(bytes), license: 'BSD-3-Clause', provenance: 'deterministically generated by tools/scripts/fixtures/image-corpus.script.ts' })),
	};
}

const mode = process.argv[2] ?? '--verify';
if (mode !== '--verify') throw new Error('usage: bun tools/scripts/fixtures/image-corpus.script.ts --verify');
const oldManifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as ReturnType<typeof generate>;
const source = readFileSync(PROFILE_PATH);
if (sha(source) !== (oldManifest.sources as Array<{ sha256: string }>)[0]?.sha256) throw new Error('ICC source hash differs from manifest');
mkdirSync(CACHE, { recursive: true });
const ownedCache = join(realpathSync(ROOT), '.cache/yampdf/image-corpus');
if (realpathSync(CACHE) !== ownedCache) throw new Error('Image corpus cache leaves the project checkout');
const stage = mkdtempSync(join(CACHE, '.stage-'));
try {
	const manifest = generate(stage);
	if (JSON.stringify(oldManifest) !== JSON.stringify(manifest)) throw new Error('generated corpus metadata, sources or file hashes differ from manifest');
	// All staged files already match the manifest. Each rename publishes the
	// same bytes the previous verified run generated, with no missing-file gap.
	mkdirSync(OUT, { recursive: true });
	if (realpathSync(OUT) !== join(ownedCache, 'v1')) throw new Error('Image corpus output leaves the owned cache');
	for (const { file } of manifest.files) renameSync(join(stage, file), join(OUT, file));
	console.log(`image corpus verified at ${OUT}`);
} finally {
	rmSync(stage, { recursive: true, force: true });
}
