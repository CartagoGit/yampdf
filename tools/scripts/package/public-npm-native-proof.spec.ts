import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { nativePlatformTargets } from '../../../libs/native/platform-package.service.ts';
import { workerAssetFilename, type WorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { classifyChromiumStartup, exactNpmReleaseIdentity, isA5PageBox, nativeConsumerEnvironment, verifyOfficialNpmWorkerManifest } from './public-npm-native-proof.script.ts';

const current = 'a'.repeat(40);
const source = 'b'.repeat(40);
const version = '0.18.3';
const receipt = {
	version, commit: source, componentTag: `ts/v${version}`, projectTag: 'v0.49.0', registry: 'npm', package: 'yampdf',
	tarball: `https://registry.npmjs.org/yampdf/-/yampdf-${version}.tgz`, integrity: `sha512-${'A'.repeat(86)}==`, sha256: 'c'.repeat(64), bytes: 42,
};
const ledger = { lastRelease: { tag: 'v0.51.0', revision: current, versions: { ts: version } }, published: { ts: version }, publicationReceipts: { ts: receipt } };

test('pins the public package to the project ledger without inventing a package version', () => {
	expect(exactNpmReleaseIdentity(ledger, 'v0.51.0', current)).toEqual({ version, commit: source, tag: `ts/v${version}`, workerTag: receipt.projectTag,
		integrity: receipt.integrity, sha256: receipt.sha256, tarball: receipt.tarball, bytes: 42 });
	expect(() => exactNpmReleaseIdentity(ledger, 'v0.51.0', source)).toThrow('exact recorded public npm identity');
	expect(() => exactNpmReleaseIdentity({ ...ledger, published: { ts: '0.18.2' } }, 'v0.51.0', current)).toThrow('exact recorded public npm identity');
	expect(() => exactNpmReleaseIdentity({ ...ledger, publicationReceipts: { ts: { ...receipt, tarball: 'https://other.invalid/file.tgz' } } }, 'v0.51.0', current)).toThrow('canonical public URL');
	expect(() => exactNpmReleaseIdentity({ ...ledger, publicationReceipts: { ts: { ...receipt, integrity: 'sha1-invalid' } } }, 'v0.51.0', current)).toThrow('exact recorded public npm identity');
});

function officialWorkerFixture(): WorkerAssetManifest {
	return {
		schemaVersion: 1,
		releaseTag: receipt.projectTag,
		revision: source,
		coreVersion: '0.19.0',
		assets: nativePlatformTargets().map(({ id: target }) => ({ target, filename: workerAssetFilename(target), bytes: 42, sha256: 'e'.repeat(64) })),
	};
}

test('proves a matching public release via its anonymous worker manifest alone', async () => {
	const identity = { workerTag: receipt.projectTag, commit: source };
	const manifest = officialWorkerFixture();
	const response = await verifyOfficialNpmWorkerManifest(receipt.projectTag, identity, async (url, options) => {
		expect(url).toBe(`https://github.com/CartagoGit/yampdf/releases/download/${receipt.projectTag}/worker-assets.json`);
		expect(options).toMatchObject({ credentials: 'omit', redirect: 'manual' });
		expect(new Headers(options.headers).has('Authorization')).toBe(false);
		return Response.json(manifest);
	});
	expect(response).toEqual(manifest);
	await expect(verifyOfficialNpmWorkerManifest(receipt.projectTag, identity, async () => new Response(null, { status: 404 })))
		.rejects.toThrow('Official asset unavailable');
	for (const change of [{ revision: current }, { releaseTag: 'v0.48.0' }]) {
		await expect(verifyOfficialNpmWorkerManifest(receipt.projectTag, identity, async () => Response.json({ ...manifest, ...change })))
			.rejects.toThrow('official worker manifest identifies a different release');
	}
});

test('requires a separate public project release when it reuses an older npm worker', async () => {
	const activeTag = 'v0.51.0';
	const identity = { workerTag: receipt.projectTag, commit: source };
	const releaseEndpoint = `https://api.github.com/repos/CartagoGit/yampdf/releases/tags/${activeTag}`;
	const requests: string[] = [];
	await verifyOfficialNpmWorkerManifest(activeTag, identity, async (url, options) => {
		requests.push(url);
		expect(options.credentials).toBe('omit');
		return url === releaseEndpoint ? Response.json({ tag_name: activeTag, draft: false }) : Response.json(officialWorkerFixture());
	});
	expect(requests).toEqual([releaseEndpoint, `https://github.com/CartagoGit/yampdf/releases/download/${receipt.projectTag}/worker-assets.json`]);
	await expect(verifyOfficialNpmWorkerManifest(activeTag, identity, async () => Response.json({ tag_name: activeTag, draft: true })))
		.rejects.toThrow('project release is not publicly visible');
});

test('isolates npm settings and does not inherit credentials or runtime overrides', () => {
	const home = join('proof', 'home');
	const env = nativeConsumerEnvironment(home, { Path: 'runner-path', SYSTEMROOT: 'runner-system', NODE_OPTIONS: '--require leaked', NPM_TOKEN: 'example',
		GITHUB_TOKEN: 'example', npm_config_registry: 'https://other.invalid', YAMPDF_ENGINE: 'explicit-engine', YAMPDF_WORKER: 'explicit-worker', HOME: 'old-home' });
	expect(env).toEqual({ Path: 'runner-path', SYSTEMROOT: 'runner-system', HOME: home, USERPROFILE: home,
		LOCALAPPDATA: join(home, 'LocalAppData'), APPDATA: join(home, 'AppData'), XDG_CACHE_HOME: join(home, '.cache'), TMPDIR: join(home, 'tmp'),
		TMP: join(home, 'tmp'), TEMP: join(home, 'tmp'), NPM_CONFIG_USERCONFIG: join(home, 'user.npmrc'),
		NPM_CONFIG_GLOBALCONFIG: join(home, 'global.npmrc'), NPM_CONFIG_CACHE: join(home, 'npm-cache') });
});

test('checks A5 independently of the page origin and rejects broken or different geometry', () => {
	const pt = (millimetres: number) => millimetres * 72 / 25.4;
	expect(isA5PageBox([0, 0, pt(148), pt(210)])).toBe(true);
	expect(isA5PageBox([10, 20, 10 + pt(148), 20 + pt(210)])).toBe(true);
	expect(isA5PageBox([0, 0, pt(210), pt(297)])).toBe(false);
	expect(isA5PageBox([0, 0, pt(210), pt(148)])).toBe(false);
	expect(isA5PageBox([0, 0, 0, NaN])).toBe(false);
});

test('reports only fixed Chromium startup categories and separates an unknown cause from a sandbox denial', () => {
	expect(classifyChromiumStartup('No usable sandbox! See AppArmor documentation.', false)).toBe('no-usable-sandbox');
	expect(classifyChromiumStartup('Failed to move to new namespace: Operation not permitted', false)).toBe('namespace-permission-denied');
	expect(classifyChromiumStartup('error while loading shared libraries: fixture.so', false)).toBe('missing-shared-library');
	expect(classifyChromiumStartup('raw fixture paths or transient details', false)).toBe('unclassified-startup-failure');
	expect(classifyChromiumStartup('non-fatal stderr', true)).toBe('started');
});

test('the read-only hosted matrix covers the checked-in managed browser targets', async () => {
	const read = (file: string) => Bun.file(new URL(`../../../${file}`, import.meta.url)).text();
	const workflow = Bun.YAML.parse(await read('.github/workflows/public-npm-consumer.yml')) as {
		on: Record<string, unknown>;
		permissions: Record<string, string>;
		jobs: Record<string, { needs?: string; if?: string; outputs?: Record<string, string>; strategy: { matrix: { include: { target: string; runner: string }[] } }; permissions?: unknown; steps: { uses?: string; with?: Record<string, string>; name?: string; if?: string; run?: string; 'continue-on-error'?: string }[] }>;
	};
	const pins = JSON.parse(await read('product/yampdf/core/toolchain/chrome-headless-shell.json')) as { targets: Record<string, unknown> };
	const job = workflow.jobs['public-consumer'];
	expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch', 'push']);
	expect(workflow.on.push).toEqual({ branches: ['develop'], paths: ['releases/state.json'] });
	const admission = workflow.jobs['admit-public-receipt'];
	expect(admission?.outputs?.release_tag).toBe('${{ steps.admit.outputs.release_tag }}');
	expect(admission?.steps.some(step => step.run?.includes('public-npm-native-admission.service.ts'))).toBe(true);
	expect(job?.needs).toBe('admit-public-receipt');
	expect(job?.if).toBe("needs.admit-public-receipt.outputs.release_tag != ''");
	expect(workflow.permissions).toEqual({ contents: 'read' });
	expect(job?.permissions).toBeUndefined();
	expect(job?.strategy.matrix.include.map(({ target }) => target).sort()).toEqual(Object.keys(pins.targets).sort());
	expect(job?.steps.filter(step => step.uses === 'actions/setup-node@v7').map(step => step.with?.['node-version-file']))
		.toEqual(['.github/.node-version', '.github/.node-lts-version']);
	expect(job?.steps.find(step => step.name === 'Require Linux user namespaces for the Chromium sandbox'))
		.toMatchObject({ if: "runner.os == 'Linux'", run: 'unshare --user --map-root-user true',
			'continue-on-error': "${{ inputs.linux_runner_release == '24.04' }}" });
	expect(workflow.on.workflow_dispatch).toMatchObject({
		inputs: { linux_runner_release: { type: 'choice', default: '22.04', options: ['22.04', '24.04'] } },
	});
	expect(job?.strategy.matrix.include.filter(({ target }) => target.startsWith('linux-')).map(({ runner }) => runner))
		.toEqual([
			"${{ inputs.linux_runner_release == '24.04' && 'ubuntu-24.04' || 'ubuntu-22.04' }}",
			"${{ inputs.linux_runner_release == '24.04' && 'ubuntu-24.04-arm' || 'ubuntu-22.04-arm' }}",
		]);
});

test('uses the same restricted Ubuntu setup in candidate and public npm modes', async () => {
	const workflow = Bun.YAML.parse(await Bun.file(new URL('../../../.github/workflows/ubuntu-system-sandbox-proof.yml', import.meta.url)).text()) as {
		on: { workflow_dispatch: { inputs: Record<string, unknown> } };
		jobs: Record<string, { steps: { name?: string; if?: string; run?: string }[] }>;
	};
	const steps = workflow.jobs['package-consumer']?.steps ?? [];
	expect(workflow.on.workflow_dispatch.inputs.public_project_tag).toMatchObject({ type: 'string', default: '' });
	expect(steps.find(step => step.name === 'Protect vendor directories on the disposable runner')?.if).toBeUndefined();
	expect(steps.find(step => step.name === 'Install and verify the vendor system helper')?.if).toBeUndefined();
	expect(steps.find(step => step.name === 'Render with the exact native npm candidate')?.if).toBe("inputs.public_project_tag == ''");
	const publicJob = steps.find(step => step.name === 'Install public npm and render with the validated system sandbox');
	expect(publicJob?.if).toBe("inputs.public_project_tag != ''");
	expect(publicJob?.run).toContain('--system-sandbox-receipt=$PROOF_DIR/sandbox.json');
});
