import { chmodSync, copyFileSync, existsSync, mkdtempSync, readlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export { observeScopedEngineExit, orphanEnginePids, orphanEnginePidsForScope } from '../../../libs/native/engine-process.helper.ts';

/** The executable identity for a PID, used to distinguish fork-before-exec from the actual engine. */
export function processExecutable(pid: number): string {
	return readlinkSync(`/proc/${pid}/exe`, 'utf8');
}

export interface SyntheticEngineFixture {
	directory: string;
	executablePath: string;
	args: string[];
}

/**
 * Build an inert, live process whose executable path matches the engine scan.
 * Prefer the built worker, which blocks waiting for framed stdin; the bash
 * builtin fallback keeps standalone helper tests independent of cargo.
 */
export function createSyntheticEngineFixture(workerPath?: string): SyntheticEngineFixture {
	if (workerPath && !existsSync(workerPath)) throw new Error(`synthetic worker fixture is missing: ${workerPath}`);
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-engine-proof-'));
	const executablePath = join(directory, 'chrome-headless-shell');
	const sourcePath = workerPath ?? '/bin/bash';
	copyFileSync(sourcePath, executablePath);
	chmodSync(executablePath, 0o755);
	return {
		directory,
		executablePath,
		args: workerPath ? [] : ['-c', 'read -r -t 300'],
	};
}

/** Drain all child stderr while retaining at most the last 4 KiB for failure diagnostics. */
export async function collectProcessStderr(stream: ReadableStream<Uint8Array> | null): Promise<string> {
	if (!stream) return '';
	const reader = stream.getReader();
	const decoder = new TextDecoder();
	let retained = '';
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			retained = (retained + decoder.decode(value, { stream: true })).slice(-4096);
		}
		retained = (retained + decoder.decode()).slice(-4096);
		return retained;
	} finally {
		reader.releaseLock();
	}
}
