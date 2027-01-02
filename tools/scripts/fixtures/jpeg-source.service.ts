import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

// A cache hit is only a hint. Return the checked bytes, never a path to reopen.
export function verifiedJpegSource(directory: string, digest: string, enabled = process.env.YAMPDF_REUSE_CORPUS_JPEG === '1'): Buffer | null {
	if (!enabled) return null;
	const source = join(directory, 'photo-source.jpg');
	try {
		const stat = lstatSync(source);
		if (!stat.isFile() || stat.size > 64 * 1024 || realpathSync(source) !== source) return null;
		const bytes = readFileSync(source);
		return createHash('sha256').update(bytes).digest('hex') === digest ? bytes : null;
	} catch {
		// Missing or unreadable cache entries must not block a fresh locked export.
		return null;
	}
}
