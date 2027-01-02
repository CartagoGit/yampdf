import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { h, type ComponentChildren } from 'preact';
import { render } from 'preact-render-to-string';
import { copy } from '../src/i18n/site.constant.ts';
import { DistributionPage } from '../src/components/distribution-page.component.tsx';
import { distribution, loadDistribution } from '../src/data/distribution.service';
import { resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';
import support from '../../../docs/planning/support-matrix.json';
import catalog from '../../../releases/distribution.json';
import compatibility from '../../../releases/compatibility.json';
import registry from '../../../releases/components.json';
import ledger from '../../../releases/state.json';
import phpManifest from '../../../product/yampdf/bindings/php/composer.json';
import type { SecondaryChannel } from '../../../libs/package-downloads/downloads.model.ts';

import { SiteVersions } from '../src/components/site-layout.component';
import { readSiteAppVersions } from '../src/data/app-versions.service';

const versions = await readSiteAppVersions(resolve(import.meta.dir, '../../..'));
function renderDistribution(page: ComponentChildren) {
	return render(h(SiteVersions.Provider, { value: versions }, page));
}

const candidateFormats: Readonly<Record<string, { format: string; plannedRegistry?: string }>> = catalog.candidateFormats;
const released: Readonly<Record<string, { releasedVersion: string }>> = ledger.components;

test('reports every release component and matches its git and registry evidence', () => {
	expect(distribution.rows.map(({ id }) => id).sort()).toEqual(Object.keys(registry.components).sort());
	const packages = resolvePackageDistributions(resolve(import.meta.dir, '../../..'));
	for (const row of distribution.rows) {
		const evidence = packages.find(({ identity }) => identity.componentId === row.id)!;
		const publishedVersion = evidence.verifiedPublishedVersion;
		const releasedVersion = released[row.id]?.releasedVersion ?? null;
		expect(row.publishedVersion).toBe(publishedVersion);
		expect(row.releasedVersion).toBe(releasedVersion);
		expect(row.installation).toEqual(evidence.installation);
		if (publishedVersion) {
			expect(row.state).toBe('published');
		} else if (releasedVersion) {
			expect(row.state).toBe('verified');
		} else {
			expect(row.state).toBe('local');
		}
	}
	expect(distribution.rows.find(({ id }) => id === 'core')?.version).toBe(compatibility.components.core.version);
});

test('uses exact registry commands only for the admitted carried package identity', () => {
	const packages = resolvePackageDistributions(resolve(import.meta.dir, '../../..'));
	const commands = { ts: 'npm install yampdf@', php: 'composer require yampdf/yampdf:', python: 'python -m pip install yampdf==', core: 'cargo add yampdf@=', go: `go get ${registry.components.go.goModuleRepository}/${registry.components.go.path}@v` };
	for (const id of ['ts', 'php', 'python', 'core', 'go'] as const) {
		const row = distribution.rows.find(({ id: component }) => component === id)!;
		const admitted = packages.find(({ identity }) => identity.componentId === id)!;
		expect(row.publishedVersion).toBe(admitted.verifiedPublishedVersion);
		if (admitted.installation.kind === 'published') {
			expect(row.version).toBe(admitted.installation.version);
			expect(row.releasedVersion).toBe(admitted.installation.version);
			expect(row.installation).toMatchObject({ kind: 'published', command: admitted.installation.command });
			const version = id === 'python' ? ledger.publicationReceipts.python.pep440Version : admitted.installation.version;
			expect(admitted.installation.command).toBe(`${commands[id]}${version}`);
		} else {
			expect(row.installation.kind).not.toBe('published');
		}
	}
});

test('reports registry destinations separately from release status', () => {
	for (const [id, component] of Object.entries(registry.components)) {
		expect(distribution.rows.find((row) => row.id === id)?.registry).toBe(component.registry);
	}
	expect(distribution.targets).toContain('linux-x64-gnu');
});

test.each(['go', 'dotnet', 'java'] as const)('shows %s runtime evidence separately from planned registry publication', (id) => {
	const row = distribution.rows.find((item) => item.id === id);
	const profile = support.runtimeVersions[id];
	const { minimum, tested } = profile;
	const legacyMinimum = 'legacyMinimum' in profile && profile.legacyMinimum === true;
	expect(row?.runtimes).toEqual([{ id, minimum, tested, legacyMinimum }]);
	expect(row?.plannedRegistry).toBe(candidateFormats[id]?.plannedRegistry ?? null);
});

test('exposes both JavaScript runtime and TypeScript declaration compatibility under the TS binding', () => {
	const row = distribution.rows.find(({ id }) => id === 'ts');
	expect(row?.runtimes.map(({ id }) => id)).toEqual(['js', 'typescript']);
});

test('registry identities use package manifests and require publication evidence', () => {
	const packages = resolvePackageDistributions(resolve(import.meta.dir, '../../..'));
	for (const [id, name] of [
		['go', 'github.com/CartagoGit/yampdf/product/yampdf/bindings/go'],
		['dotnet', 'YamPdf'],
		['java', 'io.github.cartagogit:yampdf-java'],
	] as const) {
		const evidence = packages.find(({ identity }) => identity.componentId === id)!;
		expect(evidence.identity.packageName).toBe(name);
		if (evidence.verifiedPublishedVersion === null) {
			expect(evidence.identity.published).toBe(false);
			expect(evidence.identity.currentVersion).toBeNull();
			const hasExactReleasedSource = evidence.carriedVersion === evidence.identity.releasedVersion
				&& Boolean(ledger.components[id]?.releasedCommit);
			expect(evidence.installation.kind).toBe(hasExactReleasedSource ? 'source' : 'local');
			expect(evidence.installation.version).toBe(evidence.carriedVersion);
		} else {
			expect(evidence.identity.published).toBe(true);
			expect(evidence.identity.currentVersion).toBe(evidence.verifiedPublishedVersion);
		}
	}
});


test('NuGet distribution requires a verified signed public archive and ordinary installed proof', () => {
	const version = '0.2.9';
	const commit = 'a'.repeat(40);
	const candidateArchive = { sha256: 'b'.repeat(64), contentSha256: 'c'.repeat(64), bytes: 42, members: 3 };
	const publicArchive = { ...candidateArchive, sha256: 'd'.repeat(64), bytes: 60 };
	const proof = { kind: 'dotnet-public-installed-default-render-v1', status: 'passed', source: commit, version, origin: 'https://api.nuget.org/v3/index.json', packageSha256: publicArchive.sha256,
		scratchRemoved: true, cold: { network: 'bridge', mergedPages: 2, sha256: 'e'.repeat(64) }, warm: { network: 'none', mergedPages: 2, sha256: 'f'.repeat(64) } };
	const receipt = { schemaVersion: 1, kind: 'verified-nuget-publication', registry: 'nuget.org', package: 'YamPdf', version, commit, componentTag: `dotnet/v${version}`, projectTag: 'v0.41.0',
		candidateArchive, publicArchive, repositorySignaturesVerified: true, publicConsumer: proof, publicProofSha256: 'a'.repeat(64) };
	const component = { ...registry.components.dotnet, registry: 'nuget.org', publishable: true };
	const evidence = (value: unknown, releasedVersion = version, releasedCommit = commit) => {
		const inputs = { components: { ...registry, components: { ...registry.components, dotnet: component } }, distribution: catalog, compatibility,
			state: { ...ledger, published: { ...ledger.published, dotnet: version }, publicationReceipts: { ...ledger.publicationReceipts, dotnet: value },
				components: { ...ledger.components, dotnet: { releasedVersion, releasedCommit, publishedVersion: version } } } } as unknown as Parameters<typeof resolvePackageDistributions>[1];
		return resolvePackageDistributions(resolve(import.meta.dir, '../../..'), inputs).find(({ identity }) => identity.componentId === 'dotnet')!;
	};
	expect(evidence(receipt).verifiedPublishedVersion).toBe(version);
	expect(evidence(receipt, '0.3.0', 'b'.repeat(40)).verifiedPublishedVersion).toBe(version);
	for (const value of [undefined, { ...receipt, repositorySignaturesVerified: false }, { ...receipt, publicArchive: { ...publicArchive, contentSha256: 'a'.repeat(64) } },
		{ ...receipt, publicConsumer: { ...proof, warm: { ...proof.warm, network: 'bridge' } } }, { ...receipt, publicConsumer: { ...proof, packageSha256: candidateArchive.sha256 } }])
		expect(evidence(value).verifiedPublishedVersion).toBeNull();
});

test.each(['en', 'es'] as const)('renders Rust and Python installation without other ecosystems in %s distribution', (locale) => {
	const html = renderDistribution(h(DistributionPage, { locale, base: '/yampdf/', routePath: 'distribution', distribution }));
	for (const [id, prefix] of [['python', 'python -m pip install '], ['core', 'cargo add ']] as const) {
		const sdk = distribution.rows.find((row) => row.id === id)!;
		if (sdk.installation.kind !== 'published') continue;
		const row = html.split('<tr>').find(value => value.includes(`>${sdk.title}</th>`));
		expect(row).toContain(`href="${sdk.installation.url}"`);
		expect(row).toContain(`<code>${sdk.installation.command}</code>`);
		expect(sdk.installation.command).toStartWith(prefix);
		expect(row).not.toContain('npm install');
	}
});

test.each(['en', 'es'] as const)('renders the exact public Go installation in %s distribution', (locale) => {
	const go = distribution.rows.find(({ id }) => id === 'go')!;
	const html = renderDistribution(h(DistributionPage, { locale, base: '/yampdf/', routePath: locale === 'es' ? 'es/distribution' : 'distribution', distribution }));
	if (go.installation.kind === 'published') {
		const module = `${registry.components.go.goModuleRepository}/${registry.components.go.path}`;
		expect(go.installation.command).toBe(`go get ${module}@v${go.installation.version}`);
		expect(go.installation.url).toBe(`https://pkg.go.dev/${module}@v${go.installation.version}`);
		const row = html.split('<tr>').find(value => value.includes(`>${go.title}</th>`));
		expect(row).toContain(`<span class="badge published">${copy[locale].published}</span>`);
		expect(row).toContain(`<small>${go.installation.version}</small>`);
		expect(row).toContain(`href="${go.installation.url}"`);
		expect(row).toContain(`<code>${go.installation.command}</code>`);
	} else {
		expect(html).not.toContain(`go get ${registry.components.go.goModuleRepository}/${registry.components.go.path}@v`);
	}
});

test.each(['en', 'es'] as const)('renders localized secondary channels without changing primary distribution rows or stats in %s', (locale) => {
	const channels: SecondaryChannel[] = [
		{ id: 'jsr', title: 'JSR', status: 'planned', version: null, targetVersion: '0.99.0', url: null, docsUrl: null, metric: { status: 'unsupported', downloads: null } },
		{ id: 'conda-forge', title: 'conda-forge', status: 'deferred', version: null, targetVersion: null, url: null, docsUrl: null, metric: { status: 'unsupported', downloads: null } },
		{ id: 'github-packages', title: 'GitHub Packages', status: 'absent', version: null, targetVersion: null, url: null, docsUrl: null, metric: { status: 'unsupported', downloads: null } },
		{ id: 'symfony', title: 'Symfony Flex', status: 'unknown', version: null, targetVersion: null, url: null, docsUrl: null, metric: { status: 'unsupported', downloads: null } },
		{ id: 'laravel', title: 'Laravel', status: 'verified', version: '0.91.0', targetVersion: null, url: 'https://example.test/laravel', docsUrl: 'https://example.test/laravel/docs', metric: { status: 'unsupported', downloads: null } },
		{ id: 'jsr', title: 'Older JSR observation', status: 'stale', version: '0.80.0', targetVersion: null, url: 'https://example.test/old', docsUrl: null, metric: { status: 'unsupported', downloads: null } },
	];
	const withChannels = {
		...distribution,
		rows: distribution.rows.map((row) => row.id === 'ts' ? { ...row, secondaryChannels: channels } : row),
	};
	const baselineHtml = renderDistribution(h(DistributionPage, { locale, base: '/yampdf/', routePath: 'distribution', distribution }));
	const html = renderDistribution(h(DistributionPage, { locale, base: '/yampdf/', routePath: 'distribution', distribution: withChannels }));
	const primaryTable = (value: string) => value.match(/<table>[\s\S]*?<\/table>/u)?.[0];
	const statStrip = (value: string) => value.match(/<div class="stat-strip">[\s\S]*?<\/div>\s*<\/div>/u)?.[0];
	expect(primaryTable(html)).toBeDefined();
	expect(statStrip(html)).toBeDefined();
	expect(primaryTable(html)).toBe(primaryTable(baselineHtml));
	expect(statStrip(html)).toBe(statStrip(baselineHtml));
	for (const label of locale === 'en'
		? ['Other distribution channels', 'Planned', 'Deferred', 'Not available', 'Status unknown', 'Verified public channel', 'Verification is out of date', 'Observed version', 'Target version']
		: ['Otros canales de distribución', 'Previsto', 'Aplazado', 'No disponible', 'Estado desconocido', 'Canal público verificado', 'Verificación desactualizada', 'Versión observada', 'Versión prevista']) {
		expect(html).toContain(label);
	}
	expect(html).toContain('href="https://example.test/laravel"');
	expect(html).toContain('href="https://example.test/laravel/docs"');
	expect(html).not.toContain('href="https://example.test/old"');
	expect(html.split('id="secondary-distribution-title"')[1]).not.toContain('composer require yampdf/yampdf');
});

test('omits the secondary channel section for legacy distribution models without optional metadata', () => {
	const legacy = { ...distribution, rows: distribution.rows.map(({ secondaryChannels: _secondaryChannels, ...row }) => row) };
	const html = renderDistribution(h(DistributionPage, { locale: 'en', base: '/yampdf/', routePath: 'distribution', distribution: legacy }));
	expect(html).not.toContain('Other distribution channels');
});


test('shows the Composer floor and all exact PHP runtime lanes independently of publication', () => {
	const row = distribution.rows.find(({ id }) => id === 'php');
	const profile = support.runtimeVersions.php;
	expect(profile.minimum).toBe(phpManifest.require.php.replace(/^>=/u, ''));
	expect(row?.runtimes).toEqual([{ id: 'php', minimum: profile.minimum, tested: profile.tested, legacyMinimum: true }]);
	expect(profile.tested).toContain('7.4.33 (ubuntu-22.04, linux-x64)');
	expect(profile.tested).toContain('8.6.1 (macos-15, darwin-arm64)');
	expect(profile.tested).toContain('8.6.1 (windows-2022, win32-x64)');
	expect(Object.keys(profile.matrixEvidence.lanes).sort()).toEqual([...profile.tested].sort());
	const evidence = profile.matrixEvidence;
	expect(evidence.packageFingerprint).toBe(ledger.composerAliasQualifications.php.versions[evidence.publicReceiptVersion as keyof typeof ledger.composerAliasQualifications.php.versions].packageFingerprint);
	for (const lane of Object.values(evidence.lanes)) {
		expect(lane.receipt.composerSourceRevision).toBe(evidence.sourceCommit);
		expect(lane.receipt.warmIsolation).toBe('offline-policy-and-managed-cache-reuse; host network isolation not independently asserted');
		expect(createHash('sha256').update(JSON.stringify(lane.receipt, null, 2)).digest('hex')).toBe(lane.receiptSha256);
	}
});

test.each(['en', 'es'] as const)('shows the live RubyGems receipt separately from the carried install in %s', (locale) => {
	const evidence = resolvePackageDistributions(resolve(import.meta.dir, '../../..'))
		.find(({ identity }) => identity.componentId === 'ruby')!;
	const ruby = distribution.rows.find(({ id }) => id === 'ruby')!;
	const receipt = ledger.publicationReceipts.ruby;
	const publicVersion = receipt.version;
	const carriedVersion = compatibility.components.ruby.version;
	expect(evidence.identity).toMatchObject({ packageName: 'yampdf', registry: 'rubygems',
		registryUrl: 'https://rubygems.org/gems/yampdf', currentVersion: publicVersion, published: true });
	expect(evidence.verifiedPublishedVersion).toBe(publicVersion);
	expect(ruby.version).toBe(carriedVersion);
	expect(ruby.publishedVersion).toBe(publicVersion);
	expect(ruby.installation).toEqual(evidence.installation);
	const routePath = locale === 'es' ? 'es/distribution' : 'distribution';
	const html = renderDistribution(h(DistributionPage, { locale, base: '/yampdf/', routePath, distribution }));
	const row = html.split('<tr>').find(value => value.includes(`>${ruby.title}</th>`))?.split('</tr>')[0];
	expect(row).toContain(`<span class="badge published">${copy[locale].published}</span>`);
	expect(row).toContain(`<small>${publicVersion}</small>`);
	if (carriedVersion === publicVersion) {
		expect(evidence.installation.kind).toBe('published');
	} else if (carriedVersion === ledger.components.ruby.releasedVersion) {
		expect(evidence.installation).toEqual({ kind: 'source', version: carriedVersion,
			url: `https://github.com/CartagoGit/yampdf/releases/tag/${encodeURIComponent(`ruby/v${carriedVersion}`)}` });
	} else {
		expect(evidence.installation).toEqual({ kind: 'local', version: carriedVersion });
	}
	if (evidence.installation.kind === 'published') {
		expect(evidence.installation).toEqual({ kind: 'published', version: publicVersion,
			url: `https://rubygems.org/gems/yampdf/versions/${publicVersion}`,
			command: `gem install yampdf --version ${publicVersion}` });
		expect(row).toContain(`<a href="${evidence.installation.url}">rubygems</a>`);
		expect(row).toContain(`<code>${evidence.installation.command}</code>`);
	} else if (evidence.installation.kind === 'source') {
		expect(row).toContain('<td>rubygems</td>');
		expect(row).not.toContain(`href="${evidence.installation.url}"`);
		expect(row).not.toContain('gem install');
	} else {
		expect(row).toContain('<td>rubygems</td>');
		expect(row).not.toContain('gem install');
	}
	const matchingReceiptInputs = {
		components: registry,
		distribution: catalog,
		state: {
			...ledger,
			versions: { ...ledger.versions, ruby: publicVersion },
			components: { ...ledger.components, ruby: { ...ledger.components.ruby,
				releasedVersion: publicVersion, releasedCommit: receipt.commit } },
		},
		compatibility: { ...compatibility, components: { ...compatibility.components,
			ruby: { ...compatibility.components.ruby, version: publicVersion } } },
	} as unknown as Parameters<typeof resolvePackageDistributions>[1];
	const matchingPackages = resolvePackageDistributions(resolve(import.meta.dir, '../../..'), matchingReceiptInputs);
	const matchingDistribution = loadDistribution(resolve(import.meta.dir, '../../..'), matchingPackages);
	const matchingRuby = matchingPackages.find(({ identity }) => identity.componentId === 'ruby')!;
	if (matchingRuby.installation.kind !== 'published') throw new Error('Exact RubyGems receipt did not produce its public installation');
	const matchingRow = renderDistribution(h(DistributionPage, { locale, base: '/yampdf/', routePath, distribution: matchingDistribution }))
		.split('<tr>').find(value => value.includes(`>${ruby.title}</th>`))?.split('</tr>')[0];
	expect(matchingRuby.installation).toEqual({ kind: 'published', version: publicVersion,
		url: `https://rubygems.org/gems/yampdf/versions/${publicVersion}`,
		command: `gem install yampdf --version ${publicVersion}` });
	expect(matchingRow).toContain(`<a href="${matchingRuby.installation.url}">rubygems</a>`);
	expect(matchingRow).toContain(`<code>${matchingRuby.installation.command}</code>`);
});

test.each(['en', 'es'] as const)('distinguishes Ruby draft from tagged-but-unpublished source in %s', (locale) => {
	const { ruby: _publishedRuby, ...published } = ledger.published;
	const { ruby: _rubyReceipt, ...publicationReceipts } = ledger.publicationReceipts;
	void _publishedRuby;
	void _rubyReceipt;
	const repositoryRoot = resolve(import.meta.dir, '../../..');
	const baseState = {
		...ledger,
		published,
		publicationReceipts,
		components: { ...ledger.components, ruby: { ...ledger.components.ruby, publishedVersion: null } },
	};
	const cases = [
		{
			name: 'draft',
			inputs: {
				components: registry,
				distribution: catalog,
				compatibility,
				state: { ...baseState, components: { ...baseState.components,
					ruby: { ...baseState.components.ruby, releasedVersion: null, releasedCommit: null } } },
			} as unknown as Parameters<typeof resolvePackageDistributions>[1],
			kind: 'local',
		},
		{
			name: 'tagged-but-unpublished',
			inputs: {
				components: registry,
				distribution: catalog,
				compatibility,
				state: baseState,
			} as unknown as Parameters<typeof resolvePackageDistributions>[1],
			kind: 'source',
		},
	] as const;
	for (const state of cases) {
		const packages = resolvePackageDistributions(repositoryRoot, state.inputs);
		const evidence = packages.find(({ identity }) => identity.componentId === 'ruby')!;
		const stagedDistribution = loadDistribution(repositoryRoot, packages);
		const ruby = stagedDistribution.rows.find(({ id }) => id === 'ruby')!;
		expect(evidence.identity).toMatchObject({ packageName: 'yampdf', registry: 'rubygems',
			currentVersion: null, published: false });
		expect(evidence.verifiedPublishedVersion).toBeNull();
		expect(evidence.installation.kind).toBe(state.kind);
		if (state.kind === 'local') {
			expect(evidence.installation).toEqual({ kind: 'local', version: compatibility.components.ruby.version });
		} else {
			expect(evidence.installation).toEqual({ kind: 'source', version: compatibility.components.ruby.version,
				url: `https://github.com/CartagoGit/yampdf/releases/tag/${encodeURIComponent(`ruby/v${compatibility.components.ruby.version}`)}` });
		}
		expect(ruby.installation).toEqual(evidence.installation);
		const routePath = locale === 'es' ? 'es/distribution' : 'distribution';
		const html = renderDistribution(h(DistributionPage, { locale, base: '/yampdf/', routePath, distribution: stagedDistribution }));
		const row = html.split('<tr>').find(value => value.includes(`>${ruby.title}</th>`))?.split('</tr>')[0];
		expect(row).toContain('<td>rubygems</td>');
		expect(row).toContain(`<span class="badge ${state.kind === 'source' ? 'verified' : 'local'}">${copy[locale][state.kind === 'source' ? 'verified' : 'local']}</span>`);
		expect(row).not.toContain('gem install');
		if (evidence.installation.kind === 'source') expect(row).not.toContain(`href="${evidence.installation.url}"`);
	}
});

test('a candidate keeps the proven registry command without claiming the pending SDK', () => {
	const root = resolve(import.meta.dir, '../../..');
	const pending = '99.0.0';
	const packages = resolvePackageDistributions(root, {
		components: registry, distribution: catalog, state: ledger,
		compatibility: { ...compatibility, components: { ...compatibility.components,
			ts: { ...compatibility.components.ts, version: pending } } },
	} as unknown as Parameters<typeof resolvePackageDistributions>[1]);
	const model = loadDistribution(root, packages);
	const ts = model.rows.find(row => row.id === 'ts')!;
	expect(ts.installation).toEqual({ kind: 'local', version: pending });
	const html = renderDistribution(h(DistributionPage, { locale: 'en', base: '/yampdf/', routePath: 'distribution', distribution: model }));
	const article = html.split('<article id="guide-ts"')[1]?.split('</article>')[0];
	expect(article).toContain(`npm install yampdf@${ledger.publicationReceipts.ts.version}`);
	expect(article).not.toContain(pending);
});

test.each(['en', 'es', 'fr', 'pt'] as const)('installation choices follow proven packages in %s', locale => {
	const html = renderDistribution(h(DistributionPage, { locale, base: '/yampdf/', routePath: 'distribution', distribution }));
	for (const { id, publicInstallation: installation, publishedVersion } of distribution.rows) {
		const article = html.split('<article id="guide-' + id + '"')[1]?.split('</article>')[0];
		if (!publishedVersion) {
			expect(article).toBeUndefined();
			continue;
		}
		if (!installation) throw new Error(`Missing verified installation for ${id}`);
		expect(installation.version).toBe(publishedVersion);
		expect(html).toContain('data-language-icon="' + id + '"');
		expect(article).toContain(installation.command);
		expect(article?.match(/data-step="0[12]"/g)).toEqual(['data-step="01"', 'data-step="02"']);
		expect(article).toContain(installation.url);
		expect(article).toContain('README.md');
		expect(article?.match(/<pre>/gu)?.length).toBeGreaterThanOrEqual(2);
		expect(article?.match(/data-install-snippet/g)).toHaveLength(article!.match(/<pre>/g)!.length);
		if (id === 'ts') {
			for (const command of ['npm install yampdf', 'pnpm add yampdf', 'yarn add yampdf', 'bun add yampdf']) {
				expect(article).toContain('<code>' + command + '</code>');
			}
		} else expect(article).not.toContain('bun add');
	}
});
