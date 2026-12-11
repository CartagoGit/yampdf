export const MAX_MEDIA_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_MEDIA_ARCHIVE_BYTES = 2 * 1024 * 1024;
export const MEDIA_ARCHIVE_FORMAT = 'yampdf-media';
export const MEDIA_ARCHIVE_VERSION = 1;
export const MEDIA_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
export const MISSING_MEDIA_IMAGE_DATA_URL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

export type MediaImageType = typeof MEDIA_IMAGE_TYPES[number];

export interface MediaAsset {
	id: string;
	name: string;
	alias: string;
	mimeType: MediaImageType;
	size: number;
	dataUrl: string;
}

const MIME_TYPE_SET = new Set<string>(MEDIA_IMAGE_TYPES);

function assertImageType(value: string): asserts value is MediaImageType {
	if (!MIME_TYPE_SET.has(value)) throw new Error('Unsupported image type');
}

function cleanName(value: string): string {
	const leaf = value.split(/[\\/]/).pop() ?? '';
	return leaf.normalize('NFKC').trim().slice(0, 120) || 'image';
}

function cleanAlias(value: string): string {
	const alias = value
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.replace(/\.[^.]+$/, '')
		.replace(/[^a-zA-Z0-9_-]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.toLowerCase()
		.slice(0, 48);
	return alias || 'image';
}

function matchesImageSignature(bytes: Uint8Array, mimeType: MediaImageType): boolean {
	if (mimeType === 'image/png') {
		return bytes.length >= 8
			&& [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
	}
	if (mimeType === 'image/jpeg') {
		return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
	}
	if (mimeType === 'image/webp') {
		return bytes.length >= 12
			&& String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF'
			&& String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP';
	}
	return bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(String.fromCharCode(...bytes.subarray(0, 6)));
}

export function toBase64(bytes: Uint8Array): string {
	// A multiple of three needs no intermediate base64 padding.
	const chunkSize = 3 * 8192;
	let encoded = '';
	for (let offset = 0; offset < bytes.length; offset += chunkSize) {
		encoded += btoa(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)));
	}
	return encoded;
}

function fromBase64(value: string): Uint8Array {
	const binary = atob(value);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
	return bytes;
}

async function stableAssetId(mimeType: MediaImageType, bytes: Uint8Array): Promise<string> {
	if (!globalThis.crypto?.subtle) throw new Error('Web Crypto is required for local media');
	const prefix = new TextEncoder().encode(`${mimeType}\0`);
	const material = new Uint8Array(prefix.length + bytes.length);
	material.set(prefix);
	material.set(bytes, prefix.length);
	const digest = await globalThis.crypto.subtle.digest('SHA-256', material);
	const hex = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');
	return `media-${hex.slice(0, 24)}`;
}

export async function createMediaAsset(
	name: string,
	mimeType: string,
	bytes: Uint8Array,
	alias?: string,
): Promise<MediaAsset> {
	assertImageType(mimeType);
	if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_IMAGE_BYTES) {
		throw new Error(`Image must be between 1 byte and ${MAX_MEDIA_IMAGE_BYTES} bytes`);
	}
	if (!matchesImageSignature(bytes, mimeType)) throw new Error('Image bytes do not match the declared media type');
	const safeName = cleanName(name);
	return {
		id: await stableAssetId(mimeType, bytes),
		name: safeName,
		alias: cleanAlias(alias ?? safeName),
		mimeType,
		size: bytes.byteLength,
		dataUrl: `data:${mimeType};base64,${toBase64(bytes)}`,
	};
}

export async function importLocalImage(file: File, alias?: string): Promise<MediaAsset> {
	if (file.size > MAX_MEDIA_IMAGE_BYTES) throw new Error(`Image exceeds ${MAX_MEDIA_IMAGE_BYTES} bytes`);
	const bytes = new Uint8Array(await file.arrayBuffer());
	const mimeType = file.type || MEDIA_IMAGE_TYPES.find((type) => matchesImageSignature(bytes, type));
	if (!mimeType) throw new Error('Unsupported image type');
	return createMediaAsset(file.name, mimeType, bytes, alias);
}

export function addMediaAsset(assets: readonly MediaAsset[], asset: MediaAsset): readonly MediaAsset[] {
	if (assets.some(({ id }) => id === asset.id)) return assets;
	const totalBytes = assets.reduce((total, entry) => total + entry.size, asset.size);
	if (totalBytes > MAX_MEDIA_ARCHIVE_BYTES) throw new Error('Image archive exceeds the storage limit');

	const aliases = new Set(assets.map((entry) => entry.alias));
	let alias = asset.alias;
	for (let suffix = 2; aliases.has(alias); suffix++) {
		const ending = `-${suffix}`;
		alias = `${asset.alias.slice(0, 48 - ending.length)}${ending}`;
	}
	return [...assets, { ...asset, alias }];
}

function decodeMediaAsset(value: unknown): { mimeType: string; bytes: Uint8Array } | null {
	if (!value || typeof value !== 'object') return null;
	const raw = value as Partial<MediaAsset>;
	if (typeof raw.dataUrl !== 'string' || typeof raw.mimeType !== 'string') return null;
	const match = /^data:([^;]+);base64,([a-zA-Z0-9+/=]+)$/.exec(raw.dataUrl);
	if (!match || match[1] !== raw.mimeType || !match[2]) return null;
	try {
		const bytes = fromBase64(match[2]);
		return bytes.byteLength <= MAX_MEDIA_IMAGE_BYTES ? { mimeType: raw.mimeType, bytes } : null;
	} catch {
		return null;
	}
}

export function exportMediaArchive(assets: readonly MediaAsset[]): string {
	return JSON.stringify({
		format: MEDIA_ARCHIVE_FORMAT,
		version: MEDIA_ARCHIVE_VERSION,
		assets,
	}, null, 2);
}

export async function parseMediaArchive(source: string): Promise<MediaAsset[]> {
	const parsed = JSON.parse(source) as unknown;
	const candidates = parsed && typeof parsed === 'object' && Array.isArray((parsed as { assets?: unknown }).assets)
		? (parsed as { assets: unknown[] }).assets
		: Array.isArray(parsed)
			? parsed
			: null;
	if (!candidates) throw new Error('Invalid YamPdf media archive');
	const assets: MediaAsset[] = [];
	const ids = new Set<string>();
	const aliases = new Set<string>();
	let decodedBytes = 0;
	for (const candidate of candidates) {
		const decoded = decodeMediaAsset(candidate);
		const raw = candidate as Partial<MediaAsset> | null;
		if (!decoded || !raw || typeof raw.name !== 'string' || typeof raw.id !== 'string') continue;
		try {
			if (decodedBytes + decoded.bytes.byteLength > MAX_MEDIA_ARCHIVE_BYTES) continue;
			const generated = await createMediaAsset(raw.name, decoded.mimeType, decoded.bytes, typeof raw.alias === 'string' ? raw.alias : undefined);
			if (generated.id !== raw.id || ids.has(generated.id) || aliases.has(generated.alias)) continue;
			ids.add(generated.id);
			aliases.add(generated.alias);
			decodedBytes += decoded.bytes.byteLength;
			assets.push(generated);
		} catch {
			continue;
		}
	}
	if (candidates.length > 0 && assets.length === 0) throw new Error('No valid YamPdf media assets found');
	return assets;
}

export function mediaArchivePreviewUrl(source: string, references = ''): string | null {
	try {
		const parsed = JSON.parse(source) as { format?: unknown; version?: unknown; assets?: unknown };
		if (parsed.format !== MEDIA_ARCHIVE_FORMAT || parsed.version !== MEDIA_ARCHIVE_VERSION || !Array.isArray(parsed.assets)) return null;
		const aliases = new Set([...references.matchAll(/asset:([a-zA-Z0-9_-]+)/g)].map((match) => match[1]));
		const candidates = parsed.assets.filter((candidate): candidate is Partial<MediaAsset> => Boolean(candidate && typeof candidate === 'object'));
		const ordered = [...candidates].sort((left, right) => Number(aliases.has(right.alias ?? '')) - Number(aliases.has(left.alias ?? '')));
		for (const candidate of ordered) {
			if (typeof candidate.dataUrl !== 'string' || typeof candidate.mimeType !== 'string') continue;
			if (!MEDIA_IMAGE_TYPES.some((type) => type === candidate.mimeType)) continue;
			if (!new RegExp(`^data:${candidate.mimeType};base64,[a-zA-Z0-9+/=]+$`).test(candidate.dataUrl)) continue;
			return candidate.dataUrl;
		}
		return null;
	} catch {
		return null;
	}
}

function findMediaAsset(assets: readonly MediaAsset[], reference: string): MediaAsset | undefined {
	return assets.find((asset) => asset.id === reference) ?? assets.find((asset) => asset.alias === reference);
}

export function mediaAssetUrl(assets: readonly MediaAsset[], reference: string): string | null {
	return findMediaAsset(assets, reference)?.dataUrl ?? null;
}

export function resolveMediaSourceReferences(source: string, assets: readonly MediaAsset[]): string {
	if (/https?:\/\//iu.test(source)) throw new Error('Remote runtime URLs are not allowed');
	return source.replace(/asset:([a-zA-Z0-9_-]+)/g, (_reference, alias: string) => (
		mediaAssetUrl(assets, alias) ?? MISSING_MEDIA_IMAGE_DATA_URL
	));
}

export function resolveMediaReferences(value: unknown, assets: readonly MediaAsset[]): unknown {
	if (typeof value === 'string') return mediaAssetUrl(assets, value) ?? value;
	if (Array.isArray(value)) return value.map((item) => resolveMediaReferences(item, assets));
	if (value && typeof value === 'object') {
		return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveMediaReferences(item, assets)]));
	}
	return value;
}

export function assignMediaAsset(
	data: readonly unknown[],
	index: number,
	field: string,
	asset: MediaAsset,
): unknown[] {
	if (!Number.isInteger(index) || index < 0 || index >= data.length) throw new Error('Media row index is out of range');
	if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(field) || field === '__proto__') throw new Error('Invalid media field');
	const record = data[index];
	if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error('Media target must be an object');
	return data.map((item, itemIndex) => itemIndex === index ? { ...record, [field]: asset.id } : item);
}
