import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifiedJpegSource } from './jpeg-source.service.ts';

test('only an opted-in, digest-matched image can replace the locked JPEG export', () => {
	const directory = mkdtempSync(join(realpathSync(tmpdir()), 'yampdf-jpeg-'));
	try {
		const source = join(directory, 'photo-source.jpg');
		const bytes = Buffer.from('synthetic source');
		const digest = createHash('sha256').update(bytes).digest('hex');
		expect(verifiedJpegSource(directory, digest, true)).toBeNull();
		writeFileSync(source, bytes);
		expect(verifiedJpegSource(directory, digest, false)).toBeNull();
		const checked = verifiedJpegSource(directory, digest, true);
		writeFileSync(source, 'corrupt');
		expect(checked).toEqual(bytes);
		expect(verifiedJpegSource(directory, digest, true)).toBeNull();
		const oversized = Buffer.alloc(65537);
		writeFileSync(source, oversized);
		expect(verifiedJpegSource(directory, createHash('sha256').update(oversized).digest('hex'), true)).toBeNull();
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});
