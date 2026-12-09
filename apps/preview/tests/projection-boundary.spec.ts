import { describe, expect, test } from 'bun:test';
import {
	PROJECTION_BOUNDARY_POLICY,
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

	test('rejects omitted and permissive network policies', () => {
		expect(validateProjectionNetworkPolicy(undefined)).toMatchObject({ ok: false });
		expect(validateProjectionNetworkPolicy({ mode: 'bridge', maxConnections: 0 })).toMatchObject({ ok: false });
		expect(validateProjectionNetworkPolicy({ mode: 'none', maxConnections: 1 })).toMatchObject({ ok: false });
		expect(validateProjectionNetworkPolicy(PROJECTION_BOUNDARY_POLICY.limits.network)).toEqual({ ok: true });
	});
});
