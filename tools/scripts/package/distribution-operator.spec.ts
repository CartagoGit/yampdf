import { expect, test } from 'bun:test';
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
