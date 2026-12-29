#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { prepareNpmCandidate } from './prepare-npm-candidate.script.ts';

type PreparationRunner = NonNullable<Parameters<typeof prepareNpmCandidate>[0]>;

/** Reuse the engine built and staged by the same exact Preview proof job. */
export function preparePreviewNpmCandidate(
	digest: string,
	execute: PreparationRunner = (command, args) => spawnSync(command, args, { stdio: 'inherit' }),
	root = process.cwd(),
): number {
	const filename = process.platform === 'win32' ? 'yampdf-engine.exe' : 'yampdf-engine';
	const binary = join(productPaths(root).core, 'target', 'release', filename);
	const staged = lstatSync(binary, { throwIfNoEntry: false });
	if (!/^[a-f0-9]{64}$/u.test(digest) || !staged?.isFile() || staged.size === 0 || staged.size > 64 * 1024 * 1024
		|| createHash('sha256').update(readFileSync(binary)).digest('hex') !== digest) {
		throw new Error('The staged engine manager does not match the verified build');
	}

	return prepareNpmCandidate((command, args) => {
		if (command === 'cargo' && args[0] === 'build' && args.at(-2) === '--bin' && args.at(-1) === 'yampdf-engine') {
			return { status: 0 };
		}
		return execute(command, args);
	});
}

if (import.meta.main) {
	const [option, ...extra] = process.argv.slice(2);
	const prefix = '--staged-engine-sha256=';
	if (!option?.startsWith(prefix) || extra.length) throw new Error('Expected the staged Preview engine digest');
	process.exitCode = preparePreviewNpmCandidate(option.slice(prefix.length));
}
