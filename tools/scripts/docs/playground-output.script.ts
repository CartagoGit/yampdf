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
import corpus from '../../../fixtures/image-corpus/manifest.json';

const root = resolve(import.meta.dir, '../../..');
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
	const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', timeout: 60_000, maxBuffer: 1024 * 1024 });
	if (result.error || result.status !== 0) {
		throw new Error(`${command} failed: ${result.error ?? result.stderr.trim().slice(-1200)}`);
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
	const runtimeVersions = {
		bun: run('bun', ['--version']),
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
		const tsconfig = join(workspace, 'tsconfig.json');
		await writeFile(tsconfig, JSON.stringify({
			compilerOptions: { paths: { yampdf: [join(root, 'product/yampdf/bindings/ts/src/index.ts')] } },
		}));
		const plans = {
			bun: { command: 'bun', args: ['run', `--tsconfig-override=${tsconfig}`], filename: 'example.ts' },
			python: { command: 'python3', args: [], filename: 'example.py' },
			php: { command: 'php', args: [], filename: 'example.php' },
		};
		const receipt: PlaygroundOutputReceipt = { schemaVersion: 1, revision, workerSha256, entries: [] };
		for (const example of examples) {
			const { language, operation, example: exampleId, sdkVersion, runtime, source, sourceSha256, outputName, thumbnailName } = example;
			const sample = await mkdtemp(join(workspace, 'sample-'));
			if (operation === 'merge') {
				await copyFile(first, join(sample, 'first.pdf'));
				await copyFile(second, join(sample, 'second.pdf'));
			} else {
				await copyFile(first, join(sample, 'source.pdf'));
			}
			const { command, args, filename } = plans[runtime];
			await writeFile(join(sample, filename), source);
			const stdout = run(command, [...args, filename], sample, env);
			let thumbnail;
			if (thumbnailName) {
				const pdf = join(staged, outputName);
				await copyFile(join(sample, 'merged.pdf'), pdf);
				run('node', ['--input-type=module', '--eval', renderThumbnail, join(root, 'apps/preview/package.json'), pdf, join(staged, thumbnailName)]);
				thumbnail = await describeFile(staged, thumbnailName);
			} else {
				await writeFile(join(staged, outputName), `${stdout}\n`);
			}
			receipt.entries.push({
				language, operation, example: exampleId, sdkVersion, sourceSha256,
				runtime: { name: runtime, version: runtimeVersions[runtime] },
				output: await describeFile(staged, outputName),
				...(thumbnail && { thumbnail }),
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
