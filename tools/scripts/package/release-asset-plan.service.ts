import { createHash } from 'node:crypto';

export const releaseAssetLimit = 1000;
export const releaseAssetSizeLimit = 2 * 1024 ** 3;
export const githubReleaseRevisionPattern = /^[a-f0-9]{40}$/u;

export function releaseAssetChecksum(filename: string, sha256: string) {
	const name = `${filename}.sha256`;
	const text = `${sha256}  ${filename}\n`;
	return {
		name,
		text,
		bytes: Buffer.byteLength(text),
		sha256: createHash('sha256').update(text).digest('hex'),
	};
}
