#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
	listPlaygroundOutputExamples,
	PLAYGROUND_OUTPUT_MANIFEST,
	PLAYGROUND_NATIVE_WORKER,
	playgroundWorkerSha256,
	type PlaygroundOutputReceipt,
	verifyPlaygroundOutputs,
} from '../../../apps/docs/src/data/playground-output.service.ts';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';
import { buildNodeBundle } from '../package/ts-bundle.service.ts';
import corpus from '../../../fixtures/image-corpus/manifest.json';

const root = resolve(import.meta.dir, '../../..');
const core = join(root, 'product/yampdf/core');
const release = join(core, 'target/release');
const nativeWorker = join(root, PLAYGROUND_NATIVE_WORKER);
const cache = join(root, '.cache/yampdf');

const renderThumbnail = String.raw`
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const [previewManifest, input, output] = process.argv.slice(1);
const pdfModule = createRequire(previewManifest).resolve('pdfjs-dist/legacy/build/pdf.mjs');
const { createCanvas } = createRequire(pdfModule)('@napi-rs/canvas');
const { getDocument } = await import(pathToFileURL(pdfModule));
const task = getDocument({ data: new Uint8Array(await readFile(input)), isEvalSupported: false });
try {
	const document = await task.promise;
	const page = await document.getPage(1);
	const unit = page.getViewport({ scale: 1 });
	const viewport = page.getViewport({ scale: Math.min(1, 360 / Math.max(unit.width, unit.height)) });
	const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
	await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
	await writeFile(output, canvas.toBuffer('image/png'));
} finally {
	await task.destroy();
}
`;

function run(command: string, args: string[], cwd = root, env = process.env): string {
	const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', timeout: 120_000, maxBuffer: 1024 * 1024 });
	if (result.error || result.status !== 0) {
		throw new Error(`${command} failed: ${result.error ?? (result.stderr || result.stdout).trim().slice(-1200)}`);
	}
	return result.stdout.trim();
}

function sha256(data: Uint8Array): string {
	return createHash('sha256').update(data).digest('hex');
}

async function describeFile(directory: string, name: string) {
	const bytes = await readFile(join(directory, name));
	return { name, bytes: bytes.byteLength, sha256: sha256(bytes) };
}

const bindings = join(root, 'product/yampdf/bindings');
const jackson = '/opt/yampdf/java/jackson-core.jar';

export function toolboxSandboxMode(
	hosted: boolean, probe: { status: number | null; stdout: string; stderr: string; error?: Error },
): '0' | '1' {
	if (!probe.error && probe.status === 0 && probe.stdout.includes('<body>yampdf-docs-sandbox-probe</body>')) return '0';
	const sandboxRejected = /No usable sandbox|Failed to move to new namespace.*Operation not permitted|SUID sandbox helper.*not configured correctly|setuid sandbox is not running as root/i;
	if (hosted && !probe.error && probe.status !== 0 && sandboxRejected.test(probe.stderr)) return '1';
	throw new Error(`Offline Docs browser probe failed: ${probe.error ?? probe.stderr.slice(-400)}`);
}

function probeToolboxBrowser(workspace: string, env: NodeJS.ProcessEnv): '0' | '1' {
	const engine = join(root, 'product/yampdf/core/target/release/yampdf-engine');
	const pin = JSON.parse(run(engine, ['verify', 'offline'], workspace, env));
	if (!pin.ok || !pin.path) throw new Error('Offline Docs browser verification failed');
	const hosted = env.YAMPDF_DOCS_RUNNER === 'github-hosted' && process.platform === 'linux' && existsSync('/.dockerenv');
	return toolboxSandboxMode(hosted, spawnSync(pin.path, [
		'--headless', '--no-first-run', '--disable-background-networking',
		`--user-data-dir=${join(workspace, 'probe')}`, '--dump-dom', 'data:text/html,yampdf-docs-sandbox-probe',
	], { cwd: workspace, env, encoding: 'utf8', timeout: 15_000 }));
}

async function executeSample(
	example: ReturnType<typeof listPlaygroundOutputExamples>[number],
	sample: string, workspace: string, env: NodeJS.ProcessEnv,
): Promise<string> {
	const runSample = (command: string, ...args: string[]) => run(command, args, sample, env);
	const write = (name: string, contents = example.source) => writeFile(join(sample, name), contents);
	switch (example.runtime) {
		case 'rustc':
			await write('main.rs');
			runSample('rustc', '--edition=2021', 'main.rs', '--extern', `yampdf=${join(release, 'libyampdf.rlib')}`,
				'-L', `dependency=${join(release, 'deps')}`, '-o', 'example');
			return runSample('./example');
		case 'gcc':
		case 'gpp': {
			const cpp = example.runtime === 'gpp';
			const file = cpp ? 'main.cpp' : 'main.c';
			await write(file);
			runSample(cpp ? 'g++' : 'gcc', cpp ? '-std=c++11' : '-std=c99', file, '-I', join(core, 'include'),
				'-L', release, '-lyampdf', `-Wl,-rpath,${release}`, '-o', 'example');
			return runSample('./example');
		}
		case 'ruby':
			await write('example.rb');
			return runSample('ruby', '-I', join(bindings, 'ruby/lib'), 'example.rb');
		case 'node':
			await write('example.mjs');
			return runSample('node', 'example.mjs');
		case 'bun': {
			const name = `example.${example.language}`;
			await write(name);
			return runSample('bun', 'run', `--tsconfig-override=${join(workspace, 'tsconfig.json')}`, name);
		}
		case 'php':
			await write('example.php');
			return runSample('php', 'example.php');
		case 'python':
			await write('example.py');
			return runSample('python3', 'example.py');
		case 'go': {
			const go = join(bindings, 'go');
			const manifest = await readFile(join(go, 'go.mod'), 'utf8');
			const module = /^module (\S+)$/m.exec(manifest)?.[1];
			const version = /^go ([\d.]+)$/m.exec(manifest)?.[1];
			if (!module || !version) throw new Error('Missing Go binding identity');
			await write('main.go');
			await write('go.mod', `module playground\n\ngo ${version}\n\nrequire ${module} v0.0.0\nreplace ${module} => ${JSON.stringify(go)}\n`);
			return runSample('go', 'run', '.');
		}
		case 'java':
			await write('Example.java');
			runSample('javac', '--release', '17', '-proc:none', '-cp', jackson, '-encoding', 'UTF-8', '-sourcepath', join(bindings, 'java/src/main/java'), '-d', '.', 'Example.java');
			return runSample('java', '-cp', `.:${jackson}:${join(bindings, 'java/src/main/resources')}`, 'Example');
		case 'dotnet': {
			const src = join(bindings, 'dotnet/src').replaceAll('&', '&amp;').replaceAll('"', '&quot;');
			await write('Program.cs');
			// Capture the runtime inside this process without modifying the displayed SDK program.
			await write('RuntimeVersion.cs', `internal static class RuntimeVersion {
    [System.Runtime.CompilerServices.ModuleInitializer]
    internal static void Record() => System.IO.File.WriteAllText("runtime.txt", System.Environment.Version.ToString());
}`);
			await write('Example.csproj', `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable><RootNamespace>YamPdf</RootNamespace>
  </PropertyGroup>
  <ItemGroup>
    <Compile Include="${src}/*.cs" />
    <EmbeddedResource Include="${src}/worker-assets.json" />
  </ItemGroup>
</Project>`);
			runSample('dotnet', 'build', '--nologo', '-c', 'Release', '-p:UseSharedCompilation=false', '--disable-build-servers');
			return runSample('dotnet', 'bin/Release/net10.0/Example.dll');
		}
	}
}

async function produce(revision: string): Promise<void> {
	if (!/^[\da-f]{40}$/u.test(revision)) throw new Error('Expected the exact source commit SHA');
	const catalog = await compileCapabilityCatalog(root);
	const examples = listPlaygroundOutputExamples(catalog);
	const outputs = join(cache, 'docs-playground-output');
	const destination = join(outputs, revision);
	const workerSha256 = await playgroundWorkerSha256(root);
	if (existsSync(destination)) {
		await verifyPlaygroundOutputs(destination, revision, catalog, workerSha256);
		console.info(`Verified existing playground outputs at ${destination}`);
		return;
	}

	const fixtureNames = ['pdf-v1.4-flate-masks-colors.pdf', 'pdf-v1.7-dct-icc.pdf'] as const;
	const fixtures = join(cache, 'image-corpus/v1');
	const first = join(fixtures, fixtureNames[0]);
	const second = join(fixtures, fixtureNames[1]);
	for (const file of fixtureNames) {
		const fixture = await describeFile(fixtures, file);
		if (fixture.sha256 !== corpus.files.find((record) => record.file === file)?.sha256) {
			throw new Error(`Playground fixture checksum differs from the image corpus manifest: ${file}`);
		}
	}
	const pin = parseJavaToolchainPin(await readFile(join(bindings, 'java/pom.xml'), 'utf8'));
	if (sha256(await readFile(jackson)) !== pin.jacksonCoreSha256) throw new Error('Java toolbox dependency checksum mismatch');
	const runtimeVersions = {
		rustc: run('rustc', ['--version']).split(' ')[1] ?? '',
		gcc: run('gcc', ['-dumpfullversion']),
		gpp: run('g++', ['-dumpfullversion']),
		ruby: run('ruby', ['-e', 'print RUBY_VERSION']),
		go: run('go', ['env', 'GOVERSION']).replace(/^go/, ''),
		java: run('java', ['--version']).split(/\s+/)[1] ?? '',
		bun: run('bun', ['--version']),
		node: run('node', ['-p', 'process.versions.node']),
		python: run('python3', ['-c', 'import platform; print(platform.python_version())']),
		php: run('php', ['-r', 'echo PHP_VERSION;']),
	};
	const env = {
		...process.env,
		YAMPDF_WORKER: nativeWorker,
		PYTHONPATH: join(root, 'product/yampdf/bindings/python/src'),
		PYTHONDONTWRITEBYTECODE: '1',
		YAMPDF_PHP_AUTOLOAD: join(root, 'product/yampdf/bindings/php/src/functions.php'),
	};
	await mkdir(outputs, { recursive: true });
	const workspace = await mkdtemp(join(outputs, '.build-'));
	const staged = join(workspace, 'artifacts');
	try {
		await mkdir(staged);
		const nodeWorkspace = join(workspace, 'javascript');
		const nodePackage = join(nodeWorkspace, 'node_modules', 'yampdf');
		await mkdir(join(nodePackage, 'dist'), { recursive: true });
		await copyFile(join(bindings, 'ts/package.json'), join(nodePackage, 'package.json'));
		await buildNodeBundle(join(bindings, 'ts'), join(nodePackage, 'dist'), 'esm');
		const tsconfig = join(workspace, 'tsconfig.json');
		await writeFile(tsconfig, JSON.stringify({
			compilerOptions: { paths: { yampdf: [join(root, 'product/yampdf/bindings/ts/src/index.ts')] } },
		}));
		const offlineEnv = {
			...env, HOME: workspace, YAMPDF_HOME: root, YAMPDF_OFFLINE: '1',
			GOCACHE: join(workspace, 'go-cache'), GOPROXY: 'off', GOTOOLCHAIN: 'local', GOMAXPROCS: '2',
			DOTNET_CLI_HOME: workspace, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1',
		};
		const browserMode = probeToolboxBrowser(workspace, offlineEnv);
		const receipt: PlaygroundOutputReceipt = { schemaVersion: 1, revision, workerSha256, entries: [] };
		const repeatOutputs = new Map<string, string>();
		for (const example of examples) {
			const { language, operation, example: exampleId, sdkVersion, runtime, sourceSha256, outputName, thumbnailName } = example;
			const sample = await mkdtemp(join(runtime === 'node' ? nodeWorkspace : workspace, 'sample-'));
			if (operation === 'merge' || operation === 'mergeFiles' || operation === 'arrangePages') {
				await copyFile(first, join(sample, 'first.pdf'));
				await copyFile(second, join(sample, 'second.pdf'));
			} else if (operation === 'split') {
				const repeated = repeatOutputs.get(language);
				if (!repeated) throw new Error(`Missing three-page split input for ${language}`);
				await copyFile(repeated, join(sample, 'source.pdf'));
			} else if (operation === 'compose' || operation === 'save' || operation === 'inspect') {
				// The Letter fixture is wider than A4. Composition deliberately preserves source scale.
				await copyFile(operation === 'compose' ? second : first, join(sample, 'source.pdf'));
			}
			const stdout = await executeSample(example, sample, workspace, { ...offlineEnv, YAMPDF_NO_SANDBOX: browserMode });
			const version = runtime === 'dotnet' ? await readFile(join(sample, 'runtime.txt'), 'utf8') : runtimeVersions[runtime];
			let thumbnail;
			if (thumbnailName && example.producedFile) {
				const pdf = join(staged, outputName);
				await copyFile(join(sample, example.producedFile), pdf);
				if (operation === 'repeat') repeatOutputs.set(language, pdf);
				if (example.secondPartName) await copyFile(join(sample, 'part-2.pdf'), join(staged, example.secondPartName));
				run('node', ['--input-type=module', '--eval', renderThumbnail, join(root, 'apps/preview/package.json'), pdf, join(staged, thumbnailName)]);
				thumbnail = await describeFile(staged, thumbnailName);
			} else {
				await writeFile(join(staged, outputName), `${stdout}\n`);
			}
			receipt.entries.push({
				language, operation, example: exampleId, sdkVersion, sourceSha256,
				runtime: { name: runtime, version },
				output: await describeFile(staged, outputName),
				...(thumbnail && { thumbnail }),
				...(example.secondPartName && { secondPart: await describeFile(staged, example.secondPartName) }),
			});
		}
		await writeFile(join(staged, PLAYGROUND_OUTPUT_MANIFEST), `${JSON.stringify(receipt, null, 2)}\n`);
		await verifyPlaygroundOutputs(staged, revision, catalog, workerSha256);
		await rename(staged, destination);
		console.info(`Verified ${receipt.entries.length} SDK playground outputs at ${destination}`);
	} finally {
		await rm(workspace, { recursive: true, force: true });
	}
}

if (import.meta.main) {
	const { values } = parseArgs({ options: { verify: { type: 'boolean' }, revision: { type: 'string' } } });
	if (!values.verify) throw new Error('Use --verify to generate and verify SDK playground outputs');
	await produce(values.revision ?? run('git', ['rev-parse', 'HEAD']));
}
