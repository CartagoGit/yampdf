import { describe, expect, test } from 'bun:test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { BenchmarkPlan, Sha256 } from '../../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { benchmarkPlanKey } from '../../../../libs/benchmark-contract/artifacts/refresh.service.ts';
import { BENCHMARK_RUNNER_INPUT_FILES, benchmarkRunnerInputDigest } from '../refresh.script.ts';

const digest = (char: string): Sha256 => `sha256:${char.repeat(64)}` as Sha256;

function plan(runnerDigest: Sha256): BenchmarkPlan {
	return {
		schemaVersion: 1,
		environment: 'local',
		profile: 'smoke',
		workload: { id: 'merge-10-ordered-memory', version: 1, digest: digest('1'), semanticsDigest: digest('2') },
		participants: [
			{ id: 'yampdf', version: '0.11.5', artifact: 'yampdf-0.11.5.tgz', sha256: digest('3'), source: 'public-registry' },
			{ id: 'pdf-lib', version: '1.17.1', artifact: 'pdf-lib-1.17.1.tgz', sha256: digest('4'), source: 'public-registry' },
		],
		packageClosure: [{ name: 'pdf-lib', version: '1.17.1', filename: 'pdf-lib-1.17.1.tgz', sha256: digest('4'), integrity: 'sha512-fixture' }],
		toolbox: { imageId: digest('5'), dockerfileSha256: digest('6'), platform: 'linux-x64' },
		runnerDigest,
	};
}

describe('benchmark runner input fingerprint', () => {
	test('helper edits change runnerDigest and the plan key while stable input remains idempotent', async () => {
		const root = await mkdtemp(join(tmpdir(), 'yampdf-runner-fingerprint-'));
		try {
			for (const file of BENCHMARK_RUNNER_INPUT_FILES) {
				const path = join(root, file);
				await mkdir(dirname(path), { recursive: true });
				await writeFile(path, `fixture source for ${file}\n`);
			}
			expect(BENCHMARK_RUNNER_INPUT_FILES).toContain('tools/scripts/benchmark/participant_helper.py');
			expect(BENCHMARK_RUNNER_INPUT_FILES).toContain('tools/scripts/benchmark/raster_oracle_helper.py');
			expect(BENCHMARK_RUNNER_INPUT_FILES).toContain('tools/scripts/benchmark-artifacts/render-plan.service.ts');
			expect(BENCHMARK_RUNNER_INPUT_FILES).toContain('libs/benchmark-contract/render-geometry.service.ts');
			expect(BENCHMARK_RUNNER_INPUT_FILES).toContain('libs/benchmark-contract/artifacts/render-verification.service.ts');
			expect(BENCHMARK_RUNNER_INPUT_FILES).toContain('libs/benchmark-contract/artifacts/sampler-verification.helper.ts');

			const initialDigest = await benchmarkRunnerInputDigest(root);
			const initialPlanKey = benchmarkPlanKey(plan(initialDigest));
			expect(await benchmarkRunnerInputDigest(root)).toBe(initialDigest);

			for (const file of ['tools/scripts/benchmark/participant_helper.py', 'tools/scripts/benchmark/raster_oracle_helper.py',
				'libs/benchmark-contract/artifacts/sampler-verification.helper.ts']) {
				const path = join(root, file);
				const original = await Bun.file(path).text();
				await writeFile(path, `${original}# behavior change\n`);
				const changedDigest = await benchmarkRunnerInputDigest(root);
				expect(changedDigest).not.toBe(initialDigest);
				expect(benchmarkPlanKey(plan(changedDigest))).not.toBe(initialPlanKey);
				await writeFile(path, original);
				expect(await benchmarkRunnerInputDigest(root)).toBe(initialDigest);
			}
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	});
});
