#!/usr/bin/env bun
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { chmod, copyFile, lstat, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { componentVersionAt } from '../release/engine/planner.service.ts';
import { loadRegistryAt } from '../release/engine/registry.helper.ts';

const usage = `Usage: bun tools/scripts/package/worker-assets.script.ts <worker-input.json> <new-output-directory>
The input contains schemaVersion, releaseTag, revision, coreVersion and assets.
Each asset contains target, filename, bytes, sha256 and path to a verified executable.
Paths are relative to the input JSON. The output contains the raw release assets and worker-assets.json.`;

async function stageWorkerAssets(inputPath: string, output: string): Promise<void> {
	const input: unknown = await Bun.file(inputPath).json();
	const manifest = parseWorkerAssetManifest(input);
	const tagRef = `refs/tags/${manifest.releaseTag}`;
	if (git(['cat-file', '-t', tagRef]).trim() !== 'tag'
		|| git(['rev-parse', '--verify', `${tagRef}^{commit}`]).trim() !== manifest.revision) {
		throw new Error('Worker assets must match the exact annotated release tag');
	}
	git(['merge-base', '--is-ancestor', manifest.revision, 'refs/remotes/origin/main']);
	const core = loadRegistryAt(manifest.revision, ROOT)?.components.core;
	if (!core || componentVersionAt(manifest.revision, 'core', core, ROOT) !== manifest.coreVersion) {
		throw new Error('Worker assets must match the tagged core version');
	}

	const paths = new Map<string, string>();
	for (const { target, path } of (input as { assets: { target: string; path?: unknown }[] }).assets) {
		if (typeof path !== 'string' || !path.trim()) throw new Error(`Missing verified input path for ${target}`);
		paths.set(target, resolve(dirname(inputPath), path));
	}
	if (existsSync(output)) throw new Error('Choose a new worker asset output directory');
	const staging = await mkdtemp(join(dirname(output), `.${basename(output)}-`));
	try {
		for (const asset of manifest.assets) {
			const source = paths.get(asset.target)!;
			const sourceStat = await lstat(source);
			if (!sourceStat.isFile() || sourceStat.size !== asset.bytes) throw new Error(`Invalid input file for ${asset.target}`);
			const destination = join(staging, asset.filename);
			await copyFile(source, destination);
			const hash = createHash('sha256');
			let size = 0;
			for await (const chunk of createReadStream(destination)) {
				size += chunk.length;
				if (size > asset.bytes) throw new Error(`Worker asset size mismatch for ${asset.target}`);
				hash.update(chunk);
			}
			if (size !== asset.bytes || hash.digest('hex') !== asset.sha256) {
				throw new Error(`Worker asset digest or size mismatch for ${asset.target}`);
			}
			await chmod(destination, 0o755);
		}
		await writeFile(join(staging, 'worker-assets.json'), `${JSON.stringify(manifest, null, 2)}\n`);
		await rename(staging, output);
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
}

if (import.meta.main) {
	const args = process.argv.slice(2);
	if (args.length === 1 && args[0] === '--help') console.log(usage);
	else if (args.length === 2) await stageWorkerAssets(resolve(args[0]!), resolve(args[1]!));
	else {
		console.error(usage);
		process.exitCode = 1;
	}
}
