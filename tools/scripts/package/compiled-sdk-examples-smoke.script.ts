#!/usr/bin/env bun
// Exercise the exact copyable examples in an external, network-isolated consumer.
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { buildSdkOperationExample } from '../../../libs/capabilities/sdk-operation-examples.service.ts';
import { SDK_EXAMPLE_ONLY_LANGUAGES } from '../../../libs/capabilities/sdk-source.registry.ts';
import { onePagePdf } from '../../../apps/preview/tests/synthetic-pdf.helper.ts';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';

const root = resolve(import.meta.dir, '../../..');
const sdkRoot = join(root, 'product/yampdf/bindings');
const image = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const worker = realpathSync(process.env.YAMPDF_WORKER ?? join(root, 'product/yampdf/core/target/release/yampdf-worker'));
const engine = realpathSync(join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell'));
const scratch = mkdtempSync(join(tmpdir(), 'yampdf-compiled-examples-'));
const home = join(scratch, 'home');
mkdirSync(home);

function run(command: string, args: string[], cwd = root): string {
	const result = spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 180_000, maxBuffer: 8 * 1024 * 1024 });
	if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.error ?? `${result.stderr}\n${result.stdout}`}`);
	return result.stdout.trim();
}

function docker(cwd: string, args: string[]): string {
	return run('/usr/bin/docker', ['run', '--rm', '--pull=never', '--network=none', '--user', `${process.getuid!()}:${process.getgid!()}`,
		'-v', `${scratch}:${scratch}`, '-v', `${dirname(engine)}:/engine:ro`, '-w', cwd,
		'-e', `HOME=${home}`, '-e', `DOTNET_CLI_HOME=${home}`, '-e', 'DOTNET_CLI_TELEMETRY_OPTOUT=1', '-e', 'DOTNET_NOLOGO=1',
		'-e', 'GOPROXY=off', '-e', 'GOSUMDB=off', '-e', 'GOTOOLCHAIN=local',
		'-e', 'YAMPDF_OFFLINE=1', '-e', 'YAMPDF_NO_SANDBOX=1', '-e', 'YAMPDF_ENGINE=/engine/chrome-headless-shell',
		'-e', `YAMPDF_WORKER=${join(scratch, 'yampdf-worker')}`, image, ...args]);
}

function stageSdk(language: string): string {
	const source = join(sdkRoot, language);
	const target = join(scratch, 'bindings', language);
	for (const file of run('git', ['ls-files', '--', relative(root, source)]).split('\n')) {
		const destination = join(target, relative(source, join(root, file)));
		mkdirSync(dirname(destination), { recursive: true });
		copyFileSync(join(root, file), destination);
	}
	return target;
}

function assertPdf(folder: string, name: string, widths: number[], height: number, markers?: string[]): void {
	const pageBoxes = JSON.parse(docker(folder, ['python3', '-c',
		'import json,sys; from pypdf import PdfReader; print(json.dumps([[float(p.mediabox.width),float(p.mediabox.height)] for p in PdfReader(sys.argv[1]).pages]))', name])) as number[][];
	if (pageBoxes.length !== widths.length || pageBoxes.some(([w, h], index) => Math.abs(w! - widths[index]!) > 2 || Math.abs(h! - height) > 2)) {
		throw new Error(`${name}: unexpected page dimensions ${JSON.stringify(pageBoxes)}`);
	}
	docker(folder, ['qpdf', '--check', name]);
	if (markers) {
		const pages = docker(folder, ['pdftotext', '-layout', name, '-']).split('\f').filter((page) => page.trim());
		if (pages.length !== markers.length || pages.some((page, index) => !page.includes(markers[index]!))) throw new Error(`${name}: unexpected ordered page markers`);
	}
}

const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
try {
	const proof = JSON.parse(run(process.execPath, ['tools/scripts/engine/fetch-engine.script.ts', 'verify']));
	if (proof.ok !== true || realpathSync(proof.path) !== engine) throw new Error('Unverified managed render engine');
	console.log(JSON.stringify({ workerSha256: sha256(worker), engine: proof, toolboxImage: run('/usr/bin/docker', ['image', 'inspect', '--format', '{{.Id}}', image]) }));
	copyFileSync(worker, join(scratch, 'yampdf-worker'));
	const catalog = await compileCapabilityCatalog(root);
	for (const language of SDK_EXAMPLE_ONLY_LANGUAGES) {
		const sdk = stageSdk(language);
		const compiled = join(scratch, `${language}-consumer`);
		mkdirSync(compiled);
		const binding = catalog.languages.find(({ id }) => id === language)!;
		const javaJar = join(compiled, 'yampdf-java.jar');
		const jackson = '/opt/yampdf/java/jackson-core.jar';
		if (language === 'go') {
			console.log(docker(compiled, ['go', 'version']));
			writeFileSync(join(compiled, 'go.mod'), `module yampdf-local-example\n\ngo 1.26\n\nrequire ${binding.packageRef} v0.0.0\nreplace ${binding.packageRef} => ${sdk}\n`);
		} else if (language === 'dotnet') {
			console.log(`dotnet ${docker(compiled, ['dotnet', '--version'])}`);
			writeFileSync(join(compiled, 'Example.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType></PropertyGroup><ItemGroup><ProjectReference Include="${join(sdk, 'src/YamPdf.csproj')}" /></ItemGroup></Project>`);
			docker(compiled, ['dotnet', 'restore', '--source', home, '-p:NuGetAudit=false']);
		} else {
			console.log(docker(compiled, ['javac', '-version']));
			const pin = parseJavaToolchainPin(readFileSync(join(sdk, 'pom.xml'), 'utf8'));
			if (docker(compiled, ['sha256sum', jackson]).split(' ')[0] !== pin.jacksonCoreSha256) throw new Error('Jackson Core pin mismatch');
			const javaSource = join(sdk, 'src/main/java/io/yampdf');
			const classes = join(compiled, 'sdk-classes');
			mkdirSync(classes);
			docker(compiled, ['javac', '--release', '17', '-proc:none', '-cp', jackson, '-d', classes,
				...readdirSync(javaSource).filter((file) => file.endsWith('.java')).map((file) => join(javaSource, file))]);
			cpSync(join(sdk, 'src/main/resources'), classes, { recursive: true });
			docker(compiled, ['jar', '--create', '--file', javaJar, '-C', classes, '.']);
		}
		for (const operation of Object.keys(binding.operations)) {
			const example = buildSdkOperationExample(catalog, language, operation);
			if (!example) throw new Error(`${language}/${operation}: no generated example`);
			const folder = join(scratch, `${language}-${operation}`);
			mkdirSync(folder);
			for (const [file, width] of [['first.pdf', 420], ['second.pdf', 595], ['source.pdf', 420]] as const) writeFileSync(join(folder, file), Buffer.from(onePagePdf(width), 'base64'));
			writeFileSync(join(compiled, example.entrypoint), example.source);
			let output: string;
			if (language === 'go') {
				docker(compiled, ['go', 'build', '-o', 'example', '.']);
				output = docker(folder, [join(compiled, 'example')]);
			} else if (language === 'dotnet') {
				docker(compiled, ['dotnet', 'build', '--no-restore', '-o', 'built']);
				output = docker(folder, ['dotnet', join(compiled, 'built/Example.dll')]);
			} else {
				const classpath = `${compiled}:${javaJar}:${jackson}`;
				docker(compiled, ['javac', '--release', '17', '-proc:none', '-cp', classpath, example.entrypoint]);
				output = docker(folder, ['java', '-cp', classpath, 'Example']);
			}
			if (operation === 'merge' || operation === 'mergeFiles') {
				assertPdf(folder, 'merged.pdf', [420, 595], 792);
				if (operation === 'mergeFiles' && output !== join(folder, 'merged.pdf')) throw new Error('Incorrect destination path receipt');
			} else if (operation === 'inspect') {
				const info = JSON.parse(output);
				if (info.pages !== 1 || Math.abs(info.boxesMm[0].w - 420 * 25.4 / 72) > 0.1) throw new Error('Incorrect inspection geometry');
			} else if (operation === 'save') {
				assertPdf(folder, 'saved.pdf', [420], 792);
				if (sha256(join(folder, 'saved.pdf')) !== sha256(join(folder, 'source.pdf')) || JSON.parse(output).path !== join(folder, 'saved.pdf')) throw new Error('Incorrect save receipt or bytes');
			} else {
				const markers = operation === 'renderBatch' ? ['Shipping label', 'Packing slip'] : operation === 'repeat' ? Array(3).fill('Shipping label') : ['Shipping label'];
				assertPdf(folder, 'output.pdf', markers.map(() => 105 * 72 / 25.4), 148 * 72 / 25.4, markers);
			}
			console.log(`PASS ${language}/${operation} (${example.resultKind}) source ${createHash('sha256').update(example.source).digest('hex')}`);
		}
	}
} finally {
	rmSync(scratch, { recursive: true, force: true });
}
