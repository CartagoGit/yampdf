import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openRepositoryFixture } from '../../../cache/repository-cache.service.ts';
import { ROOT } from '../git.helper.ts';
import { runAlphaEvidence, updateAlphaEvidenceLedger } from '../record-alpha-distribution.script.ts';
import type { AlphaDistributionEvidence } from '../alpha-distribution-gate.service.ts';

const publicReceipt = { version: '0.18.2', integrity: 'test-integrity' };
const release = { tag: 'v0.48.0', commit: 'a'.repeat(40), version: '0.48.0', abiVersion: 0 };
const evidence: AlphaDistributionEvidence = {
	schemaVersion: 1, releaseTag: release.tag, releaseCommit: release.commit, matrixSha256: 'b'.repeat(64), lanes: [],
};

function fixture() {
	const owned = openRepositoryFixture(ROOT);
	const directory = join(owned.path, 'releases');
	mkdirSync(directory);
	const ledger = join(directory, 'state.json');
	const initial = { lastRelease: { tag: release.tag, revision: release.commit },
		versions: { ts: '0.18.2' }, publicationReceipts: { ts: publicReceipt } };
	writeFileSync(ledger, `${JSON.stringify(initial, null, 2)}\n`);
	const git = (...args: string[]) => execFileSync('git', args, { cwd: owned.path, encoding: 'utf8' }).trim();
	git('init', '--quiet');
	git('add', 'releases/state.json');
	git('-c', 'user.name=Evidence fixture', '-c', 'user.email=evidence@example.test', 'commit', '--quiet', '-m', 'Initial ledger');
	const plan = { schemaVersion: 1 as const, kind: 'public-distribution-plan' as const, release,
		ledgerCommit: git('rev-parse', 'HEAD'), complete: false as const, lanes: [] };
	return { ...owned, plan, ledger, initial };
}

test('recording adds only the verified alpha evidence and is byte-idempotent on retry', () => {
	const f = fixture();
	try {
		expect(updateAlphaEvidenceLedger(f.plan, evidence, f.path)).toBe(true);
		const after = readFileSync(f.ledger, 'utf8');
		expect(JSON.parse(after)).toEqual({ ...f.initial, alphaDistributionEvidence: evidence });
		expect(updateAlphaEvidenceLedger(f.plan, evidence, f.path)).toBe(false);
		expect(readFileSync(f.ledger, 'utf8')).toBe(after);
	} finally { f.dispose(); }
});

test('a different release, commit, concurrent lock or edited ledger blocks recording', () => {
	const f = fixture();
	const root = f.path;
	try {
		expect(() => updateAlphaEvidenceLedger(f.plan, { ...evidence, releaseTag: 'v0.47.0' }, root)).toThrow('different release');
		expect(() => updateAlphaEvidenceLedger({ ...f.plan, ledgerCommit: 'c'.repeat(40) }, evidence, root)).toThrow('commit changed');
		mkdirSync(join(root, '.cache/yampdf/locks'), { recursive: true });
		writeFileSync(join(root, '.cache/yampdf/locks/record-alpha-distribution.lock'), 'held');
		expect(() => updateAlphaEvidenceLedger(f.plan, evidence, root)).toThrow();
		expect(readFileSync(join(root, '.cache/yampdf/locks/record-alpha-distribution.lock'), 'utf8')).toBe('held');
	} finally { f.dispose(); }

	const edited = fixture();
	try {
		writeFileSync(edited.ledger, '{}\n');
		expect(() => updateAlphaEvidenceLedger(edited.plan, evidence, edited.path)).toThrow('Working release ledger differs');
		expect(readFileSync(edited.ledger, 'utf8')).toBe('{}\n');
	} finally { edited.dispose(); }
});

test('an untrusted report cannot be submitted as a ledger recording and --record requires a live run', async () => {
	await expect(runAlphaEvidence(['--tag=v0.48.0', '--matrix=claimed-report.json', '--record'])).rejects.toThrow();
	await expect(runAlphaEvidence(['--tag=v0.48.0', '--record'])).rejects.toThrow('Usage:');
});
