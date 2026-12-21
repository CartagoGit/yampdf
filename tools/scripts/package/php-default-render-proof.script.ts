/** Measure a private Composer candidate; this tool never publishes or creates tags. */
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { git, readFile as revisionFile, ROOT } from '../release/engine/git.helper.ts';
import { loadRegistryAt } from '../release/engine/registry.helper.ts';
import { phpWorkerAdoptionAt } from '../release/engine/php-worker-adoption.service.ts';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { phpAliasPackageFingerprint, validatePhpDefaultRenderProof, type PhpDefaultRenderProof } from '../release/engine/composer-alias-qualification.service.ts';
import { verifyRegistryReceipt } from './registry-candidate.script.ts';

const digest = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
const platform = 'linux-x64-glibc';
const sentinel = 'YamPdf isolated Composer default render qualification';
const consumerScript = `<?php
require 'vendor/autoload.php';
$reference = Composer\\InstalledVersions::getReference('yampdf/yampdf');
$package = Composer\\InstalledVersions::getInstallPath('yampdf/yampdf');
$pdf = YamPdf\\render(['html' => '<h1>${sentinel}</h1>', 'size' => 'A5', 'security' => ['network' => false, 'javascript' => false]]);
file_put_contents('/proof/output.pdf', $pdf);
for ($attempt = 0; $attempt < 20; $attempt++) {
    $active = false;
    foreach (glob('/proc/[0-9]*/comm') as $path) {
        $name = trim(@file_get_contents($path) ?: '');
        $executable = @readlink(dirname($path) . '/exe') ?: '';
        if (str_starts_with($executable, '/proof/runtime-cache/') || str_starts_with($name, 'yampdf-worker') || str_starts_with($name, 'chrome')) $active = true;
    }
    if (!$active) break;
    usleep(100000);
}
if ($active) throw new RuntimeException('Runtime descendants remained after the default call');
file_put_contents('/proof/installed.json', json_encode(['runtime' => PHP_VERSION, 'reference' => $reference, 'rootComposerSha256' => hash_file('sha256', $package . '/composer.json')]));
`;

/** No inherited host environment, credentials, worker paths or warm cache enter the consumer. */
export function runPhpProofToolbox(scratch: string, command: string[], network: boolean, options: { image?: string; timeoutMs?: number } = {}): Buffer {
	const name = `yampdf-php-proof-${randomUUID()}`;
	try {
		return execFileSync('docker', ['run', '--pull=never', '--rm', '--init', '--name', name,
		'--network', network ? 'bridge' : 'none', '--user', `${process.getuid!()}:${process.getgid!()}`,
		'--mount', `type=bind,src=${scratch},dst=/proof`, '--workdir', '/proof/consumer', options.image ?? 'yampdf-toolbox',
		'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin', 'HOME=/proof/home', 'XDG_CACHE_HOME=/proof/runtime-cache',
		'TMPDIR=/proof/runtime-tmp', 'COMPOSER_HOME=/proof/composer-home', 'COMPOSER_AUTH={}',
		'COMPOSER_DISABLE_NETWORK=1', ...command], { timeout: options.timeoutMs ?? 240_000, maxBuffer: 1024 * 1024 });
	} finally {
		// A timed-out Docker client must not leave the private consumer running.
		try { execFileSync('docker', ['rm', '--force', name], { timeout: 15_000, stdio: 'ignore' }); } catch { /* --rm normally removed it already. */ }
	}
}

/** Chromium can round paper dimensions to whole PDF points. Compare the measured ISO size in millimetres. */
export function assertOneA5Page(info: string): void {
	const size = /^Page size:\s+([0-9]+(?:\.[0-9]+)?) x ([0-9]+(?:\.[0-9]+)?) pts\b/m.exec(info);
	const pointsToMillimetres = 25.4 / 72;
	const toleranceMm = 0.5;
	if (!/^Pages:\s+1\s*$/m.test(info) || !size
		|| Math.abs(Number(size[1]) * pointsToMillimetres - 148) > toleranceMm
		|| Math.abs(Number(size[2]) * pointsToMillimetres - 210) > toleranceMm) {
		throw new Error(`Default output is not one A5 page (${size?.[0] ?? 'missing page size'})`);
	}
}

/** PDF text extraction may insert line breaks when a heading wraps. */
export function assertRenderedText(text: string, expected: string): void {
	if (!text.replace(/\s+/gu, ' ').includes(expected)) throw new Error('Default HTML text oracle failed');
}

export async function producePhpDefaultRenderProof(root = ROOT, allowDownloads = false): Promise<PhpDefaultRenderProof> {
	if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('The measured producer currently supports Linux x64 glibc only');
	if (!allowDownloads) throw new Error('Explicit --allow-downloads is required for a cold official worker/renderer qualification');
	const sourceCommit = git(['rev-parse', 'HEAD'], root).trim();
	const definition = loadRegistryAt(sourceCommit, root)?.components.php;
	if (!definition?.manifest) throw new Error('Missing PHP component');
	const adapterRaw = revisionFile(sourceCommit, 'composer.json', root)!;
	const adapter = JSON.parse(adapterRaw);
	const nested = JSON.parse(revisionFile(sourceCommit, definition.manifest, root)!);
	if (adapter.name !== 'yampdf/yampdf' || adapter.version !== nested.version) throw new Error('Generated root Composer version is not the PHP candidate version');
	const adopted = phpWorkerAdoptionAt(sourceCommit, root);
	if (!adopted) throw new Error('No admitted published PHP worker');
	const workerRaw = revisionFile(sourceCommit, `${definition.path}/src/worker-assets.json`, root)!;
	const worker = parseWorkerAssetManifest(JSON.parse(workerRaw));
	const asset = worker.assets.find(value => value.target === platform);
	if (!asset) throw new Error('No pinned worker for the measured platform');
	const core = loadRegistryAt(adopted.revision, root)?.components.core;
	if (!core) throw new Error('Missing adopted worker core');
	const pin = JSON.parse(revisionFile(adopted.revision, `${core.path}/toolchain/chrome-headless-shell.json`, root)!);
	const target = pin.targets[platform];
	if (!target) throw new Error('Adopted worker has no official renderer pin');
	const scratch = createRepositoryFixture(root);
	try {
		for (const name of ['consumer', 'home', 'runtime-cache', 'runtime-tmp', 'composer-home']) mkdirSync(join(scratch, name));
		const archive = 'yampdf-composer.zip';
		git(['archive', '--format=zip', `--output=${join(scratch, archive)}`, sourceCommit], root);
		const archiveBytes = readFileSync(join(scratch, archive));
		if (archiveBytes.subarray(0, 4).toString('hex') !== '504b0304') throw new Error('Candidate is not a ZIP archive');
		const archiveSha256 = digest(archiveBytes);
		writeFileSync(join(scratch, 'consumer/composer.json'), JSON.stringify({
			repositories: [{ type: 'package', package: { ...adapter, dist: { type: 'zip', url: `/proof/${archive}`, reference: sourceCommit } } }, { 'packagist.org': false }],
			require: { 'yampdf/yampdf': adapter.version },
		}));
		writeFileSync(join(scratch, 'consumer/consumer.php'), consumerScript);
		runPhpProofToolbox(scratch, ['composer', 'install', '--no-interaction', '--no-scripts', '--no-plugins', '--no-progress'], false);
		const lock = JSON.parse(readFileSync(join(scratch, 'consumer/composer.lock'), 'utf8'));
		const installed = lock.packages.find((value: { name: string }) => value.name === 'yampdf/yampdf');
		if (installed?.version !== adapter.version || installed.dist?.reference !== sourceCommit) throw new Error('Composer did not install the exact candidate reference');
		runPhpProofToolbox(scratch, ['php', 'consumer.php'], true);
		runPhpProofToolbox(scratch, ['qpdf', '--check', '/proof/output.pdf'], false);
		const info = runPhpProofToolbox(scratch, ['pdfinfo', '/proof/output.pdf'], false).toString();
		assertOneA5Page(info);
		const text = runPhpProofToolbox(scratch, ['pdftotext', '/proof/output.pdf', '-'], false).toString();
		assertRenderedText(text, sentinel);
		const measured = JSON.parse(readFileSync(join(scratch, 'installed.json'), 'utf8'));
		if (measured.reference !== sourceCommit || measured.rootComposerSha256 !== digest(adapterRaw)) throw new Error('Installed source/adapter differs from the candidate');
		const downloadedWorker = join(scratch, 'runtime-cache/yampdf/workers', worker.releaseTag, asset.sha256, asset.filename);
		if (statSync(downloadedWorker).size !== asset.bytes || digest(readFileSync(downloadedWorker)) !== asset.sha256) throw new Error('Actual default worker differs from the adopted manifest');
		const engineRoot = `runtime-cache/yampdf/engine/${pin.version}/${platform}`;
		const recordPath = `${engineRoot}/engine.lock.json`;
		const executablePath = `${engineRoot}/${target.archiveRoot}/${target.executable}`;
		const recordJson = readFileSync(join(scratch, recordPath), 'utf8');
		const receipt = await verifyRegistryReceipt(scratch, { component: 'php', commit: sourceCommit, version: adapter.version }, {
			schemaVersion: 1, component: 'php', commit: sourceCommit, version: adapter.version,
			artifacts: [{ file: archive, bytes: archiveBytes.length, sha256: archiveSha256 }], consumers: [{ platform, archives: [archiveSha256] }],
		}, [platform]);
		const proof: PhpDefaultRenderProof = {
			schemaVersion: 1, kind: 'php-installed-default-render', component: 'php', version: adapter.version, sourceCommit,
			packageFingerprint: phpAliasPackageFingerprint(sourceCommit, root), workerManifestSha256: digest(workerRaw),
			workerSha256: asset.sha256, workerBytes: asset.bytes, platform, candidateReceipt: JSON.parse(JSON.stringify(receipt)),
			consumer: { runtime: measured.runtime, installedReference: measured.reference, installedRootComposerSha256: measured.rootComposerSha256,
				archiveFormat: 'zip', defaultHtml: 'passed', coldCache: true, engineOverride: false, workerOverride: false, pages: 1,
				pdfSha256: digest(readFileSync(join(scratch, 'output.pdf'))), qpdf: 'passed', textOracle: 'passed', cleanup: 'passed' },
			engineActivation: { version: pin.version, platform, archiveSha256: target.sha256, binarySha256: digest(readFileSync(join(scratch, executablePath))),
				recordJson, recordSha256: digest(recordJson), cacheRelativePath: recordPath, executableRelativePath: executablePath }, measuredAt: new Date().toISOString(),
		};
		validatePhpDefaultRenderProof(proof, adapter.version, sourceCommit, root);
		return proof;
	} finally { rmSync(scratch, { recursive: true, force: true }); }
}

if (import.meta.main) {
	const args = process.argv.slice(2);
	if (args.some(value => !['--allow-downloads', '--record'].includes(value))) throw new Error('Usage: bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads [--record]');
	const proof = await producePhpDefaultRenderProof(ROOT, args.includes('--allow-downloads'));
	if (args.includes('--record')) {
		const path = join(ROOT, 'releases/state.json');
		const sourceLedger = revisionFile(proof.sourceCommit, 'releases/state.json', ROOT);
		if (!sourceLedger || readFileSync(path, 'utf8') !== sourceLedger || git(['rev-parse', 'HEAD'], ROOT).trim() !== proof.sourceCommit) {
			throw new Error('Candidate HEAD or ledger changed during measurement; refusing evidence recording');
		}
		const ledger = JSON.parse(sourceLedger);
		const qualifications = ledger.composerAliasQualifications ??= {};
		const php = qualifications.php ??= {};
		const versions = php.versions ??= {};
		versions[proof.version] = proof;
		writeFileSync(path, `${JSON.stringify(ledger, null, 2)}\n`);
	}
	console.log(JSON.stringify(proof, null, 2));
}
