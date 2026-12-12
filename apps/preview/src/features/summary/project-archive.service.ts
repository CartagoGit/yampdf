import { zip } from 'fflate';
import type { SdkSourceFile } from '../../client/sdk-files.ui.ts';

export function zipProjectSources(files: readonly SdkSourceFile[]): Promise<Blob> {
	const encoder = new TextEncoder();
	const entries = Object.fromEntries(files.map(({ path, content }) => [path, encoder.encode(content)]));
	return new Promise((resolve, reject) => {
		zip(entries, { level: 3 }, (error, bytes) => {
			if (error) reject(error);
			else resolve(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }));
		});
	});
}
