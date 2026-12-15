import { afterEach, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import jobSchema from '../../../product/yampdf/core/contract/job.schema.json';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { operationJob } from '../src/client/capability-catalog.model.ts';
import { imageOptimizationOptionMetadata, imageOptimizationPolicyMetadata } from '../src/client/capability-options.ui.ts';
import { DEFAULT_IMAGE_OPTIMIZATION, parseImageOptimization } from '../src/client/image-optimization.model.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { openOwnedPreviewBrowser } from './devtools-browser.helper.ts';

const ROOT = join(import.meta.dir, '../../..');
const ENGINE = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
let server: PreviewServer | null = null;

afterEach(() => {
	server?.stop();
	server = null;
});

test('image optimization metadata comes from schema and only catalog-declared operations expose it', async () => {
	const catalog = await compileCapabilityCatalog(ROOT);
	const metadata = imageOptimizationOptionMetadata(catalog);
	expect(metadata.modes).toEqual(['none', 'lossless', 'lossy']);
	expect(metadata.defaultPolicy).toEqual({ mode: 'lossless' });
	expect([metadata.qualityMinimum, metadata.qualityMaximum]).toEqual([1, 100]);
	expect(new Set(metadata.operationIds)).toEqual(new Set(['render', 'repeat']));
	const omitted = operationJob(catalog, 'render', { html: '<main />' });
	const explicitNone = operationJob(catalog, 'render', { html: '<main />', imageOptimization: { mode: 'none' } });
	expect(Object.hasOwn(omitted, 'imageOptimization')).toBe(false);
	expect(explicitNone.imageOptimization).toEqual({ mode: 'none' });
	expect(Object.hasOwn(operationJob(catalog, 'merge', { inputs: ['source.pdf'], imageOptimization: { mode: 'none' } }), 'imageOptimization')).toBe(false);

	const changedSchema = structuredClone(jobSchema);
	changedSchema.properties.imageOptimization.oneOf[1]!.properties.qualityPercent = {
		type: 'integer', minimum: 12, maximum: 84, default: 42,
	} as unknown as typeof changedSchema.properties.imageOptimization.oneOf[1]['properties']['qualityPercent'];
	const synthetic = imageOptimizationPolicyMetadata(changedSchema);
	expect([synthetic.qualityMinimum, synthetic.qualityMaximum, synthetic.initialLossyQuality]).toEqual([12, 84, 42]);
	expect(imageOptimizationOptionMetadata(catalog, changedSchema).operationIds).toEqual(metadata.operationIds);
});

test('omitted policy uses schema default while explicit none and lossy quality stay distinct', () => {
	expect(parseImageOptimization(undefined)).toEqual(DEFAULT_IMAGE_OPTIMIZATION);
	expect(parseImageOptimization({ mode: 'none' })).toEqual({ mode: 'none' });
	expect(parseImageOptimization({ mode: 'lossy', qualityPercent: 1 })).toEqual({ mode: 'lossy', qualityPercent: 1 });
	expect(parseImageOptimization({ mode: 'lossy', qualityPercent: 101 })).toBeNull();
});

test('operation switching hides and restores image controls without resetting chosen mode or quality', async () => {
	if (!existsSync(ENGINE)) {
		const provision = spawnSync('bun', [join(ROOT, 'tools/scripts/engine/fetch-engine.script.ts')], {
			cwd: ROOT, stdio: 'inherit', timeout: 180_000,
		});
		if (provision.status !== 0) throw new Error('engine provision failed');
	}
	server = await createPreviewServer({ port: 0 });
	const catalog = await compileCapabilityCatalog(ROOT);
	const browser = await openOwnedPreviewBrowser({
		root: ROOT,
		enginePath: ENGINE,
		url: server.url,
		profilePrefix: 'image-optimization-capability-',
		width: 1280,
		height: 900,
		defaultEvaluateTimeoutMs: 30_000,
		evaluateTimeoutMessage: () => 'Image optimization browser evaluation timed out',
		startupStderr: 'capture',
		startupError: (error, width, height, diagnostic) => `Image optimization UI ${width}x${height}: ${String(error)} ${diagnostic}`,
		readyEvaluationTimeoutMs: 2_000,
	});
	try {
		const readyDeadline = Date.now() + 15_000;
		let controlsReady = false;
		let initialState: unknown;
		while (Date.now() < readyDeadline && !controlsReady) {
			try {
				initialState = await browser.client.evaluate(`(() => {
					const select = document.getElementById('operationType');
					const panel = document.getElementById('imageOptimization');
					return { readyState: document.readyState, disabled: select?.disabled, optionCount: select?.options.length,
						selected: select?.value, panelHidden: panel?.hidden, radioCount: panel?.querySelectorAll('input[name="imageOptimizationMode"]').length };
				})()`);
				const state = initialState as { readyState?: string; disabled?: boolean; optionCount?: number; selected?: string; panelHidden?: boolean } | undefined;
				controlsReady = state?.readyState === 'complete' && (state.optionCount ?? 0) > 0 && state.selected === 'render';
			} catch { /* Retry only the initial document-context transition. */ }
			if (!controlsReady) await new Promise((resolve) => setTimeout(resolve, 25));
		}
		if (!controlsReady) throw new Error(`Capability controls failed to load: ${JSON.stringify(initialState)}`);
		const state = await browser.client.evaluate(`(() => {
			const byId = (id) => document.getElementById(id);
			const select = byId('operationType');
			const panel = byId('imageOptimization');
			const ready = Boolean(select && !select.disabled && select.options.length > 0 && select.value === 'render' && !panel.hidden);
			if (!ready) return { ready };
			const lossy = document.querySelector('input[name="imageOptimizationMode"][value="lossy"]');
			const quality = byId('imageOptimizationRange');
			const percentage = byId('imageOptimizationPercent');
			lossy.click();
			quality.value = '71';
			quality.dispatchEvent(new Event('input', { bubbles: true }));
			const lossyQualityVisible = !byId('imageOptimizationQuality').hidden;
			select.value = 'merge';
			select.dispatchEvent(new Event('change', { bubbles: true }));
			const hiddenOnMerge = panel.hidden;
			select.value = 'repeat';
			select.dispatchEvent(new Event('change', { bubbles: true }));
			return {
				ready: true,
				lossyQualityVisible,
				hiddenOnMerge,
				visibleOnRepeat: !panel.hidden,
				lossyStillSelected: lossy.checked,
				quality: quality.value,
				percentage: percentage.value,
			};
		})()`);
		expect(state).toEqual({ ready: true, lossyQualityVisible: true, hiddenOnMerge: true, visibleOnRepeat: true, lossyStillSelected: true, quality: '71', percentage: '71' });
	} finally {
		await browser.close();
	}
}, 30_000);
