import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repository = 'CartagoGit/yampdf';
export const registryEvidenceSha256 = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
export function readRegistryGithub(path: string, maximumBytes = 16 * 1024 * 1024): Buffer {
	return execFileSync('gh', ['api', '--method', 'GET', `repos/${repository}/${path}`],
		{ timeout: 30_000, maxBuffer: maximumBytes, stdio: ['ignore', 'pipe', 'pipe'] });
}
export function readRegistryWorkflowArchive(run: number, name: string, commit: string, read = readRegistryGithub) {
	if (!Number.isSafeInteger(run) || run <= 0 || !/^[a-z0-9][a-z0-9.-]{0,119}$/u.test(name) || !/^[a-f0-9]{40}$/u.test(commit))
		throw new Error('Invalid workflow evidence identity');
	const list = JSON.parse(read(`actions/runs/${run}/artifacts?per_page=100`).toString());
	if (!Number.isInteger(list.total_count) || list.total_count > 100 || !Array.isArray(list.artifacts) || list.artifacts.length > 100)
		throw new Error('Unbounded artifact list');
	const matches = list.artifacts.filter((item: any) => item.name === name);
	if (matches.length !== 1) throw new Error('Expected one exact registry workflow artifact');
	const item = matches[0];
	if (item.expired !== false || !Number.isSafeInteger(item.id) || item.id <= 0 || item.workflow_run?.id !== run || item.workflow_run.head_sha !== commit)
		throw new Error('Artifact source differs');
	const zip = read(`actions/artifacts/${item.id}/zip`);
	const sha256 = registryEvidenceSha256(zip);
	if (item.digest !== `sha256:${sha256}`) throw new Error('Artifact digest differs');
	return { zip, id: item.id as number, sha256 };
}

export function readRegistryWorkflowArtifact(run: number, attempt: number, prefix: string, file: string, commit: string, allowOtherMembers = false): Buffer {
	if (!Number.isSafeInteger(attempt) || attempt <= 0 || !/^[a-z0-9-]+$/u.test(prefix) || !/^[a-z0-9-]+\.json$/u.test(file))
		throw new Error('Invalid workflow evidence identity');
	const { zip } = readRegistryWorkflowArchive(run, `${prefix}-${run}-${attempt}`, commit);
	return readRegistryArchiveMember(zip, file, allowOtherMembers);
}

export function readRegistryArchiveMember(zip: Buffer, file: string, allowOtherMembers = false): Buffer {
	if (!/^[a-z0-9-]+\.json$/u.test(file)) throw new Error('Invalid workflow evidence member');
	const dir = mkdtempSync(join(tmpdir(), 'yampdf-registry-record-'));
	try {
		const path = join(dir, 'artifact.zip');
		writeFileSync(path, zip, { mode: 0o600 });
		const members = execFileSync('unzip', ['-Z1', path], { encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024 }).trim().split('\n');
		if (members.length > 100 || members.filter(member => member === file).length !== 1
			|| members.some(member => !/^[a-zA-Z0-9._-]+$/u.test(member) || member === '.' || member === '..')
			|| new Set(members).size !== members.length || !allowOtherMembers && members.length !== 1) throw new Error('Unexpected artifact inventory');
		return execFileSync('unzip', ['-p', path, file], { timeout: 10_000, maxBuffer: 1024 * 1024 });
	} finally { rmSync(dir, { recursive: true, force: true }); }
}
