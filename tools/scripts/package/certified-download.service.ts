import { createHash } from 'node:crypto';

interface ArchiveIdentity { bytes: number; sha256: string }

export const maxArtifactBytes = 64 * 1024 * 1024;

export function isCertifiedSize(bytes: number): boolean {
	return Number.isSafeInteger(bytes) && bytes > 0 && bytes <= maxArtifactBytes;
}

/** Only staging needs a retained copy. Verification never buffers the archive. */
export async function readCertifiedArchive(response: Response, expected: ArchiveIdentity, retain = false) {
	if (!response.body) throw new Error('Public archive has no response body');
	const reader = response.body.getReader();
	const mismatch = 'Public archive conflicts with certified bytes';
	try {
		if (response.status !== 200 || !isCertifiedSize(expected.bytes)) throw new Error(mismatch);
		const length = response.headers.get('content-length');
		if (length !== null && !response.headers.has('content-encoding') && Number(length) !== expected.bytes) {
			throw new Error(mismatch);
		}
		const output = retain ? new Uint8Array(expected.bytes) : undefined;
		const hash = createHash('sha256');
		let offset = 0;
		while (true) {
			const chunk = await reader.read();
			if (chunk.done) break;
			if (chunk.value.byteLength > expected.bytes - offset) throw new Error(mismatch);
			output?.set(chunk.value, offset);
			hash.update(chunk.value);
			offset += chunk.value.byteLength;
		}
		if (offset !== expected.bytes || hash.digest('hex') !== expected.sha256) throw new Error(mismatch);
		return output;
	} finally {
		await reader.cancel().catch(() => undefined);
		reader.releaseLock();
	}
}
