/** Anonymous PyPI identity/bytes admission. No registry authentication or mutation. */
import { createHash } from 'node:crypto';
import { ComposerMetadataError, readPublicMetadata, type RegistryRead } from './composer-metadata.service.ts';
import { formatManifestVersion, parseVersion } from './version.helper.ts';

export const PYPI_PACKAGE = 'yampdf';
export const PYPI_METADATA = 'https://pypi.org/pypi/yampdf';
const SHA = /^[a-f0-9]{64}$/u;
const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;
export interface PythonArchive { file: string; bytes: number; sha256: string }
export interface PublicPythonArchive extends PythonArchive { url: string; format: 'wheel' | 'sdist' }
export interface PypiVersionObservation {
	status: 'absent' | 'partial' | 'verified';
	version: string;
	pep440Version: string;
	metadataUrl: string;
	metadataSha256: string | null;
	files: PublicPythonArchive[];
	missing: string[];
}
function record(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid PyPI metadata object');
	return value as Record<string, unknown>;
}
export function pythonRegistryVersion(version: string): string {
	const parsed = parseVersion(version);
	const canonical = formatManifestVersion(parsed, 'semver');
	if (canonical !== version || version.length > 64) throw new Error('Expected canonical Python component version');
	return formatManifestVersion(parsed, 'python');
}
/** Only the engine's release vocabulary is admitted, including aliases for collision detection. */
export function normalizedPythonRegistryVersion(value: string): string {
	const match = /^v?(\d{1,12})(?:\.(\d{1,12}))?(?:\.(\d{1,12}))?(?:\.0)?(?:([ab])(\d{1,12}))?$/u.exec(value);
	if (!match) throw new Error('Unsupported PyPI release identity');
	return [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)].join('.')
		+ (match[4] ? `${match[4]}${Number(match[5])}` : '');
}
export function verifyPythonArchiveInventory(archives: readonly PythonArchive[], version: string): string {
	const pep = pythonRegistryVersion(version);
	if (archives.length !== 2 || new Set(archives.map(file => file.file)).size !== 2
		|| !archives.some(file => file.file === `${PYPI_PACKAGE}-${pep}-py3-none-any.whl`)
		|| !archives.some(file => file.file === `${PYPI_PACKAGE}-${pep}.tar.gz`)
		|| archives.some(file => !SHA.test(file.sha256) || !Number.isSafeInteger(file.bytes)
			|| file.bytes < 1 || file.bytes > MAX_ARCHIVE_BYTES)) throw new Error('Invalid exact Python wheel/sdist inventory');
	return pep;
}
export function validatePythonArchiveUrl(value: string, file: string): void {
	const url = new URL(value);
	if (url.protocol !== 'https:' || url.hostname !== 'files.pythonhosted.org' || url.port || url.username || url.password
		|| url.search || url.hash || !url.pathname.startsWith('/packages/')
		|| decodeURIComponent(url.pathname.split('/').at(-1) ?? '') !== file) throw new Error('Unapproved PyPI archive URL');
}
export function parsePypiVersion(value: unknown, version: string, expected: readonly PythonArchive[]): PublicPythonArchive[] {
	const pep = verifyPythonArchiveInventory(expected, version);
	const document = record(value);
	const info = record(document.info);
	if (typeof info.name !== 'string' || info.name.toLowerCase().replace(/[-_.]+/gu, '-') !== PYPI_PACKAGE
		|| info.version !== pep) throw new Error('PyPI package/version differs from exact candidate');
	if (document.releases !== undefined) {
		const versions = Object.keys(record(document.releases));
		if (versions.length > 10_000) throw new Error('Excessive PyPI release inventory');
		const normalized = new Set<string>();
		for (const key of versions) {
			const identity = normalizedPythonRegistryVersion(key);
			if (normalized.has(identity)) throw new Error('Duplicate normalized PyPI release');
			normalized.add(identity);
		}
	}
	if (!Array.isArray(document.urls) || document.urls.length > expected.length) throw new Error('Unexpected public Python archive inventory');
	const files: PublicPythonArchive[] = [];
	for (const item of document.urls) {
		const file = record(item);
		const admitted = expected.find(expected => expected.file === file.filename);
		if (!admitted || files.some(previous => previous.file === file.filename) || file.yanked !== false
			|| file.size !== admitted.bytes || record(file.digests).sha256 !== admitted.sha256
			|| typeof file.url !== 'string') throw new Error('Public Python archive differs from exact candidate');
		const format = admitted.file.endsWith('.whl') ? 'wheel' : 'sdist';
		if (file.packagetype !== (format === 'wheel' ? 'bdist_wheel' : 'sdist')) throw new Error('Public Python archive format mismatch');
		validatePythonArchiveUrl(file.url, admitted.file);
		files.push({ ...admitted, url: file.url, format });
	}
	return files;
}
export async function observePypiVersion(version: string, archives: readonly PythonArchive[], read: RegistryRead = fetch): Promise<PypiVersionObservation> {
	const pep = verifyPythonArchiveInventory(archives, version);
	const metadataUrl = `${PYPI_METADATA}/${pep}/json`;
	try {
		const metadata = await readPublicMetadata(metadataUrl, read);
		const files = parsePypiVersion(metadata.document, version, archives);
		const missing = archives.filter(file => !files.some(actual => actual.file === file.file)).map(file => file.file);
		return { status: missing.length ? 'partial' : 'verified', version, pep440Version: pep,
			metadataUrl, metadataSha256: metadata.bodySha256, files, missing };
	} catch (error) {
		if (!(error instanceof ComposerMetadataError) || error.status !== 'not-indexed') throw error;
		return { status: 'absent', version, pep440Version: pep, metadataUrl, metadataSha256: null, files: [], missing: archives.map(file => file.file) };
	}
}
/** The published metadata hash alone is insufficient: measure the exact public artifact bytes too. */
export async function readPypiArchive(archive: PublicPythonArchive, read: RegistryRead = fetch): Promise<Buffer> {
	validatePythonArchiveUrl(archive.url, archive.file);
	if (!SHA.test(archive.sha256) || !Number.isSafeInteger(archive.bytes) || archive.bytes < 1 || archive.bytes > MAX_ARCHIVE_BYTES) throw new Error('Invalid bounded Python archive');
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 60_000);
	let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
	try {
		const response = await read(archive.url, { method: 'GET', redirect: 'error', credentials: 'omit', signal: controller.signal,
			headers: { accept: 'application/octet-stream', 'cache-control': 'no-cache' } });
		if (response.status !== 200 || (response.url && response.url !== archive.url)) throw new Error('Public Python archive unavailable');
		reader = response.body?.getReader();
		if (!reader) throw new Error('Public Python archive body missing');
		const chunks: Uint8Array[] = [];
		let size = 0;
		for (;;) {
			const part = await reader.read();
			if (part.done) break;
			size += part.value.byteLength;
			if (size > archive.bytes || chunks.length >= 65536) throw new Error('Public Python archive exceeds bound');
			chunks.push(part.value);
		}
		const bytes = Buffer.concat(chunks);
		if (bytes.length !== archive.bytes || createHash('sha256').update(bytes).digest('hex') !== archive.sha256) throw new Error('Public Python archive integrity mismatch');
		return bytes;
	} catch { throw new Error('Public Python archive unavailable or inconsistent'); }
	finally { await reader?.cancel().catch(() => undefined); clearTimeout(timer); }
}
