import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { compileAsync } from 'sass';
import { ViewerProgressComponent } from '../src/client/components/viewer-progress.component.tsx';
import { preparePreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { openOwnedPreviewBrowser } from './devtools-browser.helper.ts';

test('the actual viewer state displays a progress outline in every theme', async () => {
	const root = resolve(import.meta.dir, '../../..');
	const { css } = await compileAsync(resolve(import.meta.dir, '../src/client/styles/style.scss'));
	const outline = ViewerProgressComponent({ kind: 'busy' });
	const server = Bun.serve({
		hostname: '127.0.0.1',
		port: 0,
		fetch: () => new Response(`<!doctype html><html data-theme="brand"><style>${css}
			.viewer-progress-border { transition: none !important }
		</style><body><main class="viewer-workspace" style="position:relative;width:400px;height:300px">
			<span class="viewer-progress-mount"><span class="${outline.props.className}"
				data-state="${outline.props['data-state']}"></span></span>
		</main></body></html>`, { headers: { 'content-type': 'text/html' } }),
	});
	let browser: Awaited<ReturnType<typeof openOwnedPreviewBrowser>> | undefined;
	try {
		browser = await openOwnedPreviewBrowser({
			root, enginePath: preparePreviewTestBrowser(), url: server.url.href, profilePrefix: 'viewer-progress-',
			width: 900, height: 600, startupStderr: 'capture',
			startupError: (error, _width, _height, details) => `${String(error)} ${details}`,
			defaultEvaluateTimeoutMs: 2000, evaluateTimeoutMessage: () => 'Viewer progress evaluation timed out',
			readyExpression: "Boolean(document.querySelector('.viewer-progress-border'))",
		});
		const computed = `(() => {
			const outline = document.querySelector('.viewer-progress-border');
			const style = getComputedStyle(outline);
			const active = style.backgroundImage !== 'none' || style.backgroundColor !== 'rgba(0, 0, 0, 0)';
			return { opacity: Number(style.opacity), animation: style.animationName, active,
				pointerEvents: getComputedStyle(outline.parentElement).pointerEvents };
		})()`;
		for (const theme of ['brand', 'light', 'dark']) {
			await browser.client.evaluate(`document.documentElement.dataset.theme = ${JSON.stringify(theme)}`);
			expect(await browser.client.evaluate(computed)).toEqual({
				opacity: 1, animation: 'viewer-border-progress', active: true, pointerEvents: 'none',
			});
		}
		await browser.client.send('Emulation.setEmulatedMedia', {
			features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
		});
		expect(await browser.client.evaluate(computed)).toEqual({
			opacity: 1, animation: 'none', active: true, pointerEvents: 'none',
		});
	} finally {
		try { await browser?.close(); } finally { server.stop(true); }
	}
}, 30_000);
