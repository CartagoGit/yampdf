import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runDistribution } from './distribution-operator.script.ts';

const refused = () => { throw new Error('Unexpected GitHub Actions call'); };

test('plans a candidate without invoking GitHub Actions', () => {
	expect(runDistribution(['php', '0.10.2', '46'], refused)).toEqual({
		action: 'plan',
		repository: 'CartagoGit/yampdf',
		workflow: 'registry-candidate.yml',
		branch: 'develop',
		component: 'php',
		version: '0.10.2',
		tag: 'php/v0.10.2',
		promotion: 46,
		format: 'composer-source',
	});
	expect(runDistribution(['go', '0.1.11', '47'], refused)).toMatchObject({ format: 'go-module', tag: 'go/v0.1.11' });
	expect(runDistribution(['--help'], refused)).toContain('COMPONENT VERSION MERGED_PR');
});

test('only explicit staging invokes the read-only candidate workflow with exact inputs', () => {
	const calls: string[][] = [];
	const result = runDistribution(['ts', '0.12.0-alpha.1', '48', '--stage'], (args) => {
		calls.push([...args]);
		return 'https://github.com/CartagoGit/yampdf/actions/runs/50';
	});
	expect(calls).toEqual([[
		'workflow', 'run', 'registry-candidate.yml', '--repo', 'CartagoGit/yampdf', '--ref', 'develop',
		'-f', 'component=ts', '-f', 'tag=ts/v0.12.0-alpha.1', '-f', 'promotion=48',
	]]);
	expect(result).toMatchObject({ action: 'stage', run: 'https://github.com/CartagoGit/yampdf/actions/runs/50' });
});

test('rejects unsupported, ambiguous and malformed requests before a workflow call', () => {
	expect(() => runDistribution(['preview', '1.0.0', '48', '--stage'], refused)).toThrow('Unsupported');
	expect(() => runDistribution(['ts', 'latest', '48', '--stage'], refused)).toThrow('exact component');
	expect(() => runDistribution(['ts', '0.0.0', '48', '--stage'], refused)).toThrow('exact component');
	expect(() => runDistribution(['ts', '0.12.0', '48.5', '--stage'], refused)).toThrow('promotion PR');
	expect(() => runDistribution(['ts', '0.12.0', '48', '--workflow=publish-npm.yml'], refused)).toThrow('Unknown option');
});

test('plans only verification-backed release assets without calling GitHub or publishing', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'yampdf-release-assets-'));
	const commit = 'a'.repeat(40);
	const certifiedCandidate = 'b'.repeat(40);
	const filename = 'yampdf-composer.zip';
	const bytes = Buffer.from('synthetic registry archive');
	const sha256 = createHash('sha256').update(bytes).digest('hex');
	const args = ['php', '0.10.3', '50', '--candidate', directory, '--commit', commit];
	const identity = { component: 'php', version: '0.10.3', commit };
	const receipt = {
		schemaVersion: 1, ...identity, artifacts: [{ file: filename, bytes: bytes.length, sha256 }],
		consumers: [{ platform: 'linux-x64-glibc', archives: [sha256] }],
	};
	try {
		await writeFile(join(directory, filename), bytes);
		await writeFile(join(directory, 'provenance.json'), JSON.stringify({
			schemaVersion: 1, ...identity, tag: 'php/v0.10.3', pullRequest: 50, certifiedCandidate,
		}));
		const receiptPath = join(directory, 'receipt.json');
		await writeFile(receiptPath, JSON.stringify(receipt));
		const checksum = `${sha256}  ${filename}\n`;
		expect(await runDistribution(args, refused)).toMatchObject({
			action: 'attachment-plan',
			tag: 'php/v0.10.3',
			attachment: {
				commit, certifiedCandidate, status: 'awaiting-registry-verification',
				assets: [
					{ kind: 'archive', name: filename, bytes: bytes.length, sha256 },
					{ kind: 'checksum', name: `${filename}.sha256`, text: checksum,
						bytes: Buffer.byteLength(checksum), sha256: createHash('sha256').update(checksum).digest('hex') },
				],
			},
		});
		await expect(runDistribution(['php', '0.10.3', '51', ...args.slice(3)], refused)).rejects.toThrow('provenance differs');
		expect(() => runDistribution([...args, '--stage'], refused)).toThrow('without --stage');

		await writeFile(receiptPath, JSON.stringify({
			...receipt,
			artifacts: [{ file: '../outside.zip', bytes: bytes.length, sha256 }],
		}));
		await expect(runDistribution(args, refused)).rejects.toThrow('Invalid release asset name');
		await writeFile(receiptPath, JSON.stringify({
			...receipt,
			artifacts: [{ file: filename, bytes: 2 * 1024 ** 3, sha256 }],
		}));
		await expect(runDistribution(args, refused)).rejects.toThrow('under 2 GiB');
		await writeFile(receiptPath, JSON.stringify({
			...receipt,
			artifacts: [...receipt.artifacts, { file: `${filename}.sha256`, bytes: bytes.length, sha256 }],
		}));
		await expect(runDistribution(args, refused)).rejects.toThrow('Conflicting release asset name');
		await writeFile(receiptPath, JSON.stringify(receipt));
		await writeFile(join(directory, filename), Buffer.alloc(bytes.length));
		await expect(runDistribution(args, refused)).rejects.toThrow('hash mismatch');
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});
