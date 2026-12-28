import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { chmod, copyFile, lstat, mkdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import distribution from '../../../releases/distribution.json';
import { openRepositoryFixture } from '../cache/repository-cache.service.ts';
import { verifyPinnedPreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { parseWorkerAssetManifest, workerAssetUrl, type WorkerAsset, type WorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { cleanupWasVerified } from '../../../libs/benchmark-contract/toolbox-evidence.service.ts';
import { rubyRegistryVersion } from '../../../libs/package-downloads/ruby-public-evidence.service.ts';
import { CANONICAL_RELEASE_REPOSITORY } from '../../../libs/package-downloads/downloads.model.ts';
import { git, readFile as readRevisionFile } from '../release/engine/git.helper.ts';
import { loadRegistryAt, ROOT } from '../release/engine/registry.helper.ts';
import { npmReleaseVersionsAt, verifyNpmWorkerFile, verifyNpmWorkerManifestIdentity } from './npm-worker-input.service.ts';

const rubyPath = 'product/yampdf/bindings/ruby';
const repositoryUrl = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}`;
const contractPath = 'product/yampdf/core/contract/job.schema.json';
const workerTarget = 'linux-x64-glibc';
const hashPattern = /^[a-f0-9]{64}$/u;
const gitRevisionPattern = /^[a-f0-9]{40}$/u;
const rubyLocaleFixture = 'fixtures/contract/cases.json';
const rubyOperationFixture = 'product/yampdf/core/contract/fixtures/render-job-operations.json';
const usage = 'Usage: bun tools/scripts/package/ruby-registry-candidate.script.ts --plan | --prepare --workers=<verified release assets> --browser=<verified headless-shell> [--toolbox=<local image>]';

interface RubyRehearsalCatalog {
	stagedPublishers?: Record<string, unknown>;
	publishers?: Record<string, unknown>;
}

export function rubyRehearsalPublisher(catalog: RubyRehearsalCatalog) {
	const entry = catalog.stagedPublishers?.ruby ?? catalog.publishers?.ruby;
	if (!entry || typeof entry !== 'object') throw new Error('Missing the Ruby package descriptor');
	const publisher = entry as Record<string, unknown>;
	const { format, packageManifest, registry, package: packageName, workflow, environment, firstPushRequiresOwnerClaim } = publisher;
	if (format !== 'rubygems-gem' || registry !== 'rubygems' || packageName !== 'yampdf'
		|| typeof packageManifest !== 'string' || typeof workflow !== 'string' || typeof environment !== 'string'
		|| typeof firstPushRequiresOwnerClaim !== 'boolean') throw new Error('Invalid Ruby package descriptor');
	return {
		component: 'ruby', repository: CANONICAL_RELEASE_REPOSITORY, format, packageManifest, registry, package: packageName,
		workflow, environment, firstPushRequiresOwnerClaim, registryWriteAuthorized: false,
	} as const;
}

export const stagedRubyPublisher = rubyRehearsalPublisher(distribution);

export function parseRubyCandidateArguments(args: string[]) {
	const { values } = parseArgs({
		args,
		options: {
			plan: { type: 'boolean' },
			prepare: { type: 'boolean' },
			workers: { type: 'string' },
			browser: { type: 'string' },
			toolbox: { type: 'string' },
		},
	});
	const { plan, prepare, workers, browser, toolbox } = values;
	if (plan && !prepare && !workers && !browser && !toolbox) return { mode: 'plan' } as const;
	if (plan || !prepare || !workers || !browser || (toolbox && !/^[A-Za-z0-9][A-Za-z0-9./:@_-]*$/u.test(toolbox))) {
		throw new Error(usage);
	}
	return { mode: 'prepare', workers: resolve(workers), browser: resolve(browser), toolbox: toolbox ?? 'yampdf-toolbox:ruby-qualification' } as const;
}

export function rubyVersionFromLedger(version?: string): string {
	const resolved = rubyRegistryVersion(version ?? '0.0.0');
	if (!resolved) throw new Error('Invalid Ruby component version in the release ledger');
	return resolved;
}

export function verifyRubyCandidatePin(version: string, pinnedManifest: string | null, manifest: Buffer): void {
	if (version === '0.0.0') throw new Error('Prepare the first Ruby version in the release ledger');
	if (pinnedManifest === null || !manifest.equals(Buffer.from(pinnedManifest))) {
		throw new Error('The Ruby candidate worker manifest must match the admitted source pin');
	}
}

export function projectRubyVersion(source: string, version: string): string {
	const declaration = /^  VERSION = '0\.0\.0'$/mu;
	if (!declaration.test(source) || rubyVersionFromLedger(version.replace(/\.(alpha|beta)\./u, '-$1.')) !== version) {
		throw new Error('Invalid source version or projected gem version');
	}
	return source.replace(declaration, `  VERSION = '${version}'`);
}

export function projectRubyReadme(source: string, commit: string): string {
	const link = `${repositoryUrl}/blob/main/${contractPath}`;
	if (!gitRevisionPattern.test(commit) || source.split(link).length !== 2) {
		throw new Error('Ruby README must link once to the neutral job contract');
	}
	return source.replace(link, `${repositoryUrl}/blob/${commit}/${contractPath}`);
}

export function rubyCandidateSbom(version: string, archiveSha256: string, manifest: WorkerAssetManifest, worker: WorkerAsset) {
	if (!hashPattern.test(archiveSha256) || !manifest.assets.some(({ target, sha256 }) => target === worker.target && sha256 === worker.sha256)) {
		throw new Error('Ruby SBOM does not match the candidate archive or admitted worker');
	}
	const gemRef = `pkg:gem/yampdf@${version}`;
	const workerRef = `pkg:generic/yampdf-worker@${manifest.coreVersion}?target=${worker.target}`;
	return {
		$schema: 'http://cyclonedx.org/schema/bom-1.6.schema.json',
		bomFormat: 'CycloneDX',
		specVersion: '1.6',
		version: 1,
		metadata: { component: {
			type: 'library', 'bom-ref': gemRef, name: 'yampdf', version, purl: gemRef,
			hashes: [{ alg: 'SHA-256', content: archiveSha256 }],
			licenses: [{ expression: 'BSD-3-Clause' }],
			properties: [{ name: 'yampdf:inventory-scope', value: 'Gem runtime dependencies and the external native worker exercised by the local rehearsal' }],
		} },
		components: [{
			type: 'application', 'bom-ref': workerRef, name: 'yampdf-worker', version: manifest.coreVersion, purl: workerRef,
			hashes: [{ alg: 'SHA-256', content: worker.sha256 }],
			externalReferences: [{ type: 'distribution', url: workerAssetUrl(manifest.releaseTag, worker.target) }],
		}],
		dependencies: [{ ref: gemRef, dependsOn: [workerRef] }, { ref: workerRef, dependsOn: [] }],
	};
}

function run(cmd: string, args: string[], input?: Buffer): Buffer {
	const result = spawnSync(cmd, args, { cwd: ROOT, input, maxBuffer: 8 * 1024 * 1024, timeout: 180_000 });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`${cmd} ${args[0]} failed: ${result.stderr.toString().trim()}`);
	return result.stdout;
}

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

async function hashFile(path: string): Promise<string> {
	const hash = createHash('sha256');
	for await (const chunk of createReadStream(path)) hash.update(chunk);
	return hash.digest('hex');
}

const consumer = `
set -eu
cd /proof/source/product/yampdf/bindings/ruby
export YAMPDF_RUBY_FIXTURES=/proof/source YAMPDF_WORKER_CACHE=/proof/cache
export YAMPDF_NO_SANDBOX=1 YAMPDF_ENGINE=/engine/chrome-headless-shell YAMPDF_OFFLINE=1
export PATH=/usr/bin:/bin
! command -v node
/usr/bin/ruby /usr/bin/gem build yampdf.gemspec --output "/proof/result/$GEM_ARCHIVE"
mkdir -p /proof/rubygems /proof/consumers
(
  export HOME=/proof/rubygems GEM_HOME=/proof/rubygems/gems YAMPDF_RUBY_INSTALLED_AT=/proof/rubygems/gems
  /usr/bin/ruby /usr/bin/gem install --local "/proof/result/$GEM_ARCHIVE" --no-document --install-dir "$GEM_HOME"
  readme="$GEM_HOME/gems/yampdf-$GEM_VERSION/README.md"
  cmp "$readme" /proof/source/product/yampdf/bindings/ruby/README.md
  grep -Fx 'gem install yampdf' "$readme" >/dev/null
  grep -Fx "require 'yampdf'" "$readme" >/dev/null
  cd /proof/rubygems
  YAMPDF_RUBY_IMPORT_ONLY=1 YAMPDF_WORKER_CACHE=/proof/rubygems/unused-cache /usr/bin/ruby /proof/source/product/yampdf/bindings/ruby/test/client_spec.rb
  /usr/bin/ruby /proof/source/product/yampdf/bindings/ruby/test/client_spec.rb
)
consumer() (
  interpreter="$1"
  bundle_path="$2"
  directory="/proof/consumers/$3"
  mkdir -p "$directory/vendor/cache"
  cp "/proof/result/$GEM_ARCHIVE" "$directory/vendor/cache/"
  export HOME="$directory" BUNDLE_PATH="$directory/vendor/bundle"
  export YAMPDF_RUBY_INSTALLED_AT="$BUNDLE_PATH"
  printf '%s\\n' "source 'https://rubygems.org'" "gem 'yampdf', '= $GEM_VERSION'" > "$directory/Gemfile"
  cd "$directory"
  "$interpreter" "$bundle_path" install --local
  "$interpreter" "$bundle_path" exec "$interpreter" /proof/source/product/yampdf/bindings/ruby/test/client_spec.rb
  for entry in render.pdf:1 repeat.pdf:3 batch.pdf:2 merge.pdf:4; do
    file="\${entry%:*}"
    test "$(qpdf --show-npages "$file")" = "\${entry#*:}"
    qpdf --check "$file" >/dev/null
  done
  pdftotext -layout merge.pdf - | grep LABEL100
  pdfinfo -box render.pdf | /usr/bin/ruby -rjson -e '
    fixtures = JSON.parse(File.read(File.join(ENV.fetch("YAMPDF_RUBY_FIXTURES"), "fixtures/contract/cases.json")))
    label = fixtures.fetch("cases").find { |fixture| fixture.fetch("id") == "label-100x50" }
    expected = label.fetch("size").map { |side| Float(side.delete_suffix("mm")) * 72 / 25.4 }
    dimensions = STDIN.read.match(/^Page size:\\s+([0-9.]+) x ([0-9.]+) pts/)
    abort "Poppler measurements disagree with the shared paper geometry" unless dimensions &&
      dimensions.captures.map(&:to_f).zip(expected).all? { |actual, points| (actual - points).abs < 72 / 25.4 }
    puts dimensions[0]
  '
)
consumer /usr/bin/ruby /usr/bin/bundle 3.1
consumer /usr/local/bin/ruby /usr/local/bin/bundle 4.1
cd /proof/source/product/yampdf/bindings/ruby
/usr/local/bin/ruby -rrubygems/package -rjson -e '
  archive = Gem::Package.new(ARGV.fetch(0))
  archive.verify
  spec = archive.spec
  expected = Gem::Specification.load("yampdf.gemspec")
  abort "Gem metadata differs from the staged source" unless spec.name == "yampdf" &&
    spec.version.to_s == ENV.fetch("GEM_VERSION") && spec.license == "BSD-3-Clause" &&
    spec.required_ruby_version.to_s == ">= 3.1" && spec.platform == Gem::Platform::RUBY &&
    spec.metadata == expected.metadata && spec.metadata.fetch("source_code_uri").include?("/tree/#{ENV.fetch("GEM_REVISION")}/") &&
    spec.metadata.fetch("changelog_uri").include?("/blob/#{ENV.fetch("GEM_REVISION")}/") && spec.dependencies.empty? &&
    spec.files.sort == expected.files.sort && archive.contents.sort == expected.files.sort
  puts JSON.generate({files: archive.contents.sort, metadata: spec.metadata, runtimeDependencies: []})
' "/proof/result/$GEM_ARCHIVE" >/proof/result/gem-metadata.json
find /proof/cache -name '*.partial' | grep -q . && exit 1
exit 0
`;

async function prepare(options: Extract<ReturnType<typeof parseRubyCandidateArguments>, { mode: 'prepare' }>) {
	if (process.platform !== 'linux' || process.arch !== 'x64' || process.getuid === undefined || process.getgid === undefined) {
		throw new Error('Ruby rehearsal requires the Linux x64 toolbox');
	}
	if (git(['status', '--porcelain'], ROOT).trim()) throw new Error('Prepare the gem from an exact clean source revision');
	const commit = git(['rev-parse', 'HEAD'], ROOT).trim();
	if (!gitRevisionPattern.test(commit)) throw new Error('Could not establish the gem source revision');
	const version = rubyVersionFromLedger(npmReleaseVersionsAt(commit, ROOT).ruby);
	const workerManifestPath = join(options.workers, 'worker-assets.json');
	const manifestInfo = await lstat(workerManifestPath);
	if (!manifestInfo.isFile() || manifestInfo.size > 64 * 1024) throw new Error('Invalid worker manifest file');
	const manifestBytes = await readFile(workerManifestPath);
	if (manifestBytes.byteLength > 64 * 1024) throw new Error('Invalid worker manifest size');
	const component = loadRegistryAt(commit, ROOT)?.components.ruby;
	if (component || version !== '0.0.0') {
		const pin = component?.workerManifest ? readRevisionFile(commit, component.workerManifest, ROOT) : null;
		verifyRubyCandidatePin(version, pin, manifestBytes);
	}
	const workerManifest = parseWorkerAssetManifest(JSON.parse(manifestBytes.toString('utf8')));
	const workerCore = npmReleaseVersionsAt(workerManifest.revision, ROOT).core;
	if (!workerCore) throw new Error('The tagged project release has no core version in its release ledger');
	verifyNpmWorkerManifestIdentity(workerManifest, workerManifest.revision, workerCore);
	git(['merge-base', '--is-ancestor', workerManifest.revision, 'refs/remotes/origin/main'], ROOT);
	const worker = workerManifest.assets.find(({ target }) => target === workerTarget);
	if (!worker) throw new Error('The exact release manifest has no Linux x64 glibc worker');
	const workerPath = await verifyNpmWorkerFile(options.workers, worker);
	const browser = await realpath(options.browser);
	const browserIdentity = verifyPinnedPreviewTestBrowser(browser);
	const browserDigest = await hashFile(browser);
	const toolbox = run('docker', ['image', 'inspect', '--format', '{{.Id}}', options.toolbox]).toString().trim();
	if (!toolbox.startsWith('sha256:') || !hashPattern.test(toolbox.slice(7))) throw new Error('Use an existing pinned toolbox image');

	const evidence = join(ROOT, '.cache/yampdf/checkpoints/ruby-registry-candidates', commit);
	const artifact = `yampdf-${version}.gem`;
	const sbomName = 'yampdf-ruby.cdx.json';
	if (existsSync(evidence)) {
		const receipt = await Bun.file(join(evidence, 'receipt.json')).json();
		if (receipt.commit !== commit || receipt.version !== version || receipt.archive.sha256 !== sha256(await readFile(join(evidence, artifact)))
			|| receipt.worker.sha256 !== worker.sha256 || receipt.worker.releaseTag !== workerManifest.releaseTag
			|| receipt.worker.revision !== workerManifest.revision || receipt.worker.manifestSha256 !== sha256(manifestBytes)
			|| receipt.sbom?.name !== sbomName || receipt.sbom.sha256 !== await hashFile(join(evidence, sbomName))
			|| receipt.browser.binarySha256 !== browserDigest || receipt.toolbox !== toolbox) {
			throw new Error('Existing Ruby candidate evidence differs from the requested inputs');
		}
		return { ...receipt, directory: evidence };
	}
	const workspace = openRepositoryFixture(ROOT);
	let reusableWorkspace = true;
	try {
		const source = join(workspace.path, 'source');
		const result = join(workspace.path, 'result');
		await mkdir(source);
		await mkdir(result);
		const archivedSource = run('git', ['archive', '--format=tar', commit, '--', rubyPath, 'LICENSE', rubyLocaleFixture, rubyOperationFixture]);
		run('tar', ['-xf', '-', '-C', source], archivedSource);
		const binding = join(source, rubyPath);
		await copyFile(join(source, 'LICENSE'), join(binding, 'LICENSE'));
		await writeFile(join(binding, 'lib/yampdf/worker-assets.json'), manifestBytes);
		const versionFile = join(binding, 'lib/yampdf/version_constant.rb');
		await writeFile(versionFile, projectRubyVersion(await readFile(versionFile, 'utf8'), version));
		const manifestFile = join(binding, 'yampdf.gemspec');
		const manifest = await readFile(manifestFile, 'utf8');
		const readmeFile = join(binding, 'README.md');
		await writeFile(readmeFile, projectRubyReadme(await readFile(readmeFile, 'utf8'), commit));
		await writeFile(manifestFile, manifest
			.replace(`${repositoryUrl}/tree/main/`, `${repositoryUrl}/tree/${commit}/`)
			.replace(`${repositoryUrl}/blob/main/`, `${repositoryUrl}/blob/${commit}/`));
		const workerCache = join(workspace.path, 'cache', workerManifest.releaseTag, worker.sha256);
		await mkdir(workerCache, { recursive: true, mode: 0o700 });
		const cachedWorker = join(workerCache, worker.filename);
		await copyFile(workerPath, cachedWorker);
		await chmod(cachedWorker, 0o700);

		const container = `yampdf-ruby-candidate-${randomUUID()}`;
		const epoch = git(['show', '-s', '--format=%ct', commit], ROOT).trim();
		if (!/^[1-9]\d*$/u.test(epoch)) throw new Error('Candidate commit has no usable source timestamp');
		let proof: Buffer;
		reusableWorkspace = false;
		try {
			proof = run('docker', [
				'run', '--name', container, '--rm', '--pull', 'never', '--network', 'none',
				'--user', `${process.getuid()}:${process.getgid()}`,
				'-e', `GEM_ARCHIVE=${artifact}`, '-e', `GEM_VERSION=${version}`, '-e', `GEM_REVISION=${commit}`,
				'-e', `SOURCE_DATE_EPOCH=${epoch}`, '-v', `${workspace.path}:/proof`, '-v', `${dirname(browser)}:/engine:ro`,
				toolbox, '/bin/sh', '-c', consumer,
			]);
		} finally {
			const removed = spawnSync('docker', ['rm', '--force', container], { encoding: 'utf8', timeout: 10_000 });
			reusableWorkspace = cleanupWasVerified(removed.status, removed.stdout ?? '', removed.stderr ?? '');
			if (!reusableWorkspace) throw new Error('Owned Ruby rehearsal container teardown was not confirmed');
		}
		await writeFile(join(result, 'consumer.log'), proof);
		const gem = await readFile(join(result, artifact));
		const gemHash = sha256(gem);
		const sbom = Buffer.from(`${JSON.stringify(rubyCandidateSbom(version, gemHash, workerManifest, worker), null, 2)}\n`);
		await writeFile(join(result, sbomName), sbom);
		const receipt = {
			schemaVersion: 1,
			kind: 'local-ruby-gem-rehearsal',
			commit, version, toolbox,
			publisher: stagedRubyPublisher,
			archive: { name: artifact, bytes: gem.byteLength, sha256: gemHash },
			sbom: { name: sbomName, bytes: sbom.byteLength, sha256: sha256(sbom) },
			worker: { ...worker, releaseTag: workerManifest.releaseTag, revision: workerManifest.revision,
				coreVersion: workerManifest.coreVersion, manifestSha256: sha256(manifestBytes) },
			browser: { ...browserIdentity, binarySha256: browserDigest },
			runtimeDependencies: [],
			consumers: ['rubygems-ruby-3.1', 'bundler-ruby-3.1', 'bundler-ruby-4.1'],
			offline: true,
		};
		await writeFile(join(result, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
		await mkdir(dirname(evidence), { recursive: true });
		await rename(result, evidence);
		return { ...receipt, directory: evidence };
	} finally {
		if (reusableWorkspace) workspace.dispose();
	}
}

if (import.meta.main) {
	try {
		const options = parseRubyCandidateArguments(process.argv.slice(2));
		const result = options.mode === 'plan' ? stagedRubyPublisher : await prepare(options);
		console.log(JSON.stringify(result, null, 2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
