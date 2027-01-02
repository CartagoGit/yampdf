import { expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { renderComparison, type resolveRenderInputs } from '../render-plan.service.ts';
import { parseArgs } from '../refresh.script.ts';
import { wheelLockPackageDigest } from '../../benchmark/benchmark.service.ts';
import { sha256 } from '../../../../libs/benchmark-contract/artifacts/refresh.service.ts';

const args = ['--profile=smoke', '--output=invoice', '--language=python', '--wheel=package.whl',
	'--wheel-receipt=receipt.json', '--worker=worker', '--worker-manifest=worker-assets.json', '--worker-tag=v1.0.0'];

test('invoice mode requires both render inputs and the certified Python participant', () => {
	expect(parseArgs(args).engine).toBeUndefined();
	for (const values of [['--engine=browser'], ['--weasyprint-wheelhouse=wheels'], ['--engine=', '--weasyprint-wheelhouse=wheels']]) {
		expect(() => parseArgs([...args, ...values])).toThrow('requires both');
	}
	const extra = ['--engine=browser', '--weasyprint-wheelhouse=wheels'];
	expect(() => parseArgs([...args.slice(0, 2), ...extra])).toThrow();
	expect(parseArgs([...args, ...extra]).weasyprintWheelhouse).toEndWith('/wheels');
});

test('invoice plans retain the entire ordered comparator closure and verified browser', async () => {
	const lock = JSON.parse(await readFile(new URL('../../benchmark/weasyprint-wheels.registry.json', import.meta.url), 'utf8'));
	const render: Awaited<ReturnType<typeof resolveRenderInputs>> = {
		engineVersion: '1.2.3', enginePath: 'browser', archiveSha256: 'a'.repeat(64), engineSha256: 'b'.repeat(64),
		wheelPaths: [], wheelLock: lock,
	};
	const plan = renderComparison(render, { id: 'yampdf', language: 'python', version: '1.2.3',
		artifact: 'sdk.whl', source: 'certified-candidate', sha256: sha256('sdk') });
	expect(plan.renderEngine).toEqual({ version: render.engineVersion, archiveSha256: `sha256:${render.archiveSha256}` as const,
		executableSha256: `sha256:${render.engineSha256}` as const });
	expect(plan.participants[1]).toMatchObject({ id: 'weasyprint', language: 'python',
		version: lock.version, sha256: wheelLockPackageDigest(lock.wheels) });
	expect(plan.packageClosure.length).toBe(lock.wheels.length);
	for (const [index, pin] of plan.packageClosure.entries()) {
		expect(pin.filename).toBe(lock.wheels[index].filename);
		expect(pin.sha256).toBe(`sha256:${lock.wheels[index].sha256}` as const);
		expect(pin.integrity).toBe(pin.sha256);
	}
});

test('render selectors admit only paired one-page workloads with both inputs', () => {
	const extra = ['--engine=browser', '--weasyprint-wheelhouse=wheels'];
	for (const id of ['render-invoice', 'render-label', 'render-media', 'render-receipt', 'render-resume', 'render-statement', 'render-ticket']) {
		const selector = '--render-workload=' + id;
		expect(parseArgs([...args, ...extra, selector]).renderWorkload).toBe(id);
		expect(() => parseArgs([...args, selector])).toThrow('requires both');
	}
	for (const id of ['', 'merge-10-ordered-memory', 'render-report', 'render-unknown']) {
		expect(() => parseArgs([...args, ...extra, '--render-workload=' + id])).toThrow('Unsupported');
	}
});
