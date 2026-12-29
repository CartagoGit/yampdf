import { expect, test } from 'bun:test';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import distribution from '../../../releases/distribution.json';
import state from '../../../releases/state.json';
import { loadRegistry, ROOT } from '../release/engine/registry.helper.ts';
import { applyBump, formatVersion, parseVersion } from '../release/engine/version.helper.ts';
import { planRegistryPublication } from './registry-publication-plan.script.ts';

const guide = readFileSync(join(ROOT, 'docs/distribution.md'), 'utf8');

test('publisher catalog describes every candidate with exact owner-authorized registries', async () => {
	const declared = new Set([...Object.keys(distribution.candidateFormats), ...Object.keys(distribution.stagedPublishers)]);
	expect(Object.keys(distribution.publishers).every(component => declared.has(component))).toBe(true);
	for (const component of Object.keys(distribution.publishers)) {
		const plan = await planRegistryPublication(component);
		expect(plan.action).toBe('read-only-registry-publication-plan');
		expect(plan.onboarding.owner).toBe('CartagoGit');
		expect(plan.onboarding.repository).toBe('yampdf');
		const definition = loadRegistry(ROOT).components[component]!;
		const publisher = distribution.publishers[component as keyof typeof distribution.publishers];
		const inScope = !('bootstrap' in publisher) || publisher.bootstrap.componentTag === plan.componentTag
			|| (plan.componentTag !== null && Object.hasOwn(publisher.updates, plan.componentTag));
		expect(plan.onboarding.registryWriteAuthorized).toBe(publisher.registryWriteAuthorized
			&& definition.publishable && plan.configuredRegistry === plan.registry && inScope);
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

test('Ruby uses the dedicated staged descriptor with a bounded publication scope', async () => {
	const ruby = await planRegistryPublication('ruby');
	expect(ruby.configuredRegistry).toBe('rubygems');
	expect(ruby.onboarding).toMatchObject({
		package: 'yampdf', packageManifest: 'product/yampdf/bindings/ruby/yampdf.gemspec',
		workflow: 'publish-rubygems.yml', environment: 'publish-rubygems',
		registryWriteAuthorized: ruby.componentTag === distribution.publishers.ruby.bootstrap.componentTag
			|| (ruby.componentTag !== null && Object.hasOwn(distribution.publishers.ruby.updates, ruby.componentTag)),
	});
});

test('root Composer, Git Go module and prospective NuGet identities use actual manifests', async () => {
	const php = await planRegistryPublication('php');
	expect(php.onboarding).toMatchObject({ package: 'yampdf/yampdf', packageManifest: 'composer.json', mode: 'repository-index', workflow: null });
	const releasedPhp = state.components.php;
	expect(php.versionForRegistry).toBe('composerTag' in releasedPhp && typeof releasedPhp.composerTag === 'string' ? releasedPhp.composerTag : null);
	expect(php.composerTag).toBe(php.versionForRegistry);
	expect(php.releasedVersion).toBe(releasedPhp.releasedVersion);
	const go = await planRegistryPublication('go');
	expect(go.onboarding.package).toBe('github.com/CartagoGit/yampdf/product/yampdf/bindings/go');
	expect(go.moduleTag).toBe(`product/yampdf/bindings/go/v${go.releasedVersion}`);
	const dotnet = await planRegistryPublication('dotnet');
	expect(dotnet.onboarding).toMatchObject({ package: 'YamPdf', workflow: 'publish-nuget.yml', environmentVariables: ['NUGET_USER'] });

	for (const plan of [go, dotnet]) {
		const definition = loadRegistry(ROOT).components[plan.component]!;
		expect(plan.configuredRegistry === definition.registry).toBe(true);
		if (!state.components[plan.component].publishedVersion) expect(plan.verifiedPublishedVersion).toBeNull();
		expect(plan.onboarding.registryWriteAuthorized).toBe(distribution.publishers[plan.component].registryWriteAuthorized && definition.publishable && plan.configuredRegistry === plan.registry);
	}
	expect(go.configuredRegistry).toBe('go-modules');
	expect(go.onboarding.registryWriteAuthorized).toBe(false);
});

test('Maven publication planning uses the verified namespace and the actual manifest', async () => {
	const java = await planRegistryPublication('java');
	expect(java.onboarding).toMatchObject({ package: 'io.github.cartagogit:yampdf-java', namespace: 'io.github.cartagogit', workflow: 'publish-maven.yml' });
	const definition = loadRegistry(ROOT).components.java!;
	expect(java.configuredRegistry === definition.registry).toBe(true);
	if (!state.components.java.publishedVersion) expect(java.verifiedPublishedVersion).toBeNull();
	expect(java.onboarding.registryWriteAuthorized).toBe(distribution.publishers.java.registryWriteAuthorized && definition.publishable && java.configuredRegistry === java.registry);
});

test('Composer publication planning accepts only the recorded numeric and component aliases on the exact revision', async () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-publisher-composer-'));
	const git = (...args: string[]) => {
		const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
		if (result.status !== 0) throw new Error(result.stderr);
		return result.stdout.trim();
	};
	try {
		const registry = loadRegistry(ROOT);
		const manifests = Object.values(registry.components).flatMap(definition => definition.manifest ? [definition.manifest] : []);
		for (const publisher of [...Object.values(distribution.publishers), ...Object.values(distribution.stagedPublishers)]) {
			if ('packageManifest' in publisher && publisher.packageManifest) manifests.push(publisher.packageManifest);
		}
		for (const path of new Set(['composer.json', 'releases/components.json', 'releases/state.json', 'releases/distribution.json', 'releases/compatibility.json', ...manifests])) {
			mkdirSync(dirname(join(root, path)), { recursive: true });
			copyFileSync(join(ROOT, path), join(root, path));
		}
		const registryPath = join(root, 'releases/components.json');
		const registryFixture = JSON.parse(readFileSync(registryPath, 'utf8'));
		delete registryFixture.components.php.composerAliasQualification;
		writeFileSync(registryPath, JSON.stringify(registryFixture));
		git('init', '-q');
		git('config', 'user.name', 'YamPdf fixture');
		git('config', 'user.email', 'fixture@example.invalid');
		git('add', '.');
		git('commit', '-qm', 'Fixture exact PHP component');
		const commit = git('rev-parse', 'HEAD');
		const version = JSON.parse(readFileSync(join(root, 'composer.json'), 'utf8')).version;
		git('tag', '-a', version, '-m', 'Composer alias');
		git('tag', '-a', `php/v${version}`, '-m', 'PHP component');
		const ledgerPath = join(root, 'releases/state.json');
		const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'));
		Object.assign(ledger.components.php, { releasedVersion: version, releasedCommit: commit, composerTag: version });
		writeFileSync(ledgerPath, JSON.stringify(ledger));
		const plan = await planRegistryPublication('php', undefined, root);
		expect(plan.versionForRegistry).toEqual(version);
		expect(plan.composerTag).toEqual(version);
		expect(plan.componentTag).toEqual(`php/v${version}`);
		ledger.components.php.composerTag = ledger.lastRelease.tag.slice(1);
		writeFileSync(ledgerPath, JSON.stringify(ledger));
		await expect(planRegistryPublication('php', undefined, root)).rejects.toThrow('exact certified Composer alias');
		const next = formatVersion(applyBump(parseVersion(version), 'patch', false));
		registryFixture.components.php.composerAliasQualification = 'installed-default-render-v1';
		writeFileSync(registryPath, JSON.stringify(registryFixture));
		for (const path of ['composer.json', registryFixture.components.php.manifest]) {
			const file = join(root, path);
			const manifest = JSON.parse(readFileSync(file, 'utf8'));
			manifest.version = next;
			writeFileSync(file, JSON.stringify(manifest));
		}
		delete ledger.components.php.composerTag;
		ledger.components.php.releasedVersion = next;
		writeFileSync(ledgerPath, JSON.stringify(ledger));
		git('add', '.');
		git('commit', '-qm', 'Fixture deferred PHP release');
		const deferredCommit = git('rev-parse', 'HEAD');
		git('tag', '-a', `php/v${next}`, '-m', 'Deferred PHP component');
		Object.assign(ledger.components.php, { releasedCommit: deferredCommit, composerAlias: { status: 'deferred', reason: 'Missing proof' } });
		writeFileSync(ledgerPath, JSON.stringify(ledger));
		const deferred = await planRegistryPublication('php', undefined, root);
		expect(deferred.versionForRegistry).toBeNull();
		expect(deferred.composerAliasQualification?.status).toBe('deferred');
		expect(deferred.componentTag).toBe(`php/v${next}`);
		ledger.components.php.composerTag = next;
		writeFileSync(ledgerPath, JSON.stringify(ledger));
		await expect(planRegistryPublication('php', undefined, root)).rejects.toThrow('deferred PHP release');
	} finally {
		rmSync(root, { recursive: true, force: true });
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
	expect(plan.onboarding.registryWriteAuthorized).toBe(true);
	await expect(planRegistryPublication('python', candidate, ROOT, { ...verifies, provenance: () => { throw new Error('Invalid promotion or tag'); } })).rejects.toThrow('Invalid promotion or tag');
	await expect(planRegistryPublication('python', candidate, ROOT, { ...verifies, assets: async () => ({ commit, certifiedCandidate: 'd'.repeat(40), assets: [archive], status: 'awaiting-registry-verification' }) })).rejects.toThrow('exact certified promotion');
});

test('Ruby planning uses the dedicated exact bundle and keeps publication scope separate', async () => {
	const request = { component: 'ruby', tag: 'ruby/v0.1.4', pullRequest: 102 };
	const candidate = { directory: '/fixture/ruby', tag: request.tag, promotion: request.pullRequest };
	const provenance = { ...request, schemaVersion: 1 as const, commit: 'a'.repeat(40), version: '0.1.4', certifiedCandidate: 'b'.repeat(40) };
	const archive = { name: 'yampdf-0.1.4.gem', bytes: 42, sha256: 'c'.repeat(64) };
	const verifies = {
		provenance: (actual: typeof request) => {
			expect(actual).toEqual(request);
			return provenance;
		},
		assets: async () => { throw new Error('Ruby uses its dedicated receipt'); },
		ruby: (directory: string, admitted: typeof provenance, root?: string) => {
			expect(directory).toBe(candidate.directory);
			expect(admitted).toMatchObject({ tag: request.tag, pullRequest: request.pullRequest });
			expect(root).toBe(ROOT);
			return {
				kind: 'verified-private-ruby-candidate', provenance, version: provenance.version, archive,
				sbom: { name: 'yampdf-ruby.cdx.json', bytes: 8, sha256: 'd'.repeat(64) },
				receiptSha256: 'e'.repeat(64), proofSha256: 'f'.repeat(64), registryWrites: 0,
			};
		},
	};
	const plan = await planRegistryPublication('ruby', candidate, ROOT, verifies);
	expect(plan.verifiedCandidate).toEqual({
		version: provenance.version, tag: request.tag, commit: provenance.commit, promotion: request.pullRequest,
		certifiedCandidate: provenance.certifiedCandidate, status: 'awaiting-registry-verification', archives: [{ kind: 'archive', ...archive }],
	});
	expect(plan.onboarding.registryWriteAuthorized).toBe(false);
	const scope = distribution.publishers.ruby.updates['ruby/v0.1.4'];
	const exact = { ...verifies, provenance: () => ({ ...provenance, commit: state.components.ruby.releasedCommit }),
		ruby: (directory: string, admitted: typeof provenance, root?: string, workerTag?: string) => {
			expect(workerTag).toBe(scope.workerTag);
			return { ...verifies.ruby(directory, admitted, root), archive: { ...archive, sha256: scope.gemSha256 } };
		} };
	const matching = await planRegistryPublication('ruby', candidate, ROOT, exact);
	expect(matching.onboarding.registryWriteAuthorized).toBe(matching.componentTag === scope.componentTag);
	const wrongBytes = await planRegistryPublication('ruby', candidate, ROOT, { ...exact, ruby: verifies.ruby });
	expect(wrongBytes.onboarding.registryWriteAuthorized).toBe(false);
	await expect(planRegistryPublication('ruby', candidate, ROOT, {
		...verifies, ruby: () => { throw new Error('Ruby candidate archive differs'); },
	})).rejects.toThrow('Ruby candidate archive differs');
});

test('CLI cannot turn a read-only plan into a publication or accept partial candidate identity', () => {
	const script = join(import.meta.dir, 'registry-publication-plan.script.ts');
	for (const args of [['--component=python', '--publish'], ['--component=python', '--candidate=/tmp/test']]) {
		const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
		expect(result.status).toBe(1);
		expect(result.stdout).toBe('');
	}
});
