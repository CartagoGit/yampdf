import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const toolbox = 'yampdf-toolbox';
const docker = process.platform === 'linux' ? '/usr/bin/docker' : 'docker';
const root = resolve(import.meta.dir, '../../..');

function container(directory: string, command: string, args: readonly string[], env: Record<string, string> = {}, network = 'none'): string {
	return execFileSync(docker, [
		'run', '--rm', '--network', network, '--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
		...Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]),
		'-v', `${directory}:/work`, '-w', '/work', toolbox, command, ...args,
	], { encoding: 'utf8' });
}

async function fixture(): Promise<{ root: string; worker: string; version: string; revision: string; cleanup: () => Promise<void> }> {
	const directory = await mkdtemp(join(tmpdir(), 'yampdf-composer-installed-'));
	const repo = join(directory, 'repo');
	const consumer = join(directory, 'consumer');
	await mkdir(join(repo, 'product/yampdf/bindings/php'), { recursive: true });
	await mkdir(consumer, { recursive: true });
	await cp(join(root, 'composer.json'), join(repo, 'composer.json'));
	await cp(join(root, 'product/yampdf/bindings/php/src'), join(repo, 'product/yampdf/bindings/php/src'), { recursive: true });
	const bindingManifest = JSON.parse(await readFile(join(root, 'product/yampdf/bindings/php/composer.json'), 'utf8')) as { version: string };
	const version = bindingManifest.version;
	await cp(join(root, 'product/yampdf/bindings/php/composer.json'), join(repo, 'product/yampdf/bindings/php/composer.json'));
	const worker = process.env.YAMPDF_PHP_CANDIDATE_WORKER ?? join(root, 'product/yampdf/core/target/release/yampdf-worker');
	if (!existsSync(worker)) throw new Error(`candidate worker is missing: ${worker}`);
	await cp(worker, join(repo, 'product/yampdf/bindings/php/yampdf-worker'));
	const workerSha256 = createHash('sha256').update(await readFile(worker)).digest('hex');
	await writeFile(join(repo, 'product/yampdf/bindings/php/candidate-worker-receipt.json'), JSON.stringify({ worker, workerSha256, fixtureOnly: true }));
	await writeFile(join(consumer, 'composer.json'), JSON.stringify({
		name: 'fixture/installed-consumer',
		repositories: [{ 'packagist.org': false }, { type: 'vcs', url: '/work/repo' }],
		require: { 'yampdf/yampdf': version },
	}));
	execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
	execFileSync('git', ['config', 'user.name', 'Composer installed fixture'], { cwd: repo });
	execFileSync('git', ['config', 'user.email', 'fixture@example.invalid'], { cwd: repo });
	execFileSync('git', ['add', '.'], { cwd: repo });
	execFileSync('git', ['commit', '-qm', 'candidate PHP package'], { cwd: repo });
	execFileSync('git', ['tag', `php/v${version}`], { cwd: repo });
	execFileSync('git', ['tag', version], { cwd: repo });
	const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
	return { root: directory, worker, version, revision, cleanup: () => rm(directory, { recursive: true, force: true }) };
}

test('ordinary Composer installs the tagged PHP SDK and import is inert', async () => {
	const fx = await fixture();
	try {
		container(fx.root, 'composer', ['install', '--working-dir=/work/consumer', '--no-interaction', '--no-scripts', '--no-plugins', '--no-cache']);
		const lock = JSON.parse(await readFile(join(fx.root, 'consumer/composer.lock'), 'utf8')) as { packages: Array<{ name: string; version: string; source?: { reference?: string } }> };
		const packageRow = lock.packages.find(({ name }) => name === 'yampdf/yampdf');
		expect(packageRow?.version).toBe(fx.version);
		expect(packageRow?.source?.reference).toBe(fx.revision);
		await mkdir(join(fx.root, 'consumer/core'), { recursive: true });
		container(fx.root, 'php', ['-r', 'require "/work/consumer/vendor/autoload.php"; if (!class_exists("YamPdf\\\\Client") || !function_exists("YamPdf\\\\render")) exit(17);'], {
			HOME: '/work/consumer', XDG_CACHE_HOME: '/work/consumer/.cache',
		});
		expect(existsSync(join(fx.root, 'consumer/vendor/autoload.php'))).toBeTrue();
	} finally {
		await fx.cleanup();
	}
}, 120_000);

test.skipIf(process.env.YAMPDF_PHP_RENDER_PROOF !== '1')('installed Composer default render records candidate worker provenance', async () => {
	const fx = await fixture();
	try {
		container(fx.root, 'composer', ['install', '--working-dir=/work/consumer', '--no-interaction', '--no-scripts', '--no-plugins', '--no-cache']);
		await mkdir(join(fx.root, 'consumer/core'), { recursive: true });
		const script = 'require "/work/consumer/vendor/autoload.php"; use function YamPdf\\render; $pdf = render(["html" => "<main>COMPOSER INSTALLED DEFAULT</main>", "size" => "A5"]); if (!str_starts_with($pdf, "%PDF-")) exit(18); file_put_contents("/work/consumer/default.pdf", $pdf);';
		container(fx.root, 'php', ['-r', script], { HOME: '/work/consumer', XDG_CACHE_HOME: '/work/consumer/.cache' }, 'bridge');
		expect(existsSync(join(fx.root, 'consumer/default.pdf'))).toBeTrue();
		const checked = container(fx.root, 'qpdf', ['--show-npages', '/work/consumer/default.pdf']);
		expect(checked.trim()).toBe('1');
		const text = container(fx.root, 'pdftotext', ['/work/consumer/default.pdf', '-']);
		expect(text.replace(/\s+/gu, '')).toContain('COMPOSERINSTALLEDDEFAULT');
		const info = container(fx.root, 'pdfinfo', ['/work/consumer/default.pdf']);
		expect(info).toMatch(/Pages:\s+1/u);
		const lock = execFileSync('find', [join(fx.root, 'consumer/.cache/yampdf/engine'), '-name', 'engine.lock.json', '-type', 'f'], { encoding: 'utf8' }).trim();
		expect(existsSync(lock)).toBeTrue();
		const before = await readFile(lock, 'utf8');
		container(fx.root, 'php', ['-r', 'require "/work/consumer/vendor/autoload.php"; use function YamPdf\\render; $pdf = render(["html" => "<main>COMPOSER WARM OFFLINE</main>", "size" => "A5", "enginePolicy" => "offline"]); file_put_contents("/work/consumer/warm.pdf", $pdf);'], { HOME: '/work/consumer', XDG_CACHE_HOME: '/work/consumer/.cache', YAMPDF_OFFLINE: '1' });
		expect(await readFile(lock, 'utf8')).toBe(before);
	} finally {
		await fx.cleanup();
	}
}, 180_000);
