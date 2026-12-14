import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const toolbox = 'yampdf-toolbox';

function git(directory: string, ...args: string[]): string {
	return execFileSync('git', ['-c', 'user.name=Composer fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: directory, encoding: 'utf8' }).trim();
}

function composer(directory: string, ...args: string[]): string {
	return execFileSync('/usr/bin/docker', [
		'run', '--rm', '--network', 'none', '--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
		'-v', `${directory}:/work`, '-w', '/work', toolbox, 'composer', ...args,
	], { encoding: 'utf8' });
}

function php(directory: string, ...args: string[]): string {
	return execFileSync('/usr/bin/docker', [
		'run', '--rm', '--network', 'none', '--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
		'-v', `${directory}:/work`, '-w', '/work', toolbox, 'php', ...args,
	], { encoding: 'utf8' });
}

test('root VCS metadata and tags cannot model the PHP subdirectory package', async () => {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-composer-root-'));
	try {
		await mkdir(join(root, 'repo/product/yampdf/bindings/php/src'), { recursive: true });
		await mkdir(join(root, 'consumer'), { recursive: true });
		const actualRootManifest = JSON.parse(await readFile(join(process.cwd(), 'composer.json'), 'utf8')) as Record<string, unknown>;
		const actualBindingManifest = JSON.parse(await readFile(join(process.cwd(), 'product/yampdf/bindings/php/composer.json'), 'utf8')) as Record<string, unknown>;
		await cp(join(process.cwd(), 'product/yampdf/bindings/php/src'), join(root, 'repo/product/yampdf/bindings/php/src'), { recursive: true });
		await writeFile(join(root, 'repo/composer.json'), JSON.stringify(actualRootManifest));
		await writeFile(join(root, 'repo/root-only.marker'), 'whole repository archive\n');
		await writeFile(join(root, 'repo/product/yampdf/bindings/php/composer.json'), JSON.stringify(actualBindingManifest));
		const rootAutoload = actualRootManifest.autoload as { 'psr-4': Record<string, string>; files: string[] };
		expect(actualRootManifest).toMatchObject({ name: 'yampdf/yampdf', type: 'library', license: 'BSD-3-Clause' });
		expect(actualRootManifest.version).toBeUndefined();
		expect(rootAutoload['psr-4']).toEqual({ 'YamPdf\\': 'product/yampdf/bindings/php/src/' });
		expect(rootAutoload.files).toEqual(['product/yampdf/bindings/php/src/functions.php']);
		expect(actualBindingManifest).toMatchObject({ name: 'yampdf/yampdf', version: '0.10.5' });
		expect((actualBindingManifest.extra as Record<string, unknown>)['yampdf-core']).toBe('>=0.11.0 <0.12.0');
		git(join(root, 'repo'), 'init', '-q');
		git(join(root, 'repo'), 'add', '.');
		git(join(root, 'repo'), 'commit', '-qm', 'fixture');
		git(join(root, 'repo'), 'tag', 'v0.23.0');
		git(join(root, 'repo'), 'tag', 'php/v0.10.5');
		await writeFile(join(root, 'consumer/composer.json'), JSON.stringify({
			name: 'fixture/consumer', repositories: [{ 'packagist.org': false }, { type: 'vcs', url: '/work/repo' }], require: { 'yampdf/yampdf': '^0.23' },
		}));
		composer(join(root, 'repo'), 'validate', '--no-check-publish', '--no-interaction');
		composer(join(root, 'repo/product/yampdf/bindings/php'), 'validate', '--no-check-publish', '--no-interaction');
		composer(root, 'install', '--working-dir=/work/consumer', '--no-interaction', '--no-scripts', '--no-plugins', '--no-cache');
		const lock = JSON.parse(await readFile(join(root, 'consumer/composer.lock'), 'utf8')) as { packages: Array<{ name: string; version: string }> };
		const packageRow = lock.packages.find(({ name }) => name === 'yampdf/yampdf');
		expect(packageRow?.version).toBe('v0.23.0');
		expect(packageRow?.version).not.toBe('0.10.5');
		expect(await Bun.file(join(root, 'consumer/vendor/yampdf/yampdf/root-only.marker')).exists()).toBeTrue();
		expect(await Bun.file(join(root, 'consumer/vendor/yampdf/yampdf/product/yampdf/bindings/php/src/Client.php')).exists()).toBeTrue();
		php(root, '-r', 'require "/work/consumer/vendor/autoload.php"; if (!class_exists("YamPdf\\\\Client") || !function_exists("YamPdf\\\\render")) exit(17);');
		const componentConsumer = join(root, 'consumer-component');
		await mkdir(componentConsumer, { recursive: true });
		await writeFile(join(componentConsumer, 'composer.json'), JSON.stringify({
			name: 'fixture/component-consumer', repositories: [{ 'packagist.org': false }, { type: 'vcs', url: '/work/repo' }], require: { 'yampdf/yampdf': '^0.10.5' },
		}));
		let unavailable = '';
		try {
			composer(root, 'install', '--working-dir=/work/consumer-component', '--no-interaction', '--no-scripts', '--no-plugins', '--no-cache');
		} catch (error) {
			const failure = error as { stderr?: string; stdout?: string };
			unavailable = `${failure.stdout ?? ''}\n${failure.stderr ?? ''}`;
		}
		expect(unavailable).toMatch(/0\.10\.5|matching version|satisfy|could not be resolved/iu);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
