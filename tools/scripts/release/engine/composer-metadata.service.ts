/** Shared anonymous Composer p2 reader. No registry mutation or credentials. */
import { createHash } from 'node:crypto';
import { tryParseVersion } from './version.helper.ts';
export const COMPOSER_METADATA = 'https://repo.packagist.org/p2/yampdf/yampdf.json';
export const MAX_METADATA_BYTES = 4 * 1024 * 1024;
export type RegistryRead = (url: string, options: RequestInit) => Promise<Response>;
const VERSION = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:alpha|beta)\.(0|[1-9]\d*))?$/u;
const COMMIT = /^[a-f0-9]{40}$/u;
export interface VersionIdentity { version: string; normalized: string; sourceReference: string; distReference: string }
function consumerRecord(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid public metadata object');
	return value as Record<string, unknown>;
}
export class ComposerMetadataError extends Error {
	constructor(public readonly status: 'unavailable' | 'stale' | 'malformed' | 'conflict' | 'not-indexed', message: string) { super(message); }
}
export function normalizedPhpVersion(version: string): string {
	if (!tryParseVersion(version)) throw new Error('Expected canonical PHP component version');
	const match = /^(\d+\.\d+\.\d+)(?:-(alpha|beta)\.(\d+))?$/.exec(version);
	if (!match) throw new Error('Unsupported Composer component version');
	// Restricted project vocabulary; the official normalized field is checked too.
	return `${match[1]}.0${match[2] ? `-${match[2]}${match[3]}` : ''}`;
}
export async function readPublicMetadata(url: string, read: RegistryRead, fresh = false) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 30_000);
	try {
		const response = await read(url, { method: 'GET', redirect: 'error', credentials: 'omit', signal: controller.signal,
			headers: { 'user-agent': 'YamPdf-release-maintenance', 'cache-control': 'no-cache', accept: 'application/json' } });
		if (response.status === 404) throw new ComposerMetadataError('not-indexed', 'Public metadata not indexed');
		if (response.status !== 200 || (response.url && response.url !== url)) throw new ComposerMetadataError('unavailable', 'Public metadata unavailable');
		if (fresh) {
			const date = Date.parse(response.headers.get('date') ?? '');
			const age = Number(response.headers.get('age') ?? 0);
			if (!Number.isFinite(date) || !Number.isFinite(age) || age < 0 || age > 300 || Date.now() - date > 300_000 || date > Date.now() + 60_000) throw new ComposerMetadataError('stale', 'Composer metadata is stale');
		}
		const chunks: Uint8Array[] = [];
		let size = 0;
		const reader = response.body?.getReader();
		try {
			if (!reader) throw new Error('Public metadata body missing');
			for (;;) {
				const part = await reader.read();
				if (part.done) break;
				size += part.value.byteLength;
				if (size > MAX_METADATA_BYTES || chunks.length >= 4096) throw new Error('Public metadata exceeds bound');
				chunks.push(part.value);
			}
		} finally { await reader?.cancel().catch(() => undefined); }
		const body = Buffer.concat(chunks);
		return { document: consumerRecord(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body))), bodySha256: createHash('sha256').update(body).digest('hex'), cacheAgeSeconds: Number(response.headers.get('age') ?? 0) };
	} catch (error) {
		if (error instanceof ComposerMetadataError) throw error;
		throw new ComposerMetadataError(error instanceof SyntaxError ? 'malformed' : 'unavailable', 'Public metadata unavailable or invalid');
	}
	finally { clearTimeout(timer); }
}

/** Composer/2.0 carries omitted fields forward and removes fields marked __unset. */
export function expandComposerVersions(document: Record<string, unknown>): Map<string, VersionIdentity> {
	if (document.minified !== undefined && document.minified !== 'composer/2.0') throw new Error('Unsupported Composer minifier protocol');
	const entries = consumerRecord(document.packages)['yampdf/yampdf'];
	if (!Array.isArray(entries) || entries.length > 10_000) throw new Error('Invalid bounded Composer version list');
	let previous: Record<string, unknown> = Object.create(null);
	const result = new Map<string, VersionIdentity>();
	for (const item of entries) {
		const delta = consumerRecord(item);
		const expanded: Record<string, unknown> = document.minified ? Object.assign(Object.create(null), previous) : Object.create(null);
		for (const [key, value] of Object.entries(delta)) {
			if (document.minified && value === '__unset') delete expanded[key]; else expanded[key] = value;
		}
		previous = expanded;
		if (typeof expanded.version !== 'string' || (expanded.name !== undefined && expanded.name !== 'yampdf/yampdf')) throw new Error('Invalid Composer package identity');
		if (!VERSION.test(expanded.version)) continue; // Development and unknown release forms are never targets.
		const normalized = normalizedPhpVersion(expanded.version.replace(/^v/u, ''));
		const source = consumerRecord(expanded.source);
		const dist = consumerRecord(expanded.dist);
		if (expanded.version_normalized !== normalized || source.type !== 'git' || dist.type !== 'zip'
			|| !/^https:\/\/github\.com\/CartagoGit\/yampdf(?:\.git)?$/u.test(String(source.url))
			|| typeof source.reference !== 'string' || !COMMIT.test(source.reference) || dist.reference !== source.reference
			|| dist.url !== `https://api.github.com/repos/CartagoGit/yampdf/zipball/${source.reference}` || result.has(normalized)) throw new Error('Conflicting Composer numeric identity');
		result.set(normalized, { version: expanded.version, normalized, sourceReference: source.reference, distReference: source.reference });
	}
	return result;
}
export async function readComposerMetadata(read: RegistryRead = fetch) {
	const metadata = await readPublicMetadata(COMPOSER_METADATA, read, true);
	try { return { ...metadata, versions: expandComposerVersions(metadata.document) }; }
	catch (error) { throw new ComposerMetadataError('conflict', error instanceof Error ? error.message : 'Invalid bounded Composer identities'); }
}
export async function composerVersions(read: RegistryRead = fetch): Promise<Map<string, VersionIdentity>> {
	return (await readComposerMetadata(read)).versions;
}
