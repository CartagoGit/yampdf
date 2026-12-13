#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';

interface NodeRuntime {
	readonly executable: string;
	readonly npm: string;
}

interface Compiler {
	readonly node: string;
	readonly tsc: string;
	readonly typeRoots: string;
	readonly resolution: 'node' | 'node16';
}

interface RuntimeInput {
	readonly archive: string;
	readonly nativeArchive?: string;
	readonly workerExecutable?: string;
	readonly browser: string;
	readonly nodes: readonly NodeRuntime[];
	readonly compilers: readonly Compiler[];
}

function entry(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function file(value: unknown, label: string): string {
	if (typeof value !== 'string' || value.length === 0 || !existsSync(resolve(value))) throw new Error(`Missing ${label}`);
	return resolve(value);
}

export function readRuntimeInput(value: unknown): RuntimeInput {
	if (!entry(value) || !Array.isArray(value.nodes) || value.nodes.length === 0 || !Array.isArray(value.compilers)) {
		throw new Error('Provide at least one Node runtime and a compiler profile list');
	}
	const archive = file(value.archive, 'local npm archive');
	if (!archive.endsWith('.tgz')) throw new Error('The one certified npm artifact must be a local .tgz file');
	const nativeArchive = value.nativeArchive === undefined ? undefined : file(value.nativeArchive, 'local native worker archive');
	if (nativeArchive && (!nativeArchive.endsWith('.tgz') || nativeArchive === archive)) {
		throw new Error('The native worker archive must be a distinct local .tgz file');
	}
	const workerExecutable = value.workerExecutable === undefined ? undefined : file(value.workerExecutable, 'local worker executable');
	if (workerExecutable && nativeArchive) throw new Error('Provide either a worker executable or a legacy worker archive');
	const nodes = value.nodes.map((node) => {
		if (!entry(node)) throw new Error('Invalid Node runtime profile');
		return { executable: file(node.executable, 'Node executable'), npm: file(node.npm, 'npm CLI') };
	});
	if (new Set(nodes.map(({ executable }) => executable)).size !== nodes.length) throw new Error('Duplicate Node runtime profile');
	const compilers = value.compilers.map((compiler): Compiler => {
		if (!entry(compiler)) throw new Error('Invalid TypeScript compiler profile');
		const resolution = compiler.resolution ?? 'node16';
		if (resolution !== 'node' && resolution !== 'node16') throw new Error('Invalid TypeScript resolution mode');
		return { node: file(compiler.node, 'compiler Node executable'), tsc: file(compiler.tsc, 'TypeScript compiler'),
			typeRoots: file(compiler.typeRoots, 'Node declarations directory'), resolution };
	});
	return { archive, ...(nativeArchive ? { nativeArchive } : {}), ...(workerExecutable ? { workerExecutable } : {}), browser: file(value.browser, 'verified browser executable'), nodes, compilers };
}

export function loadRuntimeInput(profile: string): RuntimeInput {
	if (!existsSync(profile)) {
		throw new Error(`Missing consumer runtime profile ${profile}. Run bun tools/scripts/package/consumer-runtime-profiles.script.ts --help for the profile generation command`);
	}
	return readRuntimeInput(JSON.parse(readFileSync(profile, 'utf8')) as unknown);
}

function invoke(executable: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv): string {
	const result = spawnSync(executable, [...args], { cwd, env, encoding: 'utf8', timeout: 120_000, maxBuffer: 1024 * 1024 });
	if (result.status !== 0) throw new Error(`${executable} ${args[0]} failed: ${result.error ?? result.stderr.trim()}`);
	return result.stdout.trim();
}

export function resolveConsumerNode(): string {
	const runtime = process.env.YAMPDF_NODE_RUNTIME ?? 'node';
	const result = spawnSync(runtime, ['-p', 'process.execPath'], { encoding: 'utf8', timeout: 10_000 });
	if (result.status !== 0 || !result.stdout.trim()) {
		throw new Error(`Node runtime lookup failed: ${result.error ?? result.stderr.trim()}`);
	}
	return result.stdout.trim();
}

function sha(path: string): string {
	return createHash('sha256').update(readFileSync(path)).digest('hex');
}

const sample = `
const pdf = yampdf.render({ html: '<main>YamPdf compatibility</main>', size: 'A5' }, { enginePath: process.env.YAMPDF_CHROME });
writeFileSync('source.pdf', pdf);
assert.equal(yampdf.inspect('source.pdf').pages, 1);
yampdf.mergeFiles(['source.pdf', 'source.pdf'], 'combined.pdf', { overwrite: true });
assert.equal(yampdf.inspect('combined.pdf').pages, 2);
`;

export const nodeConsumerModuleFormats = {
	module: "import assert from 'node:assert/strict'; import { writeFileSync } from 'node:fs'; import * as yampdf from 'yampdf';",
	commonjs: "const assert = require('node:assert/strict'); const { writeFileSync } = require('node:fs'); const yampdf = require('yampdf');",
};

function smoke(input: RuntimeInput) {
	const digest = sha(input.archive);
	const nativeArchive = input.nativeArchive;
	const nativeDigest = nativeArchive ? sha(nativeArchive) : undefined;
	const workerDigest = input.workerExecutable ? sha(input.workerExecutable) : undefined;
	const nativeTarget = nativeArchive ? nativeTargetForCurrentRuntime() : null;
	if (nativeArchive && !nativeTarget) throw new Error('The proof host has no supported native worker package');
	const scratch = mkdtempSync(join(tmpdir(), 'yampdf-runtime-smoke-'));
	try {
		const environments = input.nodes.map((node, index) => {
			const cwd = join(scratch, `consumer ${index + 1}`);
			mkdirSync(cwd);
			writeFileSync(join(cwd, 'package.json'), '{"name":"yampdf-proof","version":"1.0.0","private":true}\n');
			const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${dirname(node.executable)}${delimiter}${process.env.PATH ?? ''}`, npm_config_cache: join(scratch, 'npm-cache'), YAMPDF_CHROME: input.browser };
			delete env.YAMPDF_WORKER;
			delete env.YAMPDF_HOME;
			delete env.YAMPDF_ENGINE;
			const install = [node.npm, 'install', input.archive, ...(nativeArchive ? [nativeArchive] : []), '--offline', '--ignore-scripts', '--no-audit', '--no-fund'];
			invoke(node.executable, install, cwd, env);
			const installed = join(cwd, 'node_modules/yampdf');
			const files = [join(cwd, 'package-lock.json'), ...['dist/index.js', 'dist/index.cjs', 'dist/types/index.d.ts', 'dist/types/index.d.cts'].map((path) => join(installed, path))];
			const bundledWorker = join(installed, process.platform === 'win32' ? 'yampdf-worker.exe' : 'yampdf-worker');
			if (nativeTarget) files.push(join(cwd, 'node_modules', nativeTarget.packageName, nativeTarget.binaryFilename));
			else if (existsSync(bundledWorker)) files.push(bundledWorker);
			if (input.workerExecutable) {
				files.push(input.workerExecutable);
				env.YAMPDF_WORKER = input.workerExecutable;
			}
			const before = files.map(sha);
			invoke(node.executable, install, cwd, env);
			if (files.some((path, i) => sha(path) !== before[i]) || sha(input.archive) !== digest
				|| (nativeArchive && sha(nativeArchive) !== nativeDigest)) throw new Error('Repeated installation changed the consumer or artifact');
			const version = invoke(node.executable, ['--version'], cwd, env);
			for (const [mode, prefix] of Object.entries(nodeConsumerModuleFormats)) {
				invoke(node.executable, [`--input-type=${mode}`, '-e', prefix + sample], cwd, env);
			}
			return { cwd, version, npm: invoke(node.executable, [node.npm, '--version'], cwd, env) };
		});
		const types = input.compilers.map((compiler) => {
			const cwd = environments[0]!.cwd;
			const legacy = compiler.resolution === 'node';
			const imports = legacy ? 'consumer-import.ts' : 'consumer.mts';
			const requires = legacy ? 'consumer-require.ts' : 'consumer.cts';
			writeFileSync(join(cwd, imports), 'import * as yampdf from "yampdf"; export const pdf: Buffer = yampdf.render({ html: "<p>Typed</p>" });\n');
			writeFileSync(join(cwd, requires), 'import yampdf = require("yampdf"); const pdf: Buffer = yampdf.render({ html: "<p>Typed</p>" }); export = pdf;\n');
			const config = 'tsconfig.yampdf-proof.json';
			writeFileSync(join(cwd, config), JSON.stringify({
				compilerOptions: { strict: true, noEmit: true, module: legacy ? 'CommonJS' : 'Node16',
					moduleResolution: compiler.resolution, target: 'ES2020', types: ['node'], typeRoots: [compiler.typeRoots] },
				files: [imports, requires],
			}));
			invoke(compiler.node, [compiler.tsc, '--project', config], cwd, process.env);
			return invoke(compiler.node, [compiler.tsc, '--version'], cwd, process.env);
		});
		return { sha256: digest, ...(nativeDigest ? { nativeArchiveSha256: nativeDigest } : {}), ...(workerDigest ? { workerBinarySha256: workerDigest } : {}),
			nodes: environments.map(({ version, npm }) => ({ version, npm })), types };
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

if (import.meta.main) {
	const [binding, profile, ...rest] = process.argv.slice(2);
	if (binding !== '--binding=ts' || !profile?.startsWith('--profiles=') || rest.length !== 0) {
		throw new Error('usage: bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=<json>');
	}
	console.log(JSON.stringify(smoke(loadRuntimeInput(profile.slice('--profiles='.length))), null, 2));
}
