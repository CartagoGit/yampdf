import { describe, expect, test } from 'bun:test';
import { appendFileSync, chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, readSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	PROJECTION_BOUNDARY_POLICY,
	buildProjectionMountPlan,
	createProjectionDeadline,
	readProjectionDeadline,
	PROJECTION_ENVIRONMENT_ALLOWLIST,
	PROJECTION_SERVER_RUNTIMES,
	createProjectionEnvironment,
	resolveProjectionRuntimeLocation,
	summarizeProjectionBoundaryPolicy,
	validateProjectionCode,
	validateProjectionCpuLimit,
	validateProjectionDecodedOutputBytes,
	validateProjectionInputBytes,
	validateProjectionOutput,
	validateProjectionRequest,
	validateProjectionMemoryBytes,
	validateProjectionNetworkPolicy,
	validateProjectionProcessCount,
	validateProjectionResources,
	validateProjectionStderrBytes,
	validateProjectionStdoutBytes,
	validateProjectionWallTimeMs,
} from '../src/server/projection-boundary.model.ts';
import { authorizeProjectionRenderBatch, PROJECTION_RENDER_PROFILE } from '../src/server/projection-render-policy.model.ts';
import { copyProjectionEngineFile, prepareProjectionEngine, ProjectionEngineSelectionError } from '../src/server/projection-engine.service.ts';
import { buildProjectionContainerPlan } from '../src/server/projection-resource.service.ts';

describe('projection boundary policy', () => {
	test('projection profile fields remain a typed subset of the canonical render contract', () => {
		const schema = JSON.parse(readFileSync(join(import.meta.dir, '../../../product/yampdf/core/contract/job.schema.json'), 'utf8')) as {
			properties: Record<string, unknown>;
		};
		const fields = [
			...PROJECTION_RENDER_PROFILE.batchFields,
			...PROJECTION_RENDER_PROFILE.documentFields,
			...PROJECTION_RENDER_PROFILE.forbiddenFields,
		];
		for (const field of fields) expect(schema.properties).toHaveProperty(field);
		const styles = schema.properties.styles as { items: { properties: Record<string, unknown> } };
		for (const field of PROJECTION_RENDER_PROFILE.styleFields) expect(styles.items.properties).toHaveProperty(field);
		expect(styles.items.properties).toHaveProperty('file');
		expect(PROJECTION_RENDER_PROFILE.styleFields).not.toContain('file');
	});

	test('explicit renderer selection stages one executable and rejects symlinks or incomplete bundles', () => {
		const root = mkdtempSync(join(tmpdir(), 'yampdf-projection-engine-policy-'));
		const runDirectory = join(root, 'run');
		mkdirSync(runDirectory);
		const managedDirectory = join(root, 'managed');
		mkdirSync(managedDirectory);
		const managed = join(managedDirectory, 'chrome-headless-shell');
		const singleDirectory = join(root, 'selected');
		mkdirSync(singleDirectory);
		const single = join(singleDirectory, 'portable-renderer');
		writeFileSync(single, '#!/bin/sh\nexit 0\n');
		chmodSync(single, 0o700);
		try {
			const selected = prepareProjectionEngine(single, managed, runDirectory);
			expect(selected.bundle).toBe(false);
			expect(selected.hostPath).not.toBe(single);
			expect(readFileSync(selected.hostPath)).toEqual(readFileSync(single));
			const repoRoot = join(import.meta.dir, '../../..');
			const inputPath = join(runDirectory, 'input.json');
			const scriptPath = join(runDirectory, 'projection.js');
			const workerPath = join(root, 'worker');
			writeFileSync(inputPath, '{}');
			writeFileSync(scriptPath, '');
			writeFileSync(workerPath, '#!/bin/sh\nexit 0\n');
			chmodSync(workerPath, 0o700);
			const plan = buildProjectionContainerPlan({
				runtime: 'server-js',
				repositoryPath: repoRoot,
				workerPath,
				enginePath: selected.hostPath,
				engineBundle: selected.bundle,
				runDirectory,
				scriptPath,
				containerName: 'projection-single-engine-test',
				environment: { YAMPDF_TOOLBOX_IMAGE: 'yampdf-toolbox:policy-test' },
				uid: 1000,
				gid: 1000,
			});
			expect(plan.args).toContain(`type=bind,source=${realpathSync(selected.hostPath)},target=/runtime/chrome-headless-shell,readonly`);
			expect(plan.args.some((arg) => arg.includes(`source=${singleDirectory},`))).toBe(false);
			expect(plan.environment.YAMPDF_CHROME).toBe('/runtime/chrome-headless-shell');
			const callbackPlan = buildProjectionContainerPlan({
				runtime: 'server-js',
				repositoryPath: repoRoot,
				workerPath,
				runDirectory,
				scriptPath,
				containerName: 'projection-callback-engine-test',
				environment: { YAMPDF_CHROME: single, YAMPDF_TOOLBOX_IMAGE: 'yampdf-toolbox:policy-test' },
				uid: 1000,
				gid: 1000,
			});
			expect(callbackPlan.args.some((arg) => arg.includes('target=/runtime/chrome-headless-shell'))).toBe(false);
			expect(callbackPlan.environment.YAMPDF_CHROME).toBe('');
			expect(callbackPlan.args.some((arg) => arg.includes(`source=${singleDirectory},`))).toBe(false);

			const linked = join(singleDirectory, 'linked-renderer');
			symlinkSync(single, linked);
			expect(() => prepareProjectionEngine(linked, managed, runDirectory))
				.toThrow(ProjectionEngineSelectionError);
			const linkedDirectory = join(root, 'linked-root');
			symlinkSync(singleDirectory, linkedDirectory, 'dir');
			expect(() => prepareProjectionEngine(join(linkedDirectory, 'portable-renderer'), managed, runDirectory))
				.toThrow(ProjectionEngineSelectionError);

			const incompleteDirectory = join(root, 'incomplete');
			mkdirSync(incompleteDirectory);
			const incomplete = join(incompleteDirectory, 'chrome-headless-shell');
			writeFileSync(incomplete, '#!/bin/sh\nexit 0\n');
			chmodSync(incomplete, 0o700);
			expect(() => prepareProjectionEngine(incomplete, managed, runDirectory))
				.toThrow('missing required runtime companions');

			const bundle = join(root, 'complete-bundle');
			mkdirSync(bundle);
			for (const name of [
				'chrome-headless-shell', 'headless_command_resources.pak', 'headless_lib_data.pak',
				'headless_lib_strings.pak', 'icudtl.dat', 'v8_context_snapshot.bin',
			]) writeFileSync(join(bundle, name), `fixture:${name}`);
			chmodSync(join(bundle, 'chrome-headless-shell'), 0o700);
			mkdirSync(join(bundle, 'locales'));
			mkdirSync(join(bundle, 'hyphen-data'));
			writeFileSync(join(bundle, 'locales', 'en-US.pak'), 'locale');
			writeFileSync(join(bundle, 'hyphen-data', 'hyph-en-us.hyb'), 'hyphen');
			const selectedBundle = prepareProjectionEngine(join(bundle, 'chrome-headless-shell'), managed, runDirectory);
			expect(selectedBundle.bundle).toBe(true);
			expect(selectedBundle.hostPath).not.toBe(bundle);
			expect(readdirSync(selectedBundle.hostPath).sort()).toEqual([
				'chrome-headless-shell', 'headless_command_resources.pak', 'headless_lib_data.pak',
				'headless_lib_strings.pak', 'hyphen-data', 'icudtl.dat', 'locales', 'v8_context_snapshot.bin',
			]);
			expect(statSync(join(selectedBundle.hostPath, 'chrome-headless-shell')).ino)
				.toBe(statSync(join(bundle, 'chrome-headless-shell')).ino);
			writeFileSync(join(bundle, 'late-extra.txt'), 'not part of the staged manifest');
			expect(readdirSync(selectedBundle.hostPath)).not.toContain('late-extra.txt');
			const secondRun = join(root, 'second-run');
			mkdirSync(secondRun);
			expect(() => prepareProjectionEngine(join(bundle, 'chrome-headless-shell'), managed, secondRun))
				.toThrow('unsupported file');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	test('renderer fallback copy rejects growth beyond the measured size and removes its partial file', () => {
		const root = mkdtempSync(join(tmpdir(), 'yampdf-projection-engine-copy-bound-'));
		const source = join(root, 'renderer');
		const destination = join(root, 'staged-renderer');
		writeFileSync(source, 'captured');
		const measured = statSync(source);
		let appended = false;
		try {
			expect(() => copyProjectionEngineFile(source, destination, measured.size, false, {
				size: measured.size, device: measured.dev, inode: measured.ino,
			}, {
				read(fd, buffer, offset, length, position) {
					const count = readSync(fd, buffer, offset, length, position);
					if (!appended && position === 0 && count > 0) {
						appendFileSync(source, 'grown');
						appended = true;
					}
					return count;
				},
			})).toThrow('changed while staging');
			expect(appended).toBe(true);
			expect(existsSync(destination)).toBe(false);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	test('authorizes inline callback render jobs and selected data assets', () => {
		const url = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=';
		const job = {
			contractVersion: 0,
			operation: 'renderBatch',
			repeatOrder: 'interleaved',
			documents: [{
				contractVersion: 0,
				operation: 'render',
				html: `<main><img src="${url}"></main>`,
				styles: [{ type: 'css', content: `main{background-image:url("${url}")}` }],
				size: ['100mm', '50mm'],
				imageOptimization: { mode: 'lossy', qualityPercent: 70 },
			}],
		} as const;
		const authorized = authorizeProjectionRenderBatch(job, 1);
		expect(authorized as unknown).toEqual(job as unknown);
	});

	test('rejects callback render capabilities outside the inline projection profile', () => {
		const base = {
			contractVersion: 0,
			operation: 'renderBatch',
			documents: [{ contractVersion: 0, operation: 'render', html: '<main>ok</main>' }],
		};
		const denied: unknown[] = [
			{ ...base, documents: [{ ...base.documents[0], htmlFile: '/host/private.html' }] },
			{ ...base, documents: [{ ...base.documents[0], baseDir: '/host/private' }] },
			{ ...base, documents: [{ ...base.documents[0], styles: [{ type: 'css', file: '/host/private.css' }] }] },
			{ ...base, documents: [{ ...base.documents[0], js: true }] },
			{ ...base, documents: [{ ...base.documents[0], network: true }] },
			{ ...base, documents: [{ ...base.documents[0], waitForNetwork: true }] },
			{ ...base, documents: [{ ...base.documents[0], outputPath: '/host/output.pdf' }] },
		];
		for (const job of denied) {
			expect(() => authorizeProjectionRenderBatch(job, 1)).toThrow(/authorized|inline/u);
		}
	});

	test('drops inherited secrets and retains only declared YamPdf, locale and runtime keys', () => {
		const environment = {
			AWS_SECRET_ACCESS_KEY: 'synthetic-aws-secret',
			GITHUB_TOKEN: 'synthetic-github-token',
			ARBITRARY_SECRET: 'synthetic-secret',
			YAMPDF_WORKER: '/runtime/yampdf-worker',
			YAMPDF_CHROME: '/runtime/chrome-headless-shell',
			YAMPDF_TOOLBOX_IMAGE: 'yampdf-toolbox:test',
			LANG: 'en_US.UTF-8',
			LC_ALL: 'C',
			LC_CTYPE: 'C.UTF-8',
			TZ: 'UTC',
			PATH: '/usr/bin:/bin',
			NODE_OPTIONS: '--require=/tmp/untrusted.cjs',
		};

		const transformed = createProjectionEnvironment(environment);

		expect(transformed).toEqual({
			YAMPDF_WORKER: '/runtime/yampdf-worker',
			YAMPDF_CHROME: '/runtime/chrome-headless-shell',
			YAMPDF_TOOLBOX_IMAGE: 'yampdf-toolbox:test',
			LANG: 'en_US.UTF-8',
			LC_ALL: 'C',
			LC_CTYPE: 'C.UTF-8',
			TZ: 'UTC',
			PATH: '/usr/bin:/bin',
		});
		expect(Object.keys(transformed)).toEqual([...PROJECTION_ENVIRONMENT_ALLOWLIST]);
		expect(JSON.stringify(transformed)).not.toContain('synthetic-secret');
		expect(JSON.stringify(transformed)).not.toContain('AWS_SECRET_ACCESS_KEY');
	});

	test('requires the toolbox container for every server runtime and denies host fallback', () => {
		for (const runtime of PROJECTION_SERVER_RUNTIMES) {
			expect(resolveProjectionRuntimeLocation(runtime, {
				toolboxAvailable: false,
				sameUserHostAvailable: true,
			})).toMatchObject({ ok: false, code: 'RUNTIME_UNAVAILABLE' });
			expect(resolveProjectionRuntimeLocation(runtime, undefined)).toMatchObject({
				ok: false,
				code: 'RUNTIME_UNAVAILABLE',
			});
			expect(resolveProjectionRuntimeLocation(runtime, {
				toolboxAvailable: true,
				sameUserHostAvailable: true,
			})).toMatchObject({
				ok: true,
				runtime,
				location: 'toolbox-container',
				hostFallback: 'denied',
			});
		}
	});

	test('declares finite positive limits and a closed network policy', () => {
		const limits = summarizeProjectionBoundaryPolicy().limits;
		for (const value of [
			limits.inputBytes,
			limits.codeBytes,
			limits.stdoutBytes,
			limits.stderrBytes,
			limits.decodedOutputBytes,
			limits.wallTimeMs,
			limits.memoryBytes,
			limits.processCount,
			limits.cpuCount,
		]) {
			expect(Number.isFinite(value)).toBe(true);
			expect(value).toBeGreaterThan(0);
		}
		expect(limits.network).toEqual({ mode: 'none', maxConnections: 0 });
		expect(PROJECTION_BOUNDARY_POLICY.runtime).toEqual({
			location: 'toolbox-container',
			toolboxRequired: true,
			hostFallback: 'denied',
		});
	});

	test('rejects omitted and over-limit projection code and byte budgets', () => {
		const policy = PROJECTION_BOUNDARY_POLICY.limits;
		const cases = [
			[validateProjectionInputBytes, policy.inputBytes],
			[validateProjectionStdoutBytes, policy.stdoutBytes],
			[validateProjectionStderrBytes, policy.stderrBytes],
			[validateProjectionDecodedOutputBytes, policy.decodedOutputBytes],
		] as const;

		for (const [validate, limit] of cases) {
			expect(validate(undefined)).toMatchObject({ ok: false });
			expect(validate(limit + 1)).toMatchObject({ ok: false });
			expect(validate(limit)).toEqual({ ok: true });
		}
		expect(validateProjectionCode(undefined)).toMatchObject({ ok: false });
		expect(validateProjectionCode(' \n\t')).toMatchObject({ ok: false });
		expect(validateProjectionCode('x'.repeat(policy.codeBytes + 1))).toMatchObject({ ok: false });
		expect(validateProjectionCode('return { html: "ok" };')).toEqual({ ok: true });
		expect(validateProjectionRequest(undefined)).toMatchObject({ ok: false });
		expect(validateProjectionRequest({ code: 'return { html: "ok" };' })).toMatchObject({ ok: false });
		expect(validateProjectionRequest({
			code: 'return { html: "ok" };',
			inputBytes: policy.inputBytes,
		})).toEqual({ ok: true });
		expect(validateProjectionOutput(undefined)).toMatchObject({ ok: false });
		expect(validateProjectionOutput({
			stdoutBytes: policy.stdoutBytes,
			stderrBytes: policy.stderrBytes,
		})).toMatchObject({ ok: false });
		expect(validateProjectionOutput({
			stdoutBytes: policy.stdoutBytes,
			stderrBytes: policy.stderrBytes,
			decodedOutputBytes: policy.decodedOutputBytes,
		})).toEqual({ ok: true });
	});

	test('rejects omitted and over-limit wall, memory, process and CPU budgets', () => {
		const policy = PROJECTION_BOUNDARY_POLICY.limits;
		const cases = [
			[validateProjectionWallTimeMs, policy.wallTimeMs],
			[validateProjectionMemoryBytes, policy.memoryBytes],
			[validateProjectionProcessCount, policy.processCount],
			[validateProjectionCpuLimit, policy.cpuCount],
		] as const;

		for (const [validate, limit] of cases) {
			expect(validate(undefined)).toMatchObject({ ok: false });
			expect(validate(Number.NaN)).toMatchObject({ ok: false });
			expect(validate(limit + 0.5)).toMatchObject({ ok: false });
			expect(validate(limit)).toEqual({ ok: true });
		}
		expect(validateProjectionResources(undefined)).toMatchObject({ ok: false });
		expect(validateProjectionResources({
			wallTimeMs: policy.wallTimeMs,
			memoryBytes: policy.memoryBytes,
			processCount: policy.processCount,
		})).toMatchObject({ ok: false });
		expect(validateProjectionResources({
			wallTimeMs: policy.wallTimeMs,
			memoryBytes: policy.memoryBytes,
			processCount: policy.processCount,
			cpuCount: policy.cpuCount,
			network: policy.network,
		})).toEqual({ ok: true });
	});

	 test('uses one monotonic projection deadline without resetting phase allowances', () => {
		let now = 100;
		const created = createProjectionDeadline(1_000, () => now);
		expect(created.ok).toBe(true);
		if (!created.ok) return;
		const deadline = created.deadline;
		expect(deadline.expiresAtMs).toBe(1_100);
		expect(readProjectionDeadline(deadline)).toMatchObject({ ok: true, remainingMs: 1_000, expired: false });
		now = 450;
		expect(readProjectionDeadline(deadline)).toMatchObject({ ok: true, remainingMs: 650, expired: false });
		now = 1_100;
		expect(readProjectionDeadline(deadline)).toMatchObject({ ok: true, remainingMs: 0, expired: true });
		expect(readProjectionDeadline(undefined)).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
		expect(createProjectionDeadline(undefined, () => now)).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
	});

	test('rejects a backwards monotonic clock and invalid deadline arithmetic', () => {
		let now = 500;
		const created = createProjectionDeadline(100, () => now);
		expect(created.ok).toBe(true);
		if (!created.ok) return;
		now = 499;
		expect(readProjectionDeadline(created.deadline)).toMatchObject({ ok: false, field: 'deadline' });
		expect(createProjectionDeadline(10, () => Number.NaN)).toMatchObject({ ok: false, field: 'deadline' });
	});

	test('invokes the staged .NET launcher without accepting a projection source', () => {
		const root = mkdtempSync(join(tmpdir(), 'dotnet-projection-plan-'));
		try {
			const runDirectory = join(root, 'run');
			const sdkDirectory = join(runDirectory, 'sdk');
			const workerPath = join(root, 'worker');
			mkdirSync(sdkDirectory, { recursive: true });
			writeFileSync(workerPath, '');
			writeFileSync(join(runDirectory, 'input.json'), '{}');
			const input = {
				runtime: 'installed-dotnet',
				repositoryPath: join(import.meta.dir, '../../..'),
				workerPath,
				runDirectory,
				stagedSdk: true,
				imageId: `sha256:${'a'.repeat(64)}`,
				containerName: 'installed-dotnet-test',
				environment: {},
				uid: 1000,
				gid: 1000,
			} as const;
			const plan = buildProjectionContainerPlan(input);
			expect(plan.args.slice(-4)).toEqual([
				'/usr/local/bin/dotnet', 'exec', '/runtime/yampdf-sdk/PreviewDotnetRender.dll', '/projection/data',
			]);
			expect(plan.args).toContain(`type=bind,source=${realpathSync(sdkDirectory)},target=/runtime/yampdf-sdk,readonly`);
			expect(plan.args.some((arg) => arg.includes('target=/projection/source'))).toBe(false);
			expect(plan.args).toContain('--read-only');
			expect(plan.image).toBe(input.imageId);
			expect(resolveProjectionRuntimeLocation('installed-dotnet', { toolboxAvailable: false })).toMatchObject({
				ok: false, code: 'RUNTIME_UNAVAILABLE', hostFallback: 'denied',
			});
			expect(() => buildProjectionContainerPlan({ ...input, stagedSdk: false } as never))
				.toThrow('requires the staged SDK and no projection source');
			expect(() => buildProjectionContainerPlan({ ...input, scriptPath: '/private/caller.cs' } as never))
				.toThrow('requires the staged SDK and no projection source');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	test('builds exact host mounts and declares bounded tmpfs scratch separately', () => {
		const result = buildProjectionMountPlan({
			toolboxAvailable: true,
			runtime: 'server-ts',
			engineRequired: false,
			canonicalRepositoryPath: '/work/yampdf',
			canonicalRunDirectoryPath: '/tmp/yampdf-run',
			paths: [
				{ role: 'worker', availability: 'available', canonicalHostPath: '/opt/yampdf/bin/yampdf-worker', kind: 'file' },
				{ role: 'engine', availability: 'not-required' },
				{ role: 'source', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/source.js', kind: 'file' },
				{ role: 'data', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/data.json', kind: 'file' },
			],
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.plan.runtime).toEqual({ selection: 'server-ts', origin: 'toolbox-image', hostMount: false });
		expect(result.plan.mounts.map(({ role, access }) => [role, access])).toEqual([
			['worker', 'read-only'], ['source', 'read-only'], ['data', 'read-only'],
		]);
		expect(result.plan.mounts.map(({ containerPath }) => containerPath)).toEqual([
			'/runtime/yampdf-worker', '/projection/source', '/projection/data',
		]);
		expect(PROJECTION_BOUNDARY_POLICY.filesystem.scratch).toEqual({ containerPath: '/tmp', type: 'tmpfs', access: 'read-write' });
		const withEngine = buildProjectionMountPlan({
			toolboxAvailable: true, runtime: 'server-python', engineRequired: true,
			canonicalRepositoryPath: '/work/yampdf', canonicalRunDirectoryPath: '/tmp/yampdf-run',
			paths: [
				{ role: 'worker', availability: 'available', canonicalHostPath: '/opt/yampdf/bin/yampdf-worker', kind: 'file' },
				{ role: 'engine', availability: 'available', canonicalHostPath: '/opt/yampdf/chrome-headless-shell', kind: 'file' },
				{ role: 'source', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/projection.py', kind: 'file' },
				{ role: 'data', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/input.json', kind: 'file' },
			],
		});
		expect(withEngine.ok && withEngine.plan.mounts.find(({ role }) => role === 'engine')).toMatchObject({
			role: 'engine', hostPath: '/opt/yampdf/chrome-headless-shell', access: 'read-only',
		});
	});

	test('fails closed for unavailable resources, unknown roles, noncanonical paths and overlaps', () => {
		const paths = [
			{ role: 'worker', availability: 'available', canonicalHostPath: '/opt/yampdf/bin/yampdf-worker', kind: 'file' },
			{ role: 'engine', availability: 'not-required' },
			{ role: 'source', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/source.js', kind: 'file' },
			{ role: 'data', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/data.json', kind: 'file' },
		] as const;
		const plan = (nextPaths: readonly unknown[], toolboxAvailable = true, runDirectoryPath = '/tmp/yampdf-run') => buildProjectionMountPlan({
			toolboxAvailable,
			runtime: 'server-ts',
			engineRequired: false,
			canonicalRepositoryPath: '/work/yampdf',
			canonicalRunDirectoryPath: runDirectoryPath,
			paths: nextPaths as never,
		});
		expect(plan(paths, false)).toMatchObject({ ok: false, code: 'RUNTIME_UNAVAILABLE' });
		expect(plan(paths.map((path) => path.role === 'worker' ? { ...path, availability: 'unavailable' } : path))
		).toMatchObject({ ok: false, code: 'RUNTIME_UNAVAILABLE', field: 'worker' });
		expect(plan([...paths, { role: 'repository' }])).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
		expect(plan(paths.map((path) => path.role === 'source' ? { ...path, canonicalHostPath: '/tmp/yampdf-run/../source.js' } : path))
		).toMatchObject({ ok: false, code: 'INVALID_INPUT', field: 'source' });
		expect(plan(paths.map((path) => path.role === 'source' ? { ...path, canonicalHostPath: '/tmp/yampdf-run/data.json' } : path))
		).toMatchObject({ ok: false, code: 'INVALID_INPUT', message: expect.stringContaining('overlap') });
		expect(plan(paths, true, '/work/yampdf/.cache/run')).toMatchObject({ ok: false, code: 'INVALID_INPUT', field: 'runDirectory' });
		expect(plan(paths.map((path) => path.role === 'data' ? { ...path, canonicalHostPath: '/work/yampdf/secret.json' } : path))
		).toMatchObject({ ok: false, code: 'INVALID_INPUT', field: 'data' });
		expect(plan(paths.filter((path) => path.role !== 'data'))).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
		expect(plan([...paths, { role: 'scratch', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/scratch', kind: 'directory' }]))
			.toMatchObject({ ok: false, code: 'INVALID_INPUT', field: 'mounts' });
		expect(buildProjectionMountPlan({
			toolboxAvailable: true, runtime: 'server-js', engineRequired: true,
			canonicalRepositoryPath: '/work/yampdf', canonicalRunDirectoryPath: '/tmp/yampdf-run',
			paths: paths.map((path) => path.role === 'engine' ? { ...path, availability: 'unavailable' } : path),
		})).toMatchObject({ ok: false, code: 'RUNTIME_UNAVAILABLE', field: 'engine' });
	});

	test('rejects omitted and permissive network policies', () => {
		expect(validateProjectionNetworkPolicy(undefined)).toMatchObject({ ok: false });
		expect(validateProjectionNetworkPolicy({ mode: 'bridge', maxConnections: 0 })).toMatchObject({ ok: false });
		expect(validateProjectionNetworkPolicy({ mode: 'none', maxConnections: 1 })).toMatchObject({ ok: false });
		expect(validateProjectionNetworkPolicy(PROJECTION_BOUNDARY_POLICY.limits.network)).toEqual({ ok: true });
	});
});
