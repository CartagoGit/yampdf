#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { prepareNpmCandidate } from './prepare-npm-candidate.script.ts';

type PreparationRunner = NonNullable<Parameters<typeof prepareNpmCandidate>[0]>;

const MAX_ENGINE_BYTES = 64 * 1024 * 1024;
const MAX_RECEIPT_BYTES = 16 * 1024;
const engineDigest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

function enginePath(root: string): string {
	const filename = process.platform === 'win32' ? 'yampdf-engine.exe' : 'yampdf-engine';
	return join(productPaths(root).core, 'target', 'release', filename);
}

function readRegularFile(path: string, limit: number): Buffer | undefined {
	const stat = lstatSync(path, { throwIfNoEntry: false });
	return stat?.isFile() && stat.size > 0 && stat.size <= limit ? readFileSync(path) : undefined;
}

interface WorkerEngineIdentity {
	commit: string;
	projectTag: string;
	tsTag: string;
	promotion: string;
	run: string;
	attempt: string;
}

/** Admit the engine built by the exact Linux worker job into a fresh checkout. */
export function stageWorkerEngine(directory: string, identity: WorkerEngineIdentity, root = process.cwd()): string {
	const receiptBytes = readRegularFile(join(directory, 'receipt.json'), MAX_RECEIPT_BYTES);
	const receipt: Record<string, unknown> | null = receiptBytes ? JSON.parse(receiptBytes.toString('utf8')) : null;
	const expected = { schemaVersion: 1, ...identity, target: 'linux-x64-glibc' };
	if (!/^[a-f0-9]{40}$/u.test(identity.commit) || !identity.projectTag || !identity.tsTag
		|| ![identity.promotion, identity.run, identity.attempt].every(value => /^[1-9][0-9]*$/u.test(value))
		|| !receipt || Object.entries(expected).some(([field, value]) => receipt[field] !== value)) {
		throw new Error('The npm worker engine receipt does not match the exact release and run attempt');
	}
	const engine = readRegularFile(join(directory, 'yampdf-engine'), MAX_ENGINE_BYTES);
	if (!engine || engineDigest(engine) !== receipt.sha256) {
		throw new Error('The npm worker engine digest does not match its receipt');
	}
	const destination = enginePath(root);
	mkdirSync(dirname(destination), { recursive: true });
	writeFileSync(destination, engine, { flag: 'wx', mode: 0o755 });
	return receipt.sha256;
}

/** Reuse the staged engine manager while preserving native activation and package admission. */
export function preparePreviewNpmCandidate(
	digest: string,
	execute: PreparationRunner = (command, args) => spawnSync(command, args, { stdio: 'inherit' }),
	root = process.cwd(),
): number {
	const staged = readRegularFile(enginePath(root), MAX_ENGINE_BYTES);
	if (!/^[a-f0-9]{64}$/u.test(digest) || !staged || engineDigest(staged) !== digest) {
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
	const stagedPrefix = '--staged-engine-sha256=';
	const workerPrefix = '--worker-engine-artifact=';
	if (option?.startsWith(stagedPrefix) && !extra.length) {
		process.exitCode = preparePreviewNpmCandidate(option.slice(stagedPrefix.length));
	} else if (option?.startsWith(workerPrefix) && extra.length === 4) {
		const [commit, projectTag, tsTag, promotion] = extra as [string, string, string, string];
		const run = process.env.GITHUB_RUN_ID ?? '';
		const attempt = process.env.GITHUB_RUN_ATTEMPT ?? '';
		const digest = stageWorkerEngine(option.slice(workerPrefix.length), { commit, projectTag, tsTag, promotion, run, attempt });
		process.exitCode = preparePreviewNpmCandidate(digest);
	} else {
		throw new Error('Expected the staged Preview engine digest or the exact npm worker engine artifact');
	}
}
