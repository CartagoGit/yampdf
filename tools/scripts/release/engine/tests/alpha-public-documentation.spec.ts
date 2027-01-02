import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openRepositoryFixture } from '../../../cache/repository-cache.service.ts';
import { projectRubyReadme } from '../../../package/ruby-registry-candidate.script.ts';
import { projectNpmReadme } from '../../../package/npm-package-readme.service.ts';
import { observeAlphaPublicDocumentation, type PackageDocumentationInput } from '../alpha-public-documentation.service.ts';
import { ROOT } from '../git.helper.ts';

const digest = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
const commit = 'a'.repeat(40);
const sdkPath = 'product/yampdf/bindings/ts';
const repo = 'https://github.com/CartagoGit/yampdf';
const pages = 'https://cartagogit.github.io/yampdf/downloads/ts/';
const tarball = 'https://registry.npmjs.org/yampdf/-/yampdf-0.18.2.tgz';
const metadata = 'https://registry.npmjs.org/yampdf/0.18.2';
const integrity = 'sha512-YQ==';
const sourceDocumentation = `[TypeScript SDK source](${repo}/tree/main/${sdkPath})\n[Install](${pages})\n`;

function fixture(packaged = projectNpmReadme(sourceDocumentation, commit), source = sourceDocumentation) {
	const owned = openRepositoryFixture(ROOT);
	mkdirSync(join(owned.path, 'package'));
	writeFileSync(join(owned.path, 'package/README.md'), packaged);
	const archive = execFileSync('tar', ['-czf', '-', 'package'], { cwd: owned.path });
	const input: PackageDocumentationInput = {
	 id: 'ts', registry: 'npm', packageName: 'yampdf', version: '0.18.2', componentTag: 'ts/v0.18.2', componentCommit: commit,
	 sdkPath, documentationPath: `${sdkPath}/README.md`, sourceDocumentation: source,
	 receipt: { bytes: archive.length, sha256: digest(archive), integrity, tarball },
	};
	const requests: { url: string; method: string | undefined }[] = [];
	const fake = (pageStatus = 200, archiveBytes = archive) => (async (request: string, init?: RequestInit) => {
		requests.push({ url: request, method: init?.method });
		expect(init?.credentials).toBe('omit');
		if (request === metadata) return Response.json({ name: 'yampdf', version: input.version, dist: { integrity, tarball } });
		if (request === tarball) return new Response(archiveBytes);
		if (request === pages) return new Response(null, { status: pageStatus });
		throw new Error('Unexpected public documentation URL');
	}) as typeof fetch;
	return { ...owned, input, requests, fake, archive };
}

test('the live npm observer binds the verified tarball, tagged SDK source and working Pages link', async () => {
	const f = fixture();
	try {
		const evidence = await observeAlphaPublicDocumentation(f.input, f.path, f.fake());
		expect(evidence).toMatchObject({ origin: tarball, artifactSha256: digest(f.archive),
			pagesUrl: pages, sourceUrl: `${repo}/tree/${commit}/${sdkPath}`, sourceSha256: digest(sourceDocumentation) });
		expect(evidence.registryProofSha256).toMatch(/^[a-f0-9]{64}$/u);
		expect(f.requests.at(-1)).toEqual({ url: pages, method: 'HEAD' });
	} finally { f.dispose(); }
});

test('wrong archive hashes, unsafe URLs and unavailable Pages fail without a qualified observation', async () => {
	const f = fixture();
	try {
		await expect(observeAlphaPublicDocumentation(f.input, f.path, f.fake(200, Buffer.alloc(f.archive.length))))
			.rejects.toThrow('differs from the verified receipt');
		const foreign = { ...f.input, receipt: { ...f.input.receipt, tarball: 'https://other.invalid/file.tgz' } };
		await expect(observeAlphaPublicDocumentation(foreign, f.path, f.fake())).rejects.toThrow('metadata differs');
		await expect(observeAlphaPublicDocumentation(f.input, f.path, f.fake(404))).rejects.toThrow('page returned HTTP 404');
	} finally { f.dispose(); }
});

test('old public documentation is observable but cannot qualify without the exact SDK source link', async () => {
	const old = `[YamPdf](${repo})\n[Install](${pages})\n`;
	const f = fixture(old, old);
	try {
		await expect(observeAlphaPublicDocumentation(f.input, f.path, f.fake())).rejects.toThrow('exact SDK source link');
		expect(f.requests.some(({ url }) => url === pages)).toBe(false);
	} finally { f.dispose(); }
});

test('an archive with altered documentation cannot qualify even when the receipt describes those bytes', async () => {
	const f = fixture(projectNpmReadme(sourceDocumentation, commit).replace(commit, 'b'.repeat(40)));
	try {
		await expect(observeAlphaPublicDocumentation(f.input, f.path, f.fake())).rejects.toThrow('exact certified SDK source');
	} finally { f.dispose(); }
});

test('Go documentation uses exact versioned proxy metadata and a public versioned package page', async () => {
	const owned = openRepositoryFixture(ROOT);
	try {
		const sdkPath = 'product/yampdf/bindings/go';
		const module = `github.com/CartagoGit/yampdf/${sdkPath}`;
		const member = `${module}@v0.2.11/README.md`;
		const source = '[Go setup](https://cartagogit.github.io/yampdf/downloads/go/)\n';
		mkdirSync(dirname(join(owned.path, member)), { recursive: true });
		writeFileSync(join(owned.path, member), source);
		const archive = execFileSync('zip', ['-q', '-X', '-', member], { cwd: owned.path });
		const info = JSON.stringify({ Version: 'v0.2.11', Origin: { VCS: 'git', URL: repo, Hash: commit,
			Ref: `refs/tags/${sdkPath}/v0.2.11`, Subdir: sdkPath } });
		const prefix = `https://proxy.golang.org/github.com/%21cartago%21git/yampdf/${sdkPath}/@v/v0.2.11`;
		const providerPage = `https://pkg.go.dev/${module}@v0.2.11`;
		const read = (async (url: string) => {
			if (url === `${prefix}.info`) return new Response(info);
			if (url === `${prefix}.zip`) return new Response(archive);
			if (url === providerPage || url === 'https://cartagogit.github.io/yampdf/downloads/go/') return new Response(null);
			throw new Error('Unapproved Go documentation URL');
		}) as typeof fetch;
		const input = { id: 'go', registry: 'go-modules', packageName: module, version: '0.2.11', componentTag: 'go/v0.2.11',
			componentCommit: commit, sdkPath, documentationPath: `${sdkPath}/README.md`, sourceDocumentation: source,
			receipt: { proxyInfoSha256: digest(info), publicArchive: { sha256: digest(archive), bytes: archive.length } } };
		await expect(observeAlphaPublicDocumentation(input, owned.path, read)).resolves.toMatchObject({
			providerPage, registryMetadataSha256: digest(info), sourceUrl: `${repo}/tree/${commit}/${sdkPath}`,
		});
		await expect(observeAlphaPublicDocumentation({ ...input, componentCommit: 'b'.repeat(40) }, owned.path, read))
			.rejects.toThrow('differs from the certified module source');
	} finally { owned.dispose(); }
});

test('NuGet documentation binds the live catalog commit and SHA-512 to the signed archive receipt', async () => {
	const owned = openRepositoryFixture(ROOT);
	try {
		const sdkPath = 'product/yampdf/bindings/dotnet';
		const pagesUrl = 'https://cartagogit.github.io/yampdf/downloads/dotnet/';
		const source = `[.NET setup](${pagesUrl})\n`;
		const providerPage = 'https://www.nuget.org/packages/YamPdf/0.2.11';
		const versionUrl = 'https://api.nuget.org/v3/registration5-semver1/yampdf/0.2.11.json';
		const catalogEntry = 'https://api.nuget.org/v3/catalog0/data/2026.12.28.01.47.08/yampdf.0.2.11.json';
		const packageContent = 'https://api.nuget.org/v3-flatcontainer/yampdf/0.2.11/yampdf.0.2.11.nupkg';
		writeFileSync(join(owned.path, 'README.md'), source);
		const archive = execFileSync('zip', ['-q', '-X', '-', 'README.md'], { cwd: owned.path });
		const catalog = { id: 'YamPdf', version: '0.2.11', repository: { type: 'git', url: repo, commit },
			packageHashAlgorithm: 'SHA512', packageHash: createHash('sha512').update(archive).digest('base64') };
		const read = (entry = catalog) => (async (url: string) => {
			if (url === versionUrl) return Response.json({ catalogEntry, packageContent });
			if (url === catalogEntry) return Response.json(entry);
			if (url === packageContent) return new Response(archive);
			if (url === providerPage || url === pagesUrl) return new Response(null);
			throw new Error('Unapproved NuGet documentation URL');
		}) as typeof fetch;
		const input = { id: 'dotnet', registry: 'nuget.org', packageName: 'YamPdf', version: '0.2.11', componentTag: 'dotnet/v0.2.11',
			componentCommit: commit, sdkPath, documentationPath: `${sdkPath}/src/README.md`, sourceDocumentation: source,
			receipt: { publicArchive: { sha256: digest(archive), bytes: archive.length } } };
		await expect(observeAlphaPublicDocumentation(input, owned.path, read())).resolves.toMatchObject({
			providerPage, sourceUrl: `${repo}/tree/${commit}/${sdkPath}`,
		});
		await expect(observeAlphaPublicDocumentation(input, owned.path, read({ ...catalog, packageHash: 'wrong' })))
			.rejects.toThrow('does not bind the archive');
	} finally { owned.dispose(); }
});

test('Ruby documentation requires exact public gem metadata and the matching hosted README bytes', async () => {
	const owned = openRepositoryFixture(ROOT);
	try {
		const sdkPath = 'product/yampdf/bindings/ruby';
		const pagesUrl = 'https://cartagogit.github.io/yampdf/downloads/ruby/';
		const sourceUrl = `${repo}/tree/${commit}/${sdkPath}`;
		const source = `[Ruby setup](${pagesUrl})
[Contract](${repo}/blob/main/product/yampdf/core/contract/job.schema.json)
`;
		const metadata = 'https://rubygems.org/api/v2/rubygems/yampdf/versions/0.1.1.json?platform=ruby';
		const origin = 'https://rubygems.org/gems/yampdf-0.1.1.gem';
		const provider = 'https://rubygems.org/gems/yampdf/versions/0.1.1';
		writeFileSync(join(owned.path, 'README.md'), projectRubyReadme(source, commit));
		execFileSync('tar', ['-czf', 'data.tar.gz', 'README.md'], { cwd: owned.path });
		const archive = execFileSync('tar', ['-cf', '-', 'data.tar.gz'], { cwd: owned.path });
		const sha = digest(archive);
		const read = (declaredSource = sourceUrl) => (async (url: string) => {
			if (url === metadata) return Response.json({ name: 'yampdf', platform: 'ruby', version: '0.1.1', sha,
				source_code_uri: declaredSource, yanked: false });
			if (url === origin) return new Response(archive);
			if (url === provider || url === pagesUrl) return new Response(null);
			throw new Error('Unapproved Ruby documentation URL');
		}) as typeof fetch;
		const input = { id: 'ruby', registry: 'rubygems', packageName: 'yampdf', version: '0.1.1', componentTag: 'ruby/v0.1.1',
			componentCommit: commit, sdkPath, documentationPath: `${sdkPath}/README.md`, sourceDocumentation: source,
			receipt: { publicArchive: { sha256: sha, bytes: archive.length } } };
		await expect(observeAlphaPublicDocumentation(input, owned.path, read())).resolves.toMatchObject({ providerPage: provider, sourceUrl });
		await expect(observeAlphaPublicDocumentation(input, owned.path, read(`${repo}/tree/main/${sdkPath}`))).rejects.toThrow('differs from the admitted package');
	} finally { owned.dispose(); }
});

test('declared Java package documentation must be present in the exact Maven JAR', async () => {
	const owned = openRepositoryFixture(ROOT);
	try {
		const sdkPath = 'product/yampdf/bindings/java';
		const pagesUrl = 'https://cartagogit.github.io/yampdf/downloads/java/';
		const sourceUrl = `${repo}/tree/${commit}/${sdkPath}`;
		const source = 'Install from Maven Central.\n';
		const pom = `<project><groupId>io.github.cartagogit</groupId><artifactId>yampdf-java</artifactId><version>0.3.7</version><url>${pagesUrl}</url><scm><url>${sourceUrl}</url></scm></project>`;
		const base = 'https://repo.maven.apache.org/maven2/io/github/cartagogit/yampdf-java/0.3.7/yampdf-java-0.3.7';
		mkdirSync(join(owned.path, 'META-INF'));
		const pack = (text: string) => {
			writeFileSync(join(owned.path, 'META-INF/README.md'), text);
			return execFileSync('zip', ['-q', '-X', '-', 'META-INF/README.md'], { cwd: owned.path });
		};
		const jar = pack(source);
		const input = { id: 'java', registry: 'maven-central', packageName: 'io.github.cartagogit:yampdf-java',
			version: '0.3.7', componentTag: 'java/v0.3.7', componentCommit: commit, sdkPath,
			documentationPath: `${sdkPath}/README.md`, sourceDocumentation: source, declaresPackageReadme: true,
			receipt: { archives: [
				{ name: 'yampdf-java-0.3.7.jar', bytes: jar.length, sha256: digest(jar) },
				{ name: 'yampdf-java-0.3.7.pom', bytes: Buffer.byteLength(pom), sha256: digest(pom) },
			] } };
		const read = (bytes = jar) => (async (url: string) => {
			if (url === `${base}.pom`) return new Response(pom);
			if (url === `${base}.jar`) return new Response(bytes);
			if (url === pagesUrl) return new Response(null);
			throw new Error('Unapproved Maven documentation URL');
		}) as typeof fetch;
		await expect(observeAlphaPublicDocumentation(input, owned.path, read())).resolves.toMatchObject({
			origin: `${base}.jar`, artifactSha256: digest(jar), registryMetadataSha256: digest(pom),
		});
		const altered = pack('Stale packaged guide.\n');
		await expect(observeAlphaPublicDocumentation({ ...input, receipt: { archives: [
			{ name: 'yampdf-java-0.3.7.jar', bytes: altered.length, sha256: digest(altered) },
			input.receipt.archives[1],
		] } }, owned.path, read(altered))).rejects.toThrow('differs from its tagged Java SDK documentation');
		await expect(observeAlphaPublicDocumentation({ ...input, declaresPackageReadme: false }, owned.path, read()))
			.resolves.toMatchObject({ origin: `${base}.pom`, artifactSha256: digest(pom) });
	} finally { owned.dispose(); }
});

test.each([
	{ id: 'core', registry: 'crates.io', path: 'product/yampdf/core' },
	{ id: 'python', registry: 'pypi', path: 'product/yampdf/bindings/python' },
])('public $id documentation requires exact source archive content and any wheel metadata', async ({ id, registry, path }) => {
	const owned = openRepositoryFixture(ROOT);
	try {
		const page = `https://cartagogit.github.io/yampdf/downloads/${id}/`;
		const source = `[SDK](${repo}/tree/main/${path})\n[Install](${page})\n`;
		const projected = source.replace('/tree/main/', `/tree/${commit}/`);
		const name = 'yampdf-0.17.2';
		const sourceFile = name + (id === 'core' ? '.crate' : '.tar.gz');
		const wheelFile = `${name}-py3-none-any.whl`;
		const host = 'https://files.pythonhosted.org/packages/aa/bb/abcd/';
		const sourceUrl = id === 'core' ? `https://static.crates.io/crates/yampdf/${sourceFile}` : host + sourceFile;
		mkdirSync(join(owned.path, name));
		mkdirSync(join(owned.path, `${name}.dist-info`));
		const verify = (readme: string, metadataSource = commit) => {
			writeFileSync(join(owned.path, name, 'README.md'), readme);
			const archive = execFileSync('tar', ['-czf', '-', name], { cwd: owned.path });
			writeFileSync(join(owned.path, `${name}.dist-info/METADATA`),
				`Project-URL: SDK source, ${repo}/tree/${metadataSource}/${path}\n\n${projected}`);
			const wheel = id === 'python' ? execFileSync('zip', ['-q', '-', `${name}.dist-info/METADATA`], { cwd: owned.path }) : undefined;
			const receipt = id === 'core' ? { archiveBytes: archive.length, archiveSha256: digest(archive) } : {
				pep440Version: '0.17.2', files: [
					{ format: 'sdist', file: sourceFile, url: sourceUrl, bytes: archive.length, sha256: digest(archive) },
					{ format: 'wheel', file: wheelFile, url: host + wheelFile, bytes: wheel!.length, sha256: digest(wheel!) },
				],
			};
			const read = (async (url: string) => {
				if (url === sourceUrl) return new Response(archive);
				if (url === host + wheelFile && wheel) return new Response(wheel);
				if (url === page) return new Response(null);
				throw new Error(`Unexpected package URL ${url}`);
			}) as typeof fetch;
			return observeAlphaPublicDocumentation({
				id, registry, packageName: 'yampdf', version: '0.17.2', componentTag: `${id}/v0.17.2`, componentCommit: commit,
				sdkPath: path, documentationPath: `${path}/README.md`, sourceDocumentation: source, receipt,
			}, owned.path, read);
		};
		expect(await verify(projected)).toMatchObject({ origin: sourceUrl, pagesUrl: page, sourceUrl: `${repo}/tree/${commit}/${path}` });
		await expect(verify(projected + 'changed')).rejects.toThrow('README differs');
		if (id === 'python') await expect(verify(projected, 'main')).rejects.toThrow('metadata differs');
	} finally { owned.dispose(); }
});
