import { expect, test } from 'bun:test';
import { distributionOperator } from './distribution-operator.script.ts';
import type { CommandRunner } from '../release/release.script.ts';

const requested = ['--component=ts', '--tag=ts/v0.11.1', '--promotion=45'];
const noCommands: CommandRunner = () => { throw new Error('Unexpected external command'); };

test('plans a candidate offline from canonical component and distribution entries', () => {
	expect(distributionOperator([], noCommands)).toContain('<plan|stage>');
	expect(JSON.parse(distributionOperator(['--', 'plan', ...requested], noCommands))).toEqual({
		workflow: 'registry-candidate.yml', destination: 'npm', format: 'npm-archive', version: '0.11.1',
		inputs: { component: 'ts', tag: 'ts/v0.11.1', promotion: '45' },
	});
	expect(JSON.parse(distributionOperator(['plan', '--component=go', '--tag=product/yampdf/bindings/go/v0.1.10', '--promotion=45'], noCommands)))
		.toMatchObject({ destination: 'go-modules', version: '0.1.10' });
});

test('refuses registry publishing, wrong tags, unsupported components, and invalid PR numbers before any external command', () => {
	expect(() => distributionOperator(['publish', ...requested], noCommands)).toThrow('Unknown distribution action');
	expect(() => distributionOperator(['stage', '--component=preview', '--tag=preview/v0.5.1', '--promotion=45'], noCommands)).toThrow('Unknown registry component');
	expect(() => distributionOperator(['stage', '--component=ts', '--tag=core/v0.10.1', '--promotion=45'], noCommands)).toThrow('exact component tag');
	expect(() => distributionOperator(['stage', '--component=ts', '--tag=ts/v0.0.0', '--promotion=45'], noCommands)).toThrow('exact component tag');
	expect(() => distributionOperator(['stage', '--component=ts', '--tag=ts/v0.11.1', '--promotion=045'], noCommands)).toThrow('positive merged promotion');
	expect(() => distributionOperator(['stage', ...requested, '--promotion=46'], noCommands)).toThrow('Duplicate --promotion');
});

test('dispatches only the existing candidate workflow on the repository default branch', () => {
	const calls: { command: string; args: readonly string[] }[] = [];
	const runner: CommandRunner = (command, args) => {
		calls.push({ command, args });
		const stdout = calls.length === 1 ? 'git@github.com:CartagoGit/yampdf.git' : calls.length === 2 ? 'develop' : 'queued';
		return { status: 0, stdout, stderr: '' };
	};
	expect(distributionOperator(['stage', ...requested], runner)).toBe('queued');
	expect(calls).toEqual([
		{ command: 'git', args: ['remote', 'get-url', 'origin'] },
		{ command: 'gh', args: ['repo', 'view', 'CartagoGit/yampdf', '--json', 'defaultBranchRef', '--jq', '.defaultBranchRef.name'] },
		{ command: 'gh', args: ['workflow', 'run', 'registry-candidate.yml', '--repo', 'CartagoGit/yampdf', '--ref', 'develop',
			'--raw-field', 'component=ts', '--raw-field', 'tag=ts/v0.11.1', '--raw-field', 'promotion=45'] },
	]);
});
