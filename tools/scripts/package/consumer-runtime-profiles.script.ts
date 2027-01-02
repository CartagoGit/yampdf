#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { verifyPinnedPreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { ROOT } from '../release/engine/registry.helper.ts';
import pins from './consumer-runtime-pins.json';
import { readRuntimeInput } from './consumer-runtime-smoke.script.ts';
import { cachedRuntimeArchive, type RuntimeArchivePin } from './language-runtime-provision.service.ts';

interface PackArtifact {
	readonly path: string;
	readonly sha256: string;
}

function packArtifact(value: unknown, label: string, tarball = true): string {
	const artifact = value as Partial<PackArtifact> | null;
	if (!artifact || typeof artifact.path !== 'string' || typeof artifact.sha256 !== 'string'
		|| !/^[a-f0-9]{64}$/u.test(artifact.sha256) || (tarball && !artifact.path.endsWith('.tgz'))) {
		throw new Error(`Invalid ${label} in the local npm pack receipt`);
	}
	const path = resolve(artifact.path);
	const actual = createHash('sha256').update(readFileSync(path)).digest('hex');
	if (actual !== artifact.sha256) throw new Error(`${label} SHA-256 differs from the pack receipt`);
	return path;
}

function unpack(pin: RuntimeArchivePin, destination: string, cache: string, offline: boolean): void {
	const archive = cachedRuntimeArchive(cache, pin, offline);
	mkdirSync(destination, { recursive: true });
	const result = spawnSync('tar', ['-xf', archive, '--strip-components=1', '-C', destination], {
		encoding: 'utf8', timeout: 120_000,
	});
	if (result.status !== 0) throw new Error(`Could not extract ${pin.url}: ${result.stderr || result.error}`);
}

function assertVersion(executable: string, version: string): void {
	const result = spawnSync(executable, ['--version'], { encoding: 'utf8', timeout: 10_000 });
	if (result.status !== 0 || result.stdout.trim() !== `v${version}`) {
		throw new Error(`Expected verified Node ${version} at ${executable}`);
	}
}

function toolsFor(directory: string, cache: string, offline: boolean) {
	const nodes = pins.nodes.map((pin) => {
		const destination = join(directory, 'node', pin.version);
		unpack(pin, destination, cache, offline);
		const executable = join(destination, 'bin/node');
		assertVersion(executable, pin.version);
		return { executable, npm: join(destination, 'lib/node_modules/npm/bin/npm-cli.js') };
	});
	const compilerNodeIndex = pins.nodes.findIndex(({ version }) => version === pins.compilerNode);
	const compilerNode = nodes[compilerNodeIndex];
	if (!compilerNode) throw new Error('Compiler Node version is not in the pinned Node matrix');
	for (const pin of pins.nodeTypes) {
		const modules = join(directory, 'types', pin.version, 'node_modules');
		unpack(pin, join(modules, '@types/node'), cache, offline);
		if (pin.version === pins.undiciTypesFor) {
			unpack(pins.undiciTypes, join(modules, 'undici-types'), cache, offline);
		}
	}
	const compilers = pins.compilers.map((pin) => {
		const modules = join(directory, 'compiler', pin.version, 'node_modules');
		const packageRoot = join(modules, 'typescript');
		unpack(pin, packageRoot, cache, offline);
		const nativePin = pins.typescriptNative.find(({ version }) => version === pin.version);
		if (nativePin) {
			unpack(nativePin, join(modules, '@typescript/typescript-linux-x64'), cache, offline);
		}
		return {
			node: compilerNode.executable, tsc: join(packageRoot, 'bin/tsc'),
			typeRoots: join(directory, 'types', pin.nodeTypes, 'node_modules/@types'),
			resolution: pin.resolution,
		};
	});
	return { nodes, compilers };
}

const usage = 'Usage: bun tools/scripts/package/consumer-runtime-profiles.script.ts --packs=<pack-receipt.json> --browser=<managed-browser> --output=<profiles.json> [--cache=<directory>] [--offline]';

if (import.meta.main) {
	const { values } = parseArgs({ options: {
		packs: { type: 'string' }, browser: { type: 'string' }, output: { type: 'string' },
		cache: { type: 'string' }, offline: { type: 'boolean' }, help: { type: 'boolean' },
	} });
	if (values.help) {
		console.log([
			usage,
			'Prepare the managed browser and build the local npm packs first.',
			'  bun run fetch-engine',
			'  bun tools/scripts/package/npm-native-pack.script.ts > .cache/yampdf/npm-packs.json',
			'Then run consumer-runtime-smoke.script.ts --binding=ts --profiles=<generated-profiles.json>.',
			'Use --offline after all toolchain archives are cached and verified.',
		].join('\n'));
	} else {
		if (!values.packs || !values.browser || !values.output) throw new Error(usage);
		if (nativeTargetForCurrentRuntime()?.id !== 'linux-x64-glibc') throw new Error('The pinned profiles qualify the Linux x64 glibc npm artifacts');
		const packs = JSON.parse(readFileSync(values.packs, 'utf8')) as { target?: string; sdk?: unknown; workerSource?: unknown; workerSourceSha256?: unknown };
		if (packs.target !== 'linux-x64-glibc') throw new Error('Pack receipt must identify the matching Linux x64 glibc worker target');
		const archive = packArtifact(packs.sdk, 'SDK pack');
		const workerExecutable = packArtifact({ path: packs.workerSource, sha256: packs.workerSourceSha256 }, 'worker executable', false);
		const browser = resolve(values.browser);
		const verifier = join(productPaths(ROOT).core, 'target/release/yampdf-engine');
		if (!existsSync(verifier)) throw new Error('Run bun run fetch-engine to provision the managed browser before preparing profiles');
		verifyPinnedPreviewTestBrowser(browser);
		const cache = resolve(values.cache ?? join(ROOT, '.cache/yampdf/consumer-runtime-archives'));
		mkdirSync(cache, { recursive: true });
		const directory = mkdtempSync(join(cache, 'toolchains-'));
		try {
			const profile = readRuntimeInput({ archive, workerExecutable, browser, ...toolsFor(directory, cache, values.offline ?? false) });
			const output = resolve(values.output);
			mkdirSync(dirname(output), { recursive: true });
			const pending = mkdtempSync(join(dirname(output), '.runtime-profile-'));
			try {
				const manifest = join(pending, 'profiles.json');
				writeFileSync(manifest, JSON.stringify(profile, null, 2) + '\n');
				renameSync(manifest, output);
			} finally {
				rmSync(pending, { recursive: true, force: true });
			}
			console.log(output);
		} catch (error) {
			rmSync(directory, { recursive: true, force: true });
			throw error;
		}
	}
}
