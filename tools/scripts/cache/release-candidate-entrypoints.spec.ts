import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'bun:test';
import { markRepositoryCache } from './repository-cache.service.ts';

const source = resolve(import.meta.dir, '../../..');
const output = 'synthetic exact candidate archive';
const sha256 = createHash('sha256').update(output).digest('hex');

function prepareFixture(root: string, commit: string, version: string): string {
	const directory = join(markRepositoryCache(root, 'registry-candidates', commit, false), 'php');
	mkdirSync(directory);
	const path = join(directory, 'package.zip');
	writeFileSync(path, output);
	writeFileSync(join(directory, 'receipt.json'), JSON.stringify({ schemaVersion: 1, component: 'php', version, commit, artifacts: [{ file: 'package.zip', bytes: output.length, sha256 }], consumers: [{ platform: 'linux', archives: [sha256] }] }));
	return path;
}

// Deliberately synthetic historical evidence in an isolated clone; no registry access.
test.skipIf(process.platform !== 'linux')('normal prepare and Git record entrypoints compact finalized archives and preserve the current candidate', () => {
	const scratch = mkdtempSync(join(tmpdir(), 'yampdf-release-entrypoints-'));
	const root = join(scratch, 'source');
	const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
	try {
		const head = git(source, 'rev-parse', 'HEAD');
		git(source, 'clone', '--quiet', '--shared', '--no-checkout', source, root);
		git(root, 'checkout', '--quiet', '--detach', head);
		const ledgerPath = join(root, 'releases/state.json');
		const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'));
		const { revision, tag } = ledger.lastRelease;
		git(root, 'update-ref', 'refs/remotes/origin/main', revision);
		const old = 'a'.repeat(40);
		const pending = 'b'.repeat(40);
		const priorVersion = '0.0.1';
		ledger.publicationHistory = { ...ledger.publicationHistory, php: { ...ledger.publicationHistory?.php, [priorVersion]: { registry: 'packagist', kind: 'verified-composer-p2-publication', version: priorVersion, commit: old, bodySha256: 'c'.repeat(64), publicDefaultConsumer: { sha256: 'd'.repeat(64) } } } };
		writeFileSync(ledgerPath, JSON.stringify(ledger));
		const historical = prepareFixture(root, old, priorVersion);
		const current = prepareFixture(root, head, ledger.versions.php);
		const waiting = prepareFixture(root, pending, '0.0.2');
		const run = (script: string, ...args: string[]) => execFileSync(process.execPath, [join(root, script), ...args], { cwd: root, encoding: 'utf8', timeout: 60_000 });
		const receipt = JSON.parse(run('tools/scripts/package/registry-candidate.script.ts', '--prepare-component=php'));
		expect(receipt.commit).toBe(head);
		expect(existsSync(historical)).toBe(false);
		expect(existsSync(current)).toBe(true);
		expect(existsSync(waiting)).toBe(true);
		// Simulate interrupted cleanup after the publication witness was persisted.
		writeFileSync(historical, output);
		expect(run('tools/scripts/release/engine/record.script.ts', `--revision=${revision}`, `--tag=${tag}`)).toContain(`recorded ${tag}`);
		expect(existsSync(historical)).toBe(false);
		expect(existsSync(current)).toBe(true);
		expect(existsSync(waiting)).toBe(true);
	} finally { rmSync(scratch, { recursive: true, force: true }); }
}, 90_000);
