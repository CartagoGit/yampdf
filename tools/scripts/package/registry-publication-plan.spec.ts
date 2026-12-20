import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import distribution from '../../../releases/distribution.json';
import state from '../../../releases/state.json';
import { ROOT } from '../release/engine/registry.helper.ts';
import { planRegistryPublication } from './registry-publication-plan.script.ts';

const guide = readFileSync(join(ROOT, 'docs/distribution.md'), 'utf8');

test('publisher catalog describes every candidate without enabling another registry', async () => {
	expect(Object.keys(distribution.publishers).sort()).toEqual(Object.keys(distribution.candidateFormats).sort());
	for (const component of Object.keys(distribution.publishers)) {
		const plan = await planRegistryPublication(component);
		expect(plan.action).toBe('read-only-registry-publication-plan');
		expect(plan.onboarding.owner).toBe('CartagoGit');
		expect(plan.onboarding.repository).toBe('yampdf');
		expect(plan.onboarding.registryWriteAuthorized).toBe(component === 'ts');
		expect(plan.verifiedCandidate).toBeNull();
		const { workflow, environment } = plan.onboarding;
		if (workflow && environment) {
			expect(guide).toContain(workflow);
			expect(guide).toContain(environment);
			expect(plan.onboarding.workflowPresent).toBe(existsSync(join(ROOT, '.github/workflows', workflow)));
		}
		for (const variable of [...plan.onboarding.environmentSecrets, ...plan.onboarding.environmentVariables]) expect(guide).toContain(variable);
	}
});

test('root Composer, Git Go module and prospective NuGet/Maven identities use actual manifests', async () => {
	const php = await planRegistryPublication('php');
	expect(php.onboarding).toMatchObject({ package: 'yampdf/yampdf', packageManifest: 'composer.json', mode: 'repository-index', workflow: null });
	expect(php.versionForRegistry).toBe(state.lastRelease.tag.slice(1));
	const go = await planRegistryPublication('go');
	expect(go.onboarding.package).toBe('github.com/CartagoGit/yampdf/product/yampdf/bindings/go');
	expect(go.moduleTag).toBe(`product/yampdf/bindings/go/v${go.releasedVersion}`);
	const dotnet = await planRegistryPublication('dotnet');
	expect(dotnet.onboarding).toMatchObject({ package: 'YamPdf', workflow: 'publish-nuget.yml', environmentVariables: ['NUGET_USER'] });
	const java = await planRegistryPublication('java');
	expect(java.onboarding).toMatchObject({ package: 'io.yampdf:yampdf-java', namespace: 'io.yampdf', workflow: 'publish-maven.yml' });
	for (const plan of [go, dotnet, java]) {
		expect(plan.configuredRegistry).toBeNull();
		expect(plan.verifiedPublishedVersion).toBeNull();
		expect(plan.onboarding.registryWriteAuthorized).toBe(false);
	}
});

test('candidate dry-run binds the verified exact provenance to the archive receipt', async () => {
	const commit = 'a'.repeat(40);
	const certifiedCandidate = 'b'.repeat(40);
	const request = { component: 'python', tag: 'python/v0.14.1', pullRequest: 74 };
	const candidate = { directory: '/fixture/candidate', tag: request.tag, promotion: request.pullRequest };
	const archive = { kind: 'archive' as const, name: 'yampdf.whl', bytes: 42, sha256: 'c'.repeat(64) };
	const provenance = { ...request, schemaVersion: 1 as const, commit, version: '0.14.1', certifiedCandidate };
	const verifies = {
		provenance: (actual: typeof request) => {
			expect(actual).toEqual(request);
			return provenance;
		},
		assets: async (directory: string, expected: object) => {
			expect(directory).toBe(candidate.directory);
			expect(expected).toEqual({ component: 'python', tag: request.tag, promotion: 74, commit, version: '0.14.1' });
			return { commit, certifiedCandidate, assets: [archive], status: 'awaiting-registry-verification' as const };
		},
	};
	const plan = await planRegistryPublication('python', candidate, ROOT, verifies);
	expect(plan.verifiedCandidate).toEqual({ version: '0.14.1', tag: request.tag, promotion: 74, commit, certifiedCandidate, status: 'awaiting-registry-verification', archives: [archive] });
	expect(plan.onboarding.registryWriteAuthorized).toBe(false);
	await expect(planRegistryPublication('python', candidate, ROOT, { ...verifies, provenance: () => { throw new Error('Invalid promotion or tag'); } })).rejects.toThrow('Invalid promotion or tag');
	await expect(planRegistryPublication('python', candidate, ROOT, { ...verifies, assets: async () => ({ commit, certifiedCandidate: 'd'.repeat(40), assets: [archive], status: 'awaiting-registry-verification' }) })).rejects.toThrow('exact certified promotion');
});

test('CLI cannot turn a read-only plan into a publication or accept partial candidate identity', () => {
	const script = join(import.meta.dir, 'registry-publication-plan.script.ts');
	for (const args of [['--component=python', '--publish'], ['--component=python', '--candidate=/tmp/test']]) {
		const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
		expect(result.status).toBe(1);
		expect(result.stdout).toBe('');
	}
});
