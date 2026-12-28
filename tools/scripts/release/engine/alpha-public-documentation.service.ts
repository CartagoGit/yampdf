import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CANONICAL_RELEASE_REPOSITORY } from '../../../../libs/package-downloads/downloads.model.ts';
import { nativeSdkReleaseAsset } from '../../../../libs/package-downloads/native-distribution.service.ts';
import { mavenRepositoryPath, parseMavenPomCoordinates } from '../../../../libs/native/maven-coordinates.helper.ts';
import { hasPackageSourceLink, projectPackageReadme, verifyPythonPackageMetadata } from '../../package/package-source-link.service.ts';
import { verifyNpmReadme } from '../../package/npm-package-readme.service.ts';
import { inspectPublicRubyGem } from '../../package/ruby-default-proof.script.ts';
import { projectRubyReadme, rubyVersionFromLedger } from '../../package/ruby-registry-candidate.script.ts';
import { normalizedPhpVersion, readComposerMetadata, readPublicMetadata } from './composer-metadata.service.ts';
import type { AlphaDocumentationObservation } from './alpha-distribution-gate.service.ts';

const repository = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}`;
const pages = 'https://cartagogit.github.io/yampdf/';
const maximumArchive = 16 * 1024 * 1024;
const maximumDocument = 256 * 1024;
const downloadHosts = new Set(['release-assets.githubusercontent.com', 'objects.githubusercontent.com']);
const versionPattern = /^[0-9]+\.[0-9]+\.[0-9]+(?:-(?:alpha|beta)\.[0-9]+)?$/u;
const sha256Pattern = /^[a-f0-9]{64}$/u;

export type PackageDocumentationInput = {
	id: string;
	registry: string;
	packageName: string | null;
	version: string;
	componentTag: string;
	componentCommit: string;
	sdkPath: string;
	documentationPath: string;
	declaresPackageReadme?: boolean;
	sourceDocumentation: string;
	receipt: Record<string, unknown>;
	nativeProof?: { archiveUrl: string; archive: unknown };
};

type ArtifactIdentity = { sha256: string; bytes: number };
type DocumentationContent = {
	text: string;
	origin: string;
	artifactSha256: string;
	registryMetadataSha256?: string;
	providerPage?: string;
	sourceFromMetadata?: boolean;
	certifiedSourceUrl?: string;
};
type Request = typeof fetch;
const digest = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
const record = (input: unknown): Record<string, unknown> =>
	input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {};

function identity(value: unknown): ArtifactIdentity {
	const { bytes, sha256 } = record(value);
	if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > maximumArchive
		|| typeof sha256 !== 'string' || !sha256Pattern.test(sha256)) throw new Error('Public receipt has no bounded archive identity');
	return { bytes, sha256 };
}

/** Read public bytes with an explicit size limit and a single allowlisted redirect. */
async function boundedArchive(
	url: string, limit: number, read: Request, allowedRedirect?: (destination: URL) => boolean,
): Promise<Buffer> {
	const options = { signal: AbortSignal.timeout(30_000), redirect: 'manual', credentials: 'omit' } as const;
	let response = await read(url, options);
	if (allowedRedirect && response.status === 302) {
		const location = response.headers.get('location');
		await response.body?.cancel();
		const destination = location && new URL(location);
		if (!destination || destination.protocol !== 'https:' || destination.port || destination.username || destination.password
			|| !allowedRedirect(destination)) throw new Error('Unapproved package documentation archive redirect');
		response = await read(destination.href, options);
	}
	const reader = response.body?.getReader();
	try {
		if (response.status !== 200 || !reader) throw new Error(`Public package documentation archive returned HTTP ${response.status}`);
		const chunks: Uint8Array[] = [];
		let count = 0;
		for (;;) {
			const next = await reader.read();
			if (next.done) break;
			count += next.value.byteLength;
			if (count > limit || chunks.length >= 16_384) throw new Error('Package documentation archive exceeds its verified length');
			chunks.push(next.value);
		}
		return Buffer.concat(chunks, count);
	} finally { await reader?.cancel().catch(() => undefined); }
}

async function checkedArchive(url: string, expected: ArtifactIdentity, read: Request, releaseAsset = false): Promise<Buffer> {
	const bytes = await boundedArchive(url, expected.bytes, read,
		releaseAsset ? destination => downloadHosts.has(destination.hostname) : undefined);
	if (bytes.length !== expected.bytes || digest(bytes) !== expected.sha256) {
		throw new Error('Public documentation archive differs from the verified receipt');
	}
	return bytes;
}

function archiveMemberBytes(directory: string, archive: Buffer, format: 'tar' | 'plain-tar' | 'zip', member: string): Buffer {
	if (!/^[\w.\/@!+-]+$/u.test(member) || member.startsWith('-') || member.split('/').includes('..')) {
		throw new Error('Unapproved package documentation member');
	}
	const path = join(directory, `documentation.${format}`);
	writeFileSync(path, archive, { mode: 0o600 });
	const args = format === 'zip' ? ['-p', path, member] : [format === 'tar' ? '-xOzf' : '-xOf', path, '--', member];
	try {
		return execFileSync(format === 'zip' ? 'unzip' : 'tar', args,
			{ timeout: 15_000, maxBuffer: maximumDocument, stdio: ['ignore', 'pipe', 'pipe'] });
	} catch { throw new Error('The exact archive has no valid bounded public documentation member'); }
}

function archiveMember(directory: string, archive: Buffer, format: 'tar' | 'zip', member: string): string {
	return new TextDecoder('utf-8', { fatal: true }).decode(archiveMemberBytes(directory, archive, format, member));
}

async function document(input: PackageDocumentationInput, directory: string, read: Request): Promise<DocumentationContent> {
	const { id, version, packageName, componentCommit, sourceDocumentation, receipt } = input;
	const fromArchive = async (url: string, expected: ArtifactIdentity, format: 'tar' | 'zip', member: string, releaseAsset = false) => ({
		text: archiveMember(directory, await checkedArchive(url, expected, read, releaseAsset), format, member),
		origin: url, artifactSha256: expected.sha256,
	});
	switch (input.registry) {
		case 'npm': {
			const expected = identity(receipt);
			const url = `https://registry.npmjs.org/yampdf/-/yampdf-${version}.tgz`;
			const metadata = await readPublicMetadata(`https://registry.npmjs.org/yampdf/${version}`, read);
			const raw = metadata.document;
			const dist = record(raw.dist);
			if (raw.name !== packageName || raw.version !== version || receipt.tarball !== url || dist.tarball !== url
				|| typeof receipt.integrity !== 'string' || receipt.integrity !== dist.integrity) {
				throw new Error('Public npm metadata differs from the exact published package');
			}
			const result = await fromArchive(url, expected, 'tar', 'package/README.md');
			verifyNpmReadme(sourceDocumentation, componentCommit, () => result.text);
			return { ...result, registryMetadataSha256: metadata.bodySha256 };
		}
		case 'crates.io':
			return fromArchive(`https://static.crates.io/crates/yampdf/yampdf-${version}.crate`,
				identity({ sha256: receipt.archiveSha256, bytes: receipt.archiveBytes }), 'tar', `yampdf-${version}/README.md`);
		case 'pypi': {
			const { pep440Version } = receipt;
			if (typeof pep440Version !== 'string' || !/^[0-9]+\.[0-9]+\.[0-9]+(?:(?:a|b)[0-9]+)?$/u.test(pep440Version)) {
				throw new Error('Public PyPI receipt is missing the exact package version');
			}
			const name = `yampdf-${pep440Version}`;
			const files = Array.isArray(receipt.files) ? receipt.files.map(record) : [];
			const artifact = (format: 'sdist' | 'wheel', file: string) => {
				const matches = files.filter(item => item.format === format);
				const entry = matches[0];
				if (matches.length !== 1 || entry?.file !== file || typeof entry.url !== 'string') {
					throw new Error(`Public PyPI receipt is missing the exact ${format}`);
				}
				const url = new URL(entry.url);
				if (url.origin !== 'https://files.pythonhosted.org' || url.search || url.hash || url.username || url.password
					|| !/^\/packages\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]+\/[^/]+$/u.test(url.pathname)
					|| url.pathname.split('/').at(-1) !== file) throw new Error('Unexpected public PyPI archive URL');
				return { url: url.href, identity: identity(entry) };
			};
			const sdist = artifact('sdist', `${name}.tar.gz`);
			const source = await fromArchive(sdist.url, sdist.identity, 'tar', `${name}/README.md`);
			if (!hasPackageSourceLink(sourceDocumentation, input.sdkPath)) return source;
			const wheel = artifact('wheel', `${name}-py3-none-any.whl`);
			const metadata = archiveMember(directory, await checkedArchive(wheel.url, wheel.identity, read), 'zip', `${name}.dist-info/METADATA`);
			verifyPythonPackageMetadata(metadata, projectPackageReadme(sourceDocumentation, input.sdkPath, componentCommit), input.sdkPath, componentCommit);
			return { ...source, registryMetadataSha256: digest(metadata) };
		}
		case 'go-modules': {
			const module = `github.com/${CANONICAL_RELEASE_REPOSITORY}/${input.sdkPath}`;
			if (packageName !== module) throw new Error('Unexpected certified Go module documentation scope');
			const path = module.replace(/[A-Z]/gu, char => `%21${char.toLowerCase()}`);
			const origin = `https://proxy.golang.org/${path}/@v/v${version}`;
			const info = await readPublicMetadata(`${origin}.info`, read);
			const source = record(info.document.Origin);
			if (info.bodySha256 !== receipt.proxyInfoSha256 || info.document.Version !== `v${version}`
				|| source.VCS !== 'git' || source.URL !== repository || source.Hash !== componentCommit
				|| source.Subdir !== input.sdkPath || source.Ref !== `refs/tags/${input.sdkPath}/v${version}`) {
				throw new Error('Public Go proxy metadata differs from the certified module source');
			}
			const archive = await fromArchive(`${origin}.zip`, identity(receipt.publicArchive),
				'zip', `${module}@v${version}/README.md`);
			return { ...archive, registryMetadataSha256: info.bodySha256, providerPage: `https://pkg.go.dev/${module}@v${version}`,
				certifiedSourceUrl: `${repository}/tree/${componentCommit}/${input.sdkPath}` };
		}
		case 'nuget.org': {
			if (packageName !== 'YamPdf') throw new Error('Unexpected certified NuGet package');
			const fileVersion = version.toLowerCase();
			const url = `https://api.nuget.org/v3-flatcontainer/yampdf/${fileVersion}/yampdf.${fileVersion}.nupkg`;
			const registration = (await readPublicMetadata(`https://api.nuget.org/v3/registration5-semver1/yampdf/${fileVersion}.json`, read)).document;
			if (registration.packageContent !== url || typeof registration.catalogEntry !== 'string'
				|| !/^https:\/\/api\.nuget\.org\/v3\/catalog0\/data\/[0-9.]+\/yampdf\.[a-z0-9.-]+\.json$/u.test(registration.catalogEntry)) {
				throw new Error('Public NuGet registration differs from the certified package');
			}
			const metadata = await readPublicMetadata(registration.catalogEntry, read);
			const source = record(metadata.document.repository);
			const expected = identity(receipt.publicArchive);
			const archive = await checkedArchive(url, expected, read);
			if (metadata.document.id !== packageName || metadata.document.version !== version
				|| source.type !== 'git' || source.url !== repository || source.commit !== componentCommit
				|| metadata.document.packageHashAlgorithm !== 'SHA512'
				|| metadata.document.packageHash !== createHash('sha512').update(archive).digest('base64')) {
				throw new Error('Public NuGet catalog does not bind the archive to the certified SDK source');
			}
			return { text: archiveMember(directory, archive, 'zip', 'README.md'), origin: url, artifactSha256: expected.sha256,
				registryMetadataSha256: metadata.bodySha256, providerPage: `https://www.nuget.org/packages/YamPdf/${fileVersion}`,
				certifiedSourceUrl: `${repository}/tree/${componentCommit}/${input.sdkPath}` };
		}
		case 'maven-central': {
			if (!packageName) throw new Error('Missing certified Maven coordinates');
			const name = `${packageName.split(':')[1]}-${version}.pom`;
			const archives = Array.isArray(receipt.archives) ? receipt.archives.map(record) : [];
			const expected = identity(archives.find(archive => archive.name === name));
			const url = `https://repo.maven.apache.org/maven2/${mavenRepositoryPath(packageName, version)}/${name}`;
			const pom = new TextDecoder('utf-8', { fatal: true }).decode(await checkedArchive(url, expected, read));
			const coordinates = parseMavenPomCoordinates(pom);
			if (coordinates.packageName !== packageName || coordinates.version !== version) throw new Error('Public Maven POM has different coordinates');
			if (!input.declaresPackageReadme) return { text: pom, origin: url, artifactSha256: expected.sha256, sourceFromMetadata: true };
			const jarName = name.replace(/\.pom$/u, '.jar');
			const jar = identity(archives.find(archive => archive.name === jarName));
			const jarUrl = `https://repo.maven.apache.org/maven2/${coordinates.path}/${jarName}`;
			const packaged = archiveMember(directory, await checkedArchive(jarUrl, jar, read), 'zip', 'META-INF/README.md');
			if (packaged !== sourceDocumentation) throw new Error('Public Maven JAR README differs from its tagged Java SDK documentation');
			return { text: pom, origin: jarUrl, artifactSha256: jar.sha256,
				registryMetadataSha256: expected.sha256, sourceFromMetadata: true };
		}
		case 'packagist': {
			const metadata = await readComposerMetadata(read);
			if (metadata.versions.get(normalizedPhpVersion(version))?.sourceReference !== componentCommit) {
				throw new Error('Public Packagist metadata has a different source identity');
			}
			const packages = record(metadata.document.packages)[String(packageName)];
			if (!Array.isArray(packages)) throw new Error('Packagist package metadata is unavailable');
			let homepage: unknown;
			let matched = false;
			for (const versionEntry of packages.map(record)) {
				if (metadata.document.minified === undefined || 'homepage' in versionEntry) homepage = versionEntry.homepage;
				if (versionEntry.version === version || versionEntry.version === `v${version}`) {
					matched = true;
					break;
				}
			}
			if (!matched || typeof homepage !== 'string' || !homepage.startsWith(pages)) throw new Error('Packagist release lacks its public documentation link');
			const origin = `https://api.github.com/repos/${CANONICAL_RELEASE_REPOSITORY}/zipball/${componentCommit}`;
			const archive = await boundedArchive(origin, maximumArchive, read, destination =>
				destination.origin === 'https://codeload.github.com' && !destination.search && !destination.hash
				&& destination.pathname === `/${CANONICAL_RELEASE_REPOSITORY}/legacy.zip/${componentCommit}`);
			const name = `CartagoGit-yampdf-${componentCommit.slice(0, 7)}/${input.documentationPath}`;
			const text = archiveMember(directory, archive, 'zip', name);
			if (!text.includes(homepage)) throw new Error('Packagist and the exact distributed README have different documentation links');
			return { text, origin, artifactSha256: digest(archive), registryMetadataSha256: metadata.bodySha256,
				providerPage: `https://packagist.org/packages/yampdf/yampdf#${version}`,
				certifiedSourceUrl: `${repository}/blob/${componentCommit}/${input.documentationPath}` };
		}
		case 'rubygems': {
			if (packageName !== 'yampdf') throw new Error('Unexpected certified RubyGems package');
			const expected = identity(receipt.publicArchive);
			const gemVersion = rubyVersionFromLedger(version);
			const source = `${repository}/tree/${componentCommit}/${input.sdkPath}`;
			const metadata = await inspectPublicRubyGem(gemVersion, expected.sha256, source, read);
			const origin = `https://rubygems.org/gems/yampdf-${gemVersion}.gem`;
			const gem = await checkedArchive(origin, expected, read);
			const data = archiveMemberBytes(directory, gem, 'plain-tar', 'data.tar.gz');
			return { text: archiveMember(directory, data, 'tar', 'README.md'), origin,
				artifactSha256: expected.sha256, registryMetadataSha256: metadata.metadataSha256, certifiedSourceUrl: source, providerPage: `https://rubygems.org/gems/yampdf/versions/${gemVersion}` };
		}
		case 'native-archive': {
			const asset = nativeSdkReleaseAsset({ version, componentTag: input.componentTag, componentCommit },
				CANONICAL_RELEASE_REPOSITORY, 'linux-x64-glibc');
			const name = asset.filename.slice(0, -7);
			const url = asset.downloadUrl;
			if (input.nativeProof?.archiveUrl !== url) throw new Error('No verified public native archive for documentation');
			return fromArchive(url, identity(input.nativeProof.archive), 'tar', `${name}/README.md`, true);
		}
		default:
			throw new Error(`Public package documentation observer is unavailable for ${id}`);
	}
}

/** Qualify the public documentation against exact registry bytes and the committed SDK source. */
export async function observeAlphaPublicDocumentation(
	input: PackageDocumentationInput, directory: string, read: Request = fetch,
): Promise<AlphaDocumentationObservation & { origin: string; pagesUrl: string; sourceUrl: string }> {
	const { id, registry, version, componentCommit, componentTag, sdkPath, documentationPath, sourceDocumentation } = input;
	if (!versionPattern.test(version) || !/^[a-f0-9]{40}$/u.test(componentCommit) || !/^[a-z0-9-]+$/u.test(id)
		|| !/^[\w./-]+$/u.test(sdkPath) || !/^[\w./-]+$/u.test(componentTag)) throw new Error('Invalid exact SDK documentation identity');
	const content = await document(input, directory, read);
	if (content.text.length > maximumDocument) throw new Error('Public package documentation exceeds its bound');
	if (!content.sourceFromMetadata && registry !== 'native-archive') {
		let expected = sourceDocumentation;
		if (['npm', 'crates.io', 'pypi'].includes(registry) && hasPackageSourceLink(sourceDocumentation, sdkPath)) {
			expected = projectPackageReadme(sourceDocumentation, sdkPath, componentCommit);
		}
		if (registry === 'rubygems') expected = projectRubyReadme(sourceDocumentation, componentCommit);
		if (content.text !== expected) throw new Error('Public README differs from its tagged SDK documentation');
	}
	const links = [...content.text.matchAll(/https:\/\/[^\s)<>"'`]+/gu)].map(match => match[0]);
	const canonicalPages = registry === 'native-archive' ? `${pages}distribution/` : `${pages}downloads/${id}/`;
	const pagesUrl = links.find(url => url === canonicalPages || url === canonicalPages.slice(0, -1));
	const nativeHeader = `${repository}/blob/${componentCommit}/${sdkPath}/include/yampdf.h`;
	const sourceUrl = content.certifiedSourceUrl ?? links.find(url => url === `${repository}/tree/${componentCommit}/${sdkPath}`
		|| url === `${repository}/tree/${componentTag}/${sdkPath}`
		|| url === `${repository}/blob/${componentCommit}/${documentationPath}`
		|| (registry === 'native-archive' && url === nativeHeader));
	if (!pagesUrl || !sourceUrl) throw new Error('Public documentation is missing its canonical Pages or exact SDK source link');
	const page = await read(canonicalPages, { method: 'HEAD', redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15_000) });
	await page.body?.cancel();
	if (page.status !== 200) throw new Error(`Public SDK documentation page returned HTTP ${page.status}`);
	if (content.providerPage) {
		const provider = await read(content.providerPage, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15_000) });
		await provider.body?.cancel();
		if (provider.status !== 200) throw new Error(`Public package documentation page returned HTTP ${provider.status}`);
	}
	const observation = { origin: content.origin, artifactSha256: content.artifactSha256,
		registryMetadataSha256: content.registryMetadataSha256, providerPage: content.providerPage,
		documentationSha256: digest(content.text), pagesUrl: canonicalPages, sourceUrl };
	return { ...observation, sourceSha256: digest(sourceDocumentation), registryProofSha256: digest(JSON.stringify(observation)) };
}
