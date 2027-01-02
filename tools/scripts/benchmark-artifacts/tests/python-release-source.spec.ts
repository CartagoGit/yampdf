import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import ledger from '../../../../releases/state.json';

const workflow = Bun.YAML.parse(readFileSync('.github/workflows/benchmarks.yml', 'utf8')) as {
	jobs: { refresh: { steps: { id?: string; run: string }[] } };
};
const script = workflow.jobs.refresh.steps.find(step => step.id === 'python-candidate')!.run;
const selector = script.match(/source=\$\(jq -er '([^']+)' releases\/state.json/u)![1]!;
const receipt = ledger.publicationReceipts.python;

function select(patch: Record<string, unknown> = {}) {
	return execFileSync('jq', ['-r', selector], {
		input: JSON.stringify({ published: ledger.published, publicationReceipts: { python: { ...receipt, ...patch } } }),
		encoding: 'utf8',
	}).trim();
}

test('the hosted Python benchmark follows the exact publisher attempt and verified public wheel', () => {
	execFileSync('bash', ['-n'], { input: script });
	const wheel = receipt.files.find(item => item.format === 'wheel')!;
	expect(select()).toBe([receipt.run, receipt.attempt, receipt.version, receipt.commit, wheel.sha256].join('\t'));
	expect(script).not.toContain('gh run list');
	expect(script).toContain('done <<< "$source"');
	expect(script).toContain('"$version" != "$published_version" || "$commit" != "$published_commit"');
	expect(script).toContain('!= "$published_sha"');
});

test('missing, ambiguous and mismatched receipts cannot fall back to older candidates', () => {
	for (const patch of [{ run: null }, { attempt: 0 }, { attempt: 1.5 }, { commit: 'a'.repeat(40) }, { version: '0.0.0' },
		{ publicConsumer: null }, { files: [] }, { files: [...receipt.files, ...receipt.files] }]) {
		expect(select(patch)).toBe('');
	}
});
