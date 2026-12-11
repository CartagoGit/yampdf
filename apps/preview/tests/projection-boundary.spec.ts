import { describe, expect, test } from 'bun:test';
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

describe('projection boundary policy', () => {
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

	test('builds exact role-based mounts with image-provided runtimes and one writable scratch', () => {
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
				{ role: 'scratch', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/scratch', kind: 'directory' },
			],
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.plan.runtime).toEqual({ selection: 'server-ts', origin: 'toolbox-image', hostMount: false });
		expect(result.plan.mounts.map(({ role, access }) => [role, access])).toEqual([
			['worker', 'read-only'], ['source', 'read-only'], ['data', 'read-only'], ['scratch', 'read-write'],
		]);
		expect(result.plan.mounts.map(({ containerPath }) => containerPath)).toEqual([
			'/runtime/yampdf-worker', '/projection/source', '/projection/data', '/projection/scratch',
		]);
		const withEngine = buildProjectionMountPlan({
			toolboxAvailable: true, runtime: 'server-python', engineRequired: true,
			canonicalRepositoryPath: '/work/yampdf', canonicalRunDirectoryPath: '/tmp/yampdf-run',
			paths: [
				{ role: 'worker', availability: 'available', canonicalHostPath: '/opt/yampdf/bin/yampdf-worker', kind: 'file' },
				{ role: 'engine', availability: 'available', canonicalHostPath: '/opt/yampdf/chrome-headless-shell', kind: 'file' },
				{ role: 'source', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/projection.py', kind: 'file' },
				{ role: 'data', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/input.json', kind: 'file' },
				{ role: 'scratch', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/scratch', kind: 'directory' },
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
			{ role: 'scratch', availability: 'available', canonicalHostPath: '/tmp/yampdf-run/scratch', kind: 'directory' },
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
		expect(plan(paths.map((path) => path.role === 'scratch' ? { ...path, canonicalHostPath: '/tmp/yampdf-run/source.js' } : path))
		).toMatchObject({ ok: false, code: 'INVALID_INPUT', message: expect.stringContaining('overlap') });
		expect(plan(paths, true, '/work/yampdf/.cache/run')).toMatchObject({ ok: false, code: 'INVALID_INPUT', field: 'scratch' });
		expect(plan(paths.map((path) => path.role === 'data' ? { ...path, canonicalHostPath: '/work/yampdf/secret.json' } : path))
		).toMatchObject({ ok: false, code: 'INVALID_INPUT', field: 'data' });
		expect(plan(paths.filter((path) => path.role !== 'data'))).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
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
