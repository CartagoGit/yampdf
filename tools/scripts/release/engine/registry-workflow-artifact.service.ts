import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repository = 'CartagoGit/yampdf';
export const registryEvidenceSha256 = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
export function readRegistryGithub(path: string): Buffer {
	return execFileSync('gh', ['api', '--method', 'GET', `repos/${repository}/${path}`],
		{ timeout: 30_000, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}
export function readRegistryWorkflowArtifact(run: number, attempt: number, prefix: string, file: string, commit: string, allowOtherMembers = false): Buffer {
	if (!Number.isSafeInteger(run) || run <= 0 || !Number.isSafeInteger(attempt) || attempt <= 0 || !/^[a-z0-9-]+$/u.test(prefix)
		|| !/^[a-z0-9-]+\.json$/u.test(file) || !/^[a-f0-9]{40}$/u.test(commit)) throw new Error('Invalid workflow evidence identity');
	const name = `${prefix}-${run}-${attempt}`;
	const list = JSON.parse(readRegistryGithub(`actions/runs/${run}/artifacts?per_page=100`).toString());
	if (list.total_count > 100 || !Array.isArray(list.artifacts)) throw new Error('Unbounded artifact list');
	const matches = list.artifacts.filter((item: any) => item.name === name);
	if (matches.length !== 1) throw new Error('Expected one exact registry workflow artifact');
	const item = matches[0];
	if (item.expired || !Number.isSafeInteger(item.id) || item.id <= 0 || item.workflow_run?.id !== run || item.workflow_run.head_sha !== commit)
		throw new Error('Artifact source differs');
	const zip = readRegistryGithub(`actions/artifacts/${item.id}/zip`);
	if (item.digest !== `sha256:${registryEvidenceSha256(zip)}`) throw new Error('Artifact digest differs');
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
