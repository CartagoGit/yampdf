import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatVersion, parseVersion } from '../release/engine/version.helper.ts';

const toolbox = 'yampdf-toolbox';
const dockerExecutable = process.platform === 'linux' ? '/usr/bin/docker' : 'docker';

function git(directory: string, ...args: string[]): string {
	return execFileSync('git', ['-c', 'user.name=Composer fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: directory, encoding: 'utf8' }).trim();
}

function composer(directory: string, ...args: string[]): string {
	return execFileSync(dockerExecutable, [
		'run', '--rm', '--network', 'none', '--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
		'-v', `${directory}:/work`, '-w', '/work', toolbox, 'composer', ...args,
	], { encoding: 'utf8' });
}

function php(directory: string, ...args: string[]): string {
	return execFileSync(dockerExecutable, [
		'run', '--rm', '--network', 'none', '--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
		'-v', `${directory}:/work`, '-w', '/work', toolbox, 'php', ...args,
	], { encoding: 'utf8' });
}

// The integration fixture starts five offline Toolbox containers.
test('ordinary root Composer tags resolve the adapter while component identity stays separate', async () => {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-composer-root-'));
	try {
		await mkdir(join(root, 'repo/product/yampdf/bindings/php/src'), { recursive: true });
		await mkdir(join(root, 'consumer'), { recursive: true });
		const actualRootManifest = JSON.parse(await readFile(join(process.cwd(), 'composer.json'), 'utf8')) as Record<string, unknown>;
		const actualBindingManifest = JSON.parse(await readFile(join(process.cwd(), 'product/yampdf/bindings/php/composer.json'), 'utf8')) as Record<string, unknown>;
		await cp(join(process.cwd(), 'product/yampdf/bindings/php/src'), join(root, 'repo/product/yampdf/bindings/php/src'), { recursive: true });
		const historicalRootManifest = { ...actualRootManifest };
		delete historicalRootManifest.version;
		await writeFile(join(root, 'repo/composer.json'), JSON.stringify(historicalRootManifest));
		await writeFile(join(root, 'repo/root-only.marker'), 'whole repository archive\n');
		await writeFile(join(root, 'repo/product/yampdf/bindings/php/composer.json'), JSON.stringify(actualBindingManifest));
		const componentVersion = String(actualBindingManifest.version);
		const componentTag = `php/v${componentVersion}`;
		const componentRequire = actualBindingManifest.require as Record<string, string>;
		const componentExtra = actualBindingManifest.extra as Record<string, string>;
		const componentAutoload = actualBindingManifest.autoload as { 'psr-4': Record<string, string>; files: string[] };
		const rootAutoload = actualRootManifest.autoload as { 'psr-4': Record<string, string>; files: string[] };
		const componentPrefix = Object.entries(componentAutoload['psr-4'])[0];
		const rootPrefix = Object.entries(rootAutoload['psr-4'])[0];
		expect(actualRootManifest).toMatchObject({ name: 'yampdf/yampdf', type: 'library', license: 'BSD-3-Clause' });
		expect(actualRootManifest.version).toBe(actualBindingManifest.version);
		expect(rootPrefix?.[0]).toBe(componentPrefix?.[0]);
		expect(rootPrefix?.[1]).toBe(`product/yampdf/bindings/php/${componentPrefix?.[1]}`);
		expect(rootAutoload.files).toEqual(componentAutoload.files.map((file) => `product/yampdf/bindings/php/${file}`));
		expect(actualBindingManifest.name).toBe('yampdf/yampdf');
		expect(formatVersion(parseVersion(componentVersion))).toBe(componentVersion);
		expect(componentRequire.php).toBe('>=7.4');
		expect(componentExtra['yampdf-core']).toMatch(/^\S+/);
		git(join(root, 'repo'), 'init', '-q');
		git(join(root, 'repo'), 'add', '.');
		git(join(root, 'repo'), 'commit', '-qm', 'fixture');
		git(join(root, 'repo'), 'tag', 'v0.23.0');
		git(join(root, 'repo'), 'tag', componentTag);
		await writeFile(join(root, 'consumer/composer.json'), JSON.stringify({
			name: 'fixture/consumer', repositories: [{ 'packagist.org': false }, { type: 'vcs', url: '/work/repo' }], require: { 'yampdf/yampdf': '^0.23' },
		}));
		composer(join(root, 'repo'), 'validate', '--no-check-publish', '--no-interaction');
		composer(join(root, 'repo/product/yampdf/bindings/php'), 'validate', '--no-check-publish', '--no-interaction');
		composer(root, 'install', '--working-dir=/work/consumer', '--no-interaction', '--no-scripts', '--no-plugins', '--no-cache');
		const lock = JSON.parse(await readFile(join(root, 'consumer/composer.lock'), 'utf8')) as { packages: Array<{ name: string; version: string }> };
		const packageRow = lock.packages.find(({ name }) => name === 'yampdf/yampdf');
		expect(packageRow?.version).toBe('v0.23.0');
		const legacyVersions = JSON.parse(composer(root, 'show', '--all', '--working-dir=/work/consumer', '--format=json', 'yampdf/yampdf')).versions as string[];
		expect(legacyVersions).toContain(`dev-${git(join(root, 'repo'), 'branch', '--show-current')}`);
		expect(packageRow?.version).not.toBe(componentVersion);
		expect(await Bun.file(join(root, 'consumer/vendor/yampdf/yampdf/root-only.marker')).exists()).toBeTrue();
		expect(await Bun.file(join(root, 'consumer/vendor/yampdf/yampdf/product/yampdf/bindings/php/src/Client.php')).exists()).toBeTrue();
		php(root, '-r', 'require "/work/consumer/vendor/autoload.php"; if (!class_exists("YamPdf\\\\Client") || !function_exists("YamPdf\\\\render")) exit(17);');
		const componentConsumer = join(root, 'consumer-component');
		await mkdir(componentConsumer, { recursive: true });
		await writeFile(join(componentConsumer, 'composer.json'), JSON.stringify({
			name: 'fixture/component-consumer', repositories: [{ 'packagist.org': false }, { type: 'vcs', url: '/work/repo' }], require: { 'yampdf/yampdf': `^${componentVersion}` },
		}));
		let unavailable = '';
		try {
			composer(root, 'install', '--working-dir=/work/consumer-component', '--no-interaction', '--no-scripts', '--no-plugins', '--no-cache');
		} catch (error) {
			const failure = error as { stderr?: string; stdout?: string };
			unavailable = `${failure.stdout ?? ''}\n${failure.stderr ?? ''}`;
		}
		expect(unavailable).toMatch(new RegExp(`${componentVersion.replaceAll('.', '\\.') }|matching version|satisfy|could not be resolved`, 'iu'));
	} finally {
		await rm(root, { recursive: true, force: true });
	}
}, 60_000);


test('explicit root PHP version makes ordinary Composer select the numeric alias and ignore a different project tag', async () => {
 const root = await mkdtemp(join(tmpdir(), 'yampdf-composer-independent-'));
 try {
  const repo = join(root, 'repo');
  await mkdir(repo); await mkdir(join(root, 'consumer'));
  git(repo, 'init', '-q', '-b', 'develop');
  await writeFile(join(repo, 'README.md'), 'historical source without root Composer metadata');
  git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'historical'); git(repo, 'tag', 'v0.12.1');
  const actual = JSON.parse(await readFile(join(process.cwd(), 'composer.json'), 'utf8'));
  const legacy = { ...actual }; delete legacy.version;
  await mkdir(join(repo, 'product/yampdf/bindings/php'), { recursive: true });
  await cp(join(process.cwd(), 'product/yampdf/bindings/php/src'), join(repo, 'product/yampdf/bindings/php/src'), { recursive: true });
  await writeFile(join(repo, 'composer.json'), JSON.stringify(legacy));
  git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'legacy project version'); git(repo, 'tag', 'v0.36.0');
  await writeFile(join(repo, 'composer.json'), JSON.stringify({ ...actual, version: '0.12.1' }));
  git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'independent PHP version');
  const expected = git(repo, 'rev-parse', 'HEAD');
  for (const tag of ['0.12.1', 'php/v0.12.1', 'v0.37.0']) git(repo, 'tag', '-a', tag, '-m', 'fixture certified same commit');
  await writeFile(join(root, 'consumer/composer.json'), JSON.stringify({ name: 'fixture/independent-consumer', repositories: [{ 'packagist.org': false }, { type: 'vcs', url: '/work/repo' }], require: { 'yampdf/yampdf': '0.12.1' } }));
  composer(root, 'install', '--working-dir=/work/consumer', '--no-interaction', '--no-scripts', '--no-plugins', '--no-cache');
  const lock = JSON.parse(await readFile(join(root, 'consumer/composer.lock'), 'utf8'));
  const installed = lock.packages.find((entry: { name: string }) => entry.name === 'yampdf/yampdf');
  expect(installed.version).toBe('0.12.1'); expect(installed.source.reference).toBe(expected);
  const versions = composer(root, 'show', '--all', '--working-dir=/work/consumer', '--format=json', 'yampdf/yampdf');
  const available = JSON.parse(versions).versions as string[];
  expect(available).toContain('0.12.1'); expect(available).not.toContain('v0.37.0');
  expect(available).toContain('dev-develop');
  php(root, '-r', 'require "/work/consumer/vendor/autoload.php"; if (!class_exists("YamPdf\\\\Client")) exit(17);');
 } finally { await rm(root, { recursive: true, force: true }); }
}, 60_000);
