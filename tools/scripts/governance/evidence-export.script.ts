#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { buildGovernanceEvidence, type GovernanceEvidenceInput } from './evidence.model.ts';

function command(program: string, args: string[]): string | null {
	const result = spawnSync(program, args, { encoding: 'utf8', timeout: 15_000 });
	return result.status === 0 ? result.stdout : null;
}

function readReceipt(path: string | undefined): string | null | undefined {
	if (!path) return undefined;
	try { return readFileSync(path, 'utf8'); }
	catch (error) { return (error as NodeJS.ErrnoException).code === 'ENOENT' ? undefined : null; }
}

function fixture(): GovernanceEvidenceInput {
	const integrationSha = 'a'.repeat(40);
	return {
		integrationSha,
		workRefRows: `${integrationSha}\trefs/heads/wip/implement/sample/f-01234567-S1/example\n`,
		workStatusJson: JSON.stringify({ units: { live: 1, idle: 0, abandoned: 0, delivered: 0, waiting: 0 } }),
		certificationJson: JSON.stringify({
			candidateSha: integrationSha,
			covered: true,
			surfaces: [{ name: 'preview', covered: true, evidence: { candidateSha: integrationSha, certifiedSha: integrationSha } }],
		}),
	};
}

const args = process.argv.slice(2);
const certificate = args[0]?.startsWith('--certification=') ? args[0].slice('--certification='.length) : undefined;
if (args.length > 1 || (args[0] !== undefined && args[0] !== '--fixture' && !certificate)) {
	console.error('Usage: evidence-export.script.ts [--fixture | --certification=FILE]');
	process.exit(64);
}
const usingFixture = args[0] === '--fixture';
const input = usingFixture ? fixture() : {
	integrationSha: command('git', ['rev-parse', '--verify', 'origin/develop^{commit}'])?.trim() ?? null,
	workRefRows: command('git', ['for-each-ref', '--format=%(objectname)%09%(refname)', 'refs/heads/wip/', 'refs/remotes/origin/wip/']),
	workStatusJson: command('delendai', ['--json', 'work', 'status']),
	certificationJson: readReceipt(certificate),
};
console.log(JSON.stringify(buildGovernanceEvidence(input, usingFixture ? '2026-01-01T00:00:00.000Z' : undefined), null, 2));
