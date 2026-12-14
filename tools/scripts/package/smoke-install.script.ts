#!/usr/bin/env bun
// YamPdf install smoke — extracts the slim TAR to a temp dir
// OUTSIDE the repo and proves: packaged worker renders a real PDF with an
// explicitly provisioned engine, slim without engine fails honestly with
// ENGINE_UNAVAILABLE, checksums verify, no repo-root dependency.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, copyFileSync, rmSync, existsSync, readFileSync, readlinkSync, symlinkSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { buildMergeBytesExample } from '../../../libs/capabilities/sdk-source.registry.ts';
import { provisionLanguageRuntimeProfiles } from './language-runtime-provision.service.ts';

import { nodeConsumerModuleFormats } from './consumer-runtime-smoke.script.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
const NAME = `yampdf-linux-x64-${pkg.version}-slim`;
const TAR = join(ROOT, 'dist', `${NAME}.tar.gz`);
const TOOLBOX_IMAGE = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
if (!existsSync(TAR)) { console.error(`missing ${TAR}; run build-package.script.ts first`); process.exit(1); }

const ENGINE = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
if (!existsSync(ENGINE)) { console.error('engine not provisioned; run fetch-engine first'); process.exit(1); }

const tmp = mkdtempSync(join(tmpdir(), 'yampdf-install-'));
let failures = 0;
function check(ok: boolean, name: string): void {
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok) failures++;
}

function smokeNodeArchive(packageRoot: string): void {
	const node = process.env.YAMPDF_NODE_RUNTIME ?? 'node';
	const runtime = spawnSync(node, ['-p', 'JSON.stringify({ version: process.version, executable: process.execPath })'], { encoding: 'utf8', timeout: 10_000 });
	if (runtime.status !== 0) throw new Error(`Node executable not found: ${runtime.error ?? runtime.stderr.trim()}`);
	const { version, executable } = JSON.parse(runtime.stdout) as { version: string; executable: string };
	const binding = join(packageRoot, 'bindings/ts');
	const workerLink = readlinkSync(join(binding, 'yampdf-worker'));
	check(workerLink === '../../yampdf-worker', 'TypeScript resolves the TAR worker through a relative package link');
	check(readlinkSync(join(binding, 'libyampdf.so')) === '../../libyampdf.so', 'C ABI library link stays within the TAR');
	for (const type of ['index.d.ts', 'index.d.cts']) {
		check(existsSync(join(binding, 'dist/types', type)), `TypeScript declaration ${type} is bundled`);
	}

	const sassRoot = join(packageRoot, 'runtime/dart-sass/src');
	const manifest = JSON.parse(readFileSync(join(packageRoot, 'core/toolchain/dart-sass.json'), 'utf8'));
	const pin = manifest.targets?.['linux-x64-glibc'];
	if (!pin) throw new Error('Dart Sass manifest has no Linux x64 glibc target');
	for (const [file, expectedBytes, expectedSha256] of [
		['dart', pin.runtimeBytes, pin.runtimeSha256],
		['sass.snapshot', pin.snapshotBytes, pin.snapshotSha256],
		['LICENSE', pin.licenseBytes, pin.licenseSha256],
	] as const) {
		const actual = readFileSync(join(sassRoot, file));
		check(actual.byteLength === expectedBytes, `packaged ${file} matches the canonical Dart Sass size`);
		check(createHash('sha256').update(actual).digest('hex') === expectedSha256, `packaged ${file} matches the canonical Dart Sass checksum`);
	}
	check(/Dart Sass license/.test(readFileSync(join(sassRoot, 'LICENSE'), 'utf8')), 'upstream Dart Sass license is bundled');

	const consumer = join(tmp, 'consumer');
	const emptyPath = join(tmp, 'empty-bin');
	mkdirSync(emptyPath);
	mkdirSync(join(consumer, 'node_modules'), { recursive: true });
	symlinkSync(binding, join(consumer, 'node_modules/yampdf'), 'dir');
	const exercise = `
		assert.equal(process.version, ${JSON.stringify(version)}, 'consumer ran under the probed Node runtime');
		assert.equal(typeof Bun, 'undefined');
		const styles = [
			{type: 'scss', content: '$cut: page; .scss { break-after: $cut; }'},
			{type: 'sass', content: '$cut: page\\n.sass\\n  break-after: $cut\\n'},
		];
		const html = '<p class="scss">SCSS</p><p class="sass">Sass</p><p>Final page</p>';
		writeFileSync('sass.pdf', yampdf.render({ html, styles, size: 'A5' },
			{ enginePath: process.env.YAMPDF_CHROME }));
		assert.equal(yampdf.inspect('sass.pdf').pages, 3, 'both stylesheet forms must cause a page break');
		const published = yampdf.mergeFiles(['sass.pdf', 'sass.pdf'], 'file-merge.pdf', { overwrite: true });
		assert.equal(yampdf.inspect(published).pages, 6, 'file merge publishes both ordered source files');
	`;
	for (const [format, imports] of Object.entries(nodeConsumerModuleFormats)) {
		const test = spawnSync(executable, [`--input-type=${format}`, '-e', imports + exercise], {
			cwd: consumer, encoding: 'utf8', timeout: 120_000,
			env: {
				HOME: consumer, TMPDIR: tmp, PATH: emptyPath, YAMPDF_CHROME: ENGINE,
				...(process.env.YAMPDF_NO_SANDBOX ? { YAMPDF_NO_SANDBOX: process.env.YAMPDF_NO_SANDBOX } : {}),
			},
		});
		check(test.status === 0, `Node ${version} ${format} renders packaged Sass/SCSS and merges local files (${test.stderr?.trim() || test.error || 'three pages'})`);
	}
}

function smokeOfflineWorkerSdks(packageRoot: string, inputDir: string): void {
	const { components } = JSON.parse(readFileSync(join(packageRoot, 'core/contract/compatibility.json'), 'utf8')) as {
		components: Record<string, { version: string }>;
	};
	const hasGo = existsSync(join(packageRoot, 'bindings/go/go.mod'));
	const hasDotnet = existsSync(join(packageRoot, 'bindings/dotnet/src/YamPdf.csproj'));
	const hasJava = existsSync(join(packageRoot, 'bindings/java/lib/yampdf-java.jar'));
	if (hasGo !== Boolean(components.go) || hasDotnet !== Boolean(components.dotnet) || hasJava !== Boolean(components.java)) {
		throw new Error('Packaged SDK sources disagree with the compatibility manifest');
	}
	if (!hasGo && !hasDotnet && !hasJava) return;
	const home = join(tmp, 'worker-sdk-home');
	const worker = join(packageRoot, 'yampdf-worker');
	mkdirSync(home);
	const sdkEnvironment = {
		HOME: home,
		TMPDIR: tmp,
		YAMPDF_HOME: packageRoot,
		YAMPDF_CHROME: '/yampdf-engine/chrome-headless-shell',
		YAMPDF_NO_SANDBOX: '1',
		GOPROXY: 'off',
		GOSUMDB: 'off',
		GOTOOLCHAIN: 'local',
		YAMPDF_GO_TEST_WORKER: worker,
		YAMPDF_GO_TEST_RENDER: '1',
		YAMPDF_DOTNET_TEST_WORKER: worker,
		YAMPDF_WORKER: worker,
		YAMPDF_OFFLINE: '1',
		YAMPDF_SIGNER_CONFIG: 'synthetic-signer-secret',
		YAMPDF_UNRELATED_TEST_MARKER: 'synthetic-unrelated-secret',
		DOTNET_CLI_HOME: home,
		DOTNET_GENERATE_ASPNET_CERTIFICATE: 'false',
		DOTNET_CLI_TELEMETRY_OPTOUT: '1',
		DOTNET_NOLOGO: '1',
	};
	const docker = (cwd: string, args: string[]): string => {
		const result = spawnSync('/usr/bin/docker', [
			'run', '--rm', '--network=none', '--user', `${process.getuid!()}:${process.getgid!()}`,
			'-v', `${tmp}:${tmp}`, '-v', `${dirname(ENGINE)}:/yampdf-engine:ro`, '-w', cwd,
			...Object.entries(sdkEnvironment).flatMap(([key, value]) => ['-e', `${key}=${value}`]),
			TOOLBOX_IMAGE, ...args,
		], { encoding: 'utf8', timeout: 180_000 });
		if (result.status !== 0) {
			throw new Error(`${args.join(' ')} failed: ${result.error ?? `${result.stderr}\n${result.stdout}`}`);
		}
		return result.stdout ?? '';
	};
	const samplePaths = ['first\u2028draft.pdf', 'second\ufeff"é.pdf'];
	const stageExampleInputs = (consumer: string): void => {
		mkdirSync(consumer);
		for (const [index, fixture] of ['first.pdf', 'second.pdf'].entries()) {
			writeFileSync(join(consumer, samplePaths[index]!), readFileSync(join(inputDir, fixture)));
		}
	};
	if (components.go) {
		docker(join(packageRoot, 'bindings/go'), ['go', 'test', '-count=1', './...']);
		check(true, 'extracted Go SDK renders, merges and inspects with the offline worker');
		const consumer = join(tmp, 'go-generated-merge-example');
		stageExampleInputs(consumer);
		writeFileSync(join(consumer, 'main.go'), buildMergeBytesExample('go', samplePaths).source);
		const manifest = readFileSync(join(packageRoot, 'bindings/go/go.mod'), 'utf8');
		const module = /^module\s+(\S+)$/mu.exec(manifest)?.[1];
		if (!module) throw new Error('Extracted Go module has no declared import path');
		writeFileSync(join(consumer, 'go.mod'), `module yampdf-merge-example\n\ngo 1.26\n\nrequire ${module} v0.0.0\n\nreplace ${module} => ${join(packageRoot, 'bindings/go')}\n`);
		docker(consumer, ['go', 'run', '.']);
		check(assertOrderedMerge(join(consumer, 'merged.pdf')), 'generated Go MergeBytes example merges the extracted archive PDFs in order without an engine');
	}
	if (hasJava) {
		const binding = join(packageRoot, 'bindings/java');
		const consumer = join(tmp, 'java-archive-consumer');
		const classes = join(consumer, 'classes');
		stageExampleInputs(consumer);
		mkdirSync(classes);
		const example = buildMergeBytesExample('java', samplePaths);
		writeFileSync(join(consumer, example.entrypoint), example.source);
		const javaPom = readFileSync(join(binding, 'pom.xml'), 'utf8');
		const pomVersion = /<artifactId>yampdf-java<\/artifactId>\s*<version>([^<]+)<\/version>/.exec(javaPom)?.[1];
		check(pomVersion === '0.1.0-SNAPSHOT', 'Java source POM remains a Maven SNAPSHOT');
		const jacksonVersion = /<jackson-core\.version>([^<]+)<\/jackson-core\.version>/.exec(javaPom)?.[1];
		if (!jacksonVersion || !/^\d+\.\d+\.\d+$/.test(jacksonVersion)) throw new Error('Java archive POM must declare a pinned Jackson Core version');
		const classPath = `${join(binding, 'lib/yampdf-java.jar')}:${join(binding, `lib/jackson-core-${jacksonVersion}.jar`)}`;
		docker(consumer, ['javac', '--release', '17', '-proc:none', '-cp', classPath, '-d', classes, example.entrypoint]);
		docker(consumer, ['java', '-cp', `${classes}:${classPath}`, 'Example']);
		const environmentTest = join(consumer, 'YamPdfClientTest.java');
		copyFileSync(join(ROOT, 'product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java'), environmentTest);
		docker(consumer, ['javac', '--release', '17', '-proc:none', '-cp', classPath, '-d', classes, environmentTest]);
		docker(consumer, ['java', '-ea', '-cp', `${classes}:${classPath}`, 'io.yampdf.YamPdfClientTest', '--environment', join(consumer, 'environment-test')]);
		check(true, 'extracted Java JAR preserves allowlisted worker environment and omits signer/unrelated markers');
		check(assertOrderedMerge(join(consumer, 'merged.pdf')), 'external Java consumer uses archive-local JARs and merges the extracted archive PDFs in order without an engine');
		check(existsSync(join(binding, 'lib/licenses/jackson-core/LICENSE')) && existsSync(join(binding, 'lib/licenses/jackson-core/NOTICE')), 'Java archive carries Jackson Core license and notice');
		const manifest = docker(binding, ['unzip', '-p', 'lib/yampdf-java.jar', 'META-INF/MANIFEST.MF']);
		check(manifest.includes(`Implementation-Version: ${components.java!.version}`), 'Java JAR manifest version matches the shared compatibility manifest');
	}
	if (components.dotnet) {
		const binding = join(packageRoot, 'bindings/dotnet');
		const consumer = join(tmp, 'nuget-consumer');
		const packages = join(tmp, 'nuget-feed');
		const emptyFeed = join(tmp, 'empty-nuget-feed');
		const version = `-p:YamPdfReleaseVersion=${components.dotnet.version}`;
		mkdirSync(packages);
		mkdirSync(emptyFeed);
		const copy = spawnSync('cp', ['-R', join(binding, 'smoke'), consumer]);
		if (copy.status !== 0) throw new Error('Could not stage the external NuGet consumer');
		docker(binding, ['dotnet', 'restore', 'src/YamPdf.csproj', '--source', emptyFeed]);
		docker(binding, ['dotnet', 'pack', 'src/YamPdf.csproj', '--no-restore', '-o', packages, version]);
		docker(consumer, ['dotnet', 'restore', 'Consumer.csproj', '--source', packages, '--packages', join(tmp, 'installed-nuget'), version]);
		docker(consumer, ['dotnet', 'run', '--no-restore', '--project', 'Consumer.csproj', version]);
		check(true, 'externally installed NuGet SDK renders, merges and inspects with the offline worker');
		const generatedConsumer = join(tmp, 'nuget-generated-merge-example');
		stageExampleInputs(generatedConsumer);
		writeFileSync(join(generatedConsumer, 'Program.cs'), buildMergeBytesExample('dotnet', samplePaths).source);
		writeFileSync(join(generatedConsumer, 'Consumer.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable><TreatWarningsAsErrors>true</TreatWarningsAsErrors></PropertyGroup><ItemGroup><PackageReference Include="YamPdf" Version="${components.dotnet.version}" /></ItemGroup></Project>`);
		docker(generatedConsumer, ['dotnet', 'restore', 'Consumer.csproj', '--source', packages, '--packages', join(tmp, 'installed-nuget'), version]);
		docker(generatedConsumer, ['dotnet', 'run', '--no-restore', '--project', 'Consumer.csproj', version]);
		check(assertOrderedMerge(join(generatedConsumer, 'merged.pdf')), 'generated .NET MergeBytes example uses the externally installed NuGet and preserves archive PDF order');
	}
}

function workerFrame(pkgDir: string, job: unknown, env: Record<string, string> = {}): { ok: boolean; code?: string; pdf?: Buffer } {
	const r = spawnSync(join(pkgDir, 'yampdf-worker'), {
		input: JSON.stringify(job), cwd: pkgDir, encoding: null, timeout: 60000,
		env: { ...process.env, ...env },
	});
	if (r.status !== 0) return { ok: false, code: `exit ${r.status}: ${(r.stderr ?? Buffer.alloc(0)).toString().slice(0, 200)}` };
	const buf: Buffer = r.stdout;
	const hlen = buf.readUInt32BE(0);
	const header = JSON.parse(buf.subarray(4, 4 + hlen).toString('utf8'));
	if (!header.ok) return { ok: false, code: header.code };
	return { ok: true, pdf: Buffer.from(buf.subarray(4 + hlen, 4 + hlen + header.payloadLength)) };
}

function inspectLocalPdf(pkgDir: string, pdfPath: string): { pages: number; boxesMm: Array<{ w: number; h: number }> } | null {
	const result = workerFrame(pkgDir, { contractVersion: 0, operation: 'inspect', inputs: [pdfPath] }, { YAMPDF_HOME: pkgDir });
	if (!result.ok || !result.pdf) return null;
	try {
		const value = JSON.parse(result.pdf.toString('utf8')) as { pages?: unknown; boxesMm?: unknown };
		if (typeof value.pages !== 'number' || !Array.isArray(value.boxesMm)) return null;
		return { pages: value.pages, boxesMm: value.boxesMm as Array<{ w: number; h: number }> };
	} catch { return null; }
}

function assertOrderedMerge(outputPath: string): boolean {
	const first = inspectLocalPdf(join(tmp, NAME), join(tmp, 'sdk-merge-inputs/first.pdf'));
	const second = inspectLocalPdf(join(tmp, NAME), join(tmp, 'sdk-merge-inputs/second.pdf'));
	const output = inspectLocalPdf(join(tmp, NAME), outputPath);
	return Boolean(first && second && output && first.pages === 1 && second.pages === 1 && output.pages === 2
		&& JSON.stringify(output.boxesMm) === JSON.stringify([...first.boxesMm, ...second.boxesMm]));
}

try {
	// 1. Extract outside the repo.
	const r = spawnSync('tar', ['-xzf', TAR, '-C', tmp], { encoding: 'utf8' });
	check(r.status === 0, 'TAR extracts cleanly');
	const pkgDir = join(tmp, NAME);

	// 2. Checksums verify.
	const sums = spawnSync('sha256sum', ['-c', 'SHA256SUMS'], { cwd: pkgDir, encoding: 'utf8' });
	check(sums.status === 0, 'SHA256SUMS verify');

	// 3. Slim WITHOUT engine: honest ENGINE_UNAVAILABLE (no download, no PATH).
	const noEngine = workerFrame(pkgDir, { contractVersion: 0, operation: 'render', html: '<p>x</p>', size: 'A5' }, { YAMPDF_ENGINE: '', YAMPDF_HOME: pkgDir });
	check(!noEngine.ok && noEngine.code === 'ENGINE_UNAVAILABLE', `slim without engine -> ENGINE_UNAVAILABLE (got ${noEngine.code})`);

	// 4. With explicit engine: real PDF from the packaged worker.
	const rendered = workerFrame(pkgDir, { contractVersion: 0, operation: 'render', html: '<p>packaged</p>', size: 'A5' }, { YAMPDF_ENGINE: ENGINE, YAMPDF_HOME: pkgDir });
	check(rendered.ok && rendered.pdf!.subarray(0, 5).toString() === '%PDF-', 'packaged worker renders real PDF with explicit engine');

	// 5. Pure PDF op (inspect) from the package — in-process lopdf, no engine.
	if (rendered.ok) {
		const p = join(pkgDir, 'out.pdf');
		writeFileSync(p, rendered.pdf!);
		const insp = workerFrame(pkgDir, { contractVersion: 0, operation: 'inspect', inputs: [p] }, { YAMPDF_HOME: pkgDir });
		check(insp.ok, 'packaged inspect (lopdf) works');
	}

	// 6. No repo-root dependency: worker ran with cwd=pkgDir outside the repo.
	check(relative(ROOT, pkgDir).startsWith(`..${sep}`), 'install location is outside the repository');

	const inputDir = join(tmp, 'sdk-merge-inputs');
	mkdirSync(inputDir);
	for (const [file, html, size] of [
		['first.pdf', '<p>First ordered source</p>', 'A5'],
		['second.pdf', '<p>Second ordered source</p>', 'A4'],
	] as const) {
		const rendered = workerFrame(pkgDir, { contractVersion: 0, operation: 'render', html, size }, { YAMPDF_ENGINE: ENGINE, YAMPDF_HOME: pkgDir });
		if (!rendered.ok || !rendered.pdf || rendered.pdf.subarray(0, 5).toString() !== '%PDF-') throw new Error(`Could not create deterministic ${file} merge fixture: ${rendered.code}`);
		writeFileSync(join(inputDir, file), rendered.pdf);
	}

	smokeNodeArchive(pkgDir);
	smokeOfflineWorkerSdks(pkgDir, inputDir);
	if (process.env.YAMPDF_PROVE_CONSUMER_RUNTIMES === '1') {
		const cache = join(ROOT, '.cache/yampdf/runtime-proof-downloads');
		const { profiles, toolchains } = provisionLanguageRuntimeProfiles(tmp, cache);
		const archiveSha256 = createHash('sha256').update(readFileSync(TAR)).digest('hex');
		const proof = spawnSync(process.execPath, [join(import.meta.dir, 'portable-language-runtime-smoke.script.ts'),
			'--archive', TAR, '--archive-sha256', archiveSha256, '--profiles', profiles, '--toolchains-root', toolchains,
			'--first', join(inputDir, 'first.pdf'), '--second', join(inputDir, 'second.pdf'),
		], { cwd: ROOT, stdio: 'inherit', timeout: 600_000 });
		check(proof.status === 0, 'same archived adapters pass the offline Java, PHP and Python runtime matrix');
	}
} finally {
	rmSync(tmp, { recursive: true, force: true });
}

console.log(failures === 0 ? 'install smoke: ALL PASS' : `install smoke: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
