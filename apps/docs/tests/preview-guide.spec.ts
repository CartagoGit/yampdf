import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { docsBrowser } from './browser-fixture.helper.ts';
import { openOwnedPreviewBrowser } from '../../preview/tests/devtools-browser.helper.ts';
import { buildDocs } from '../src/server/build.script.ts';
import { DOCS_PAGES, docsHref } from '../../../libs/app-shell/navigation.service.ts';
import { PREVIEW_LINK_LOCALES } from '../../../libs/capabilities/preview-link-preferences.constant.ts';

const root = resolve(import.meta.dir, '../../..');
const executable = docsBrowser(root);
test('localized invoice guide is reachable from Preview and its example copies on mobile', async () => {
  const output = await mkdtemp(join(tmpdir(), 'yampdf-preview-guide-'));
  const base = '/test-site/';
  const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch(req) {
    const path = new URL(req.url).pathname;
    if (!path.startsWith(base)) return new Response(null, { status: 404 });
    return new Response(Bun.file(join(output, path.slice(base.length), path.endsWith('/') ? 'index.html' : '')));
  } });
  try {
    await buildDocs(base, output);
    for (const locale of PREVIEW_LINK_LOCALES) {
      const path = docsHref(base, locale, DOCS_PAGES.previewGuide);
      const html = await (await fetch(new URL(path, server.url))).text();
      expect(html).toContain(`lang="${locale}"`);
      expect(html).toContain('id="data"');
      expect(html).toContain('id="code"');
      expect(html).toContain(docsHref(base, locale, DOCS_PAGES.preview) + '?template=invoice');
    }
    const preview = docsHref(base, 'es', DOCS_PAGES.preview);
    const guide = docsHref(base, 'es', DOCS_PAGES.previewGuide);
    const browser = await openOwnedPreviewBrowser({ root, enginePath: executable(), url: new URL(preview + '?template=invoice', server.url).href,
      profilePrefix: 'preview-guide', width: 390, height: 844, noSandbox: process.platform === 'linux',
      defaultEvaluateTimeoutMs: 10000, evaluateTimeoutMessage: () => 'Preview guide timed out', startupStderr: 'capture',
      startupError: error => String(error), readyExpression: 'document.querySelector("#examples")?.value === "invoice" && Boolean(document.querySelector("[data-preview-guide][href]"))' });
    try {
      expect(await browser.client.evaluate(`[...document.querySelectorAll('[data-preview-guide]')].map(a => a.pathname + a.hash)`))
        .toEqual([guide + '#code', guide + '#data', guide + '#code']);
      expect(await browser.client.evaluate(`(async () => {
        document.getElementById('editorTabData').click();
        await new Promise(requestAnimationFrame);
        const data = document.querySelector('#editorDataPanel [data-preview-guide]');
        const reachable = data.getClientRects().length > 0;
        document.getElementById('editorTabSummary').click();
        await new Promise(requestAnimationFrame);
        return reachable && document.querySelector('#editorSummaryPanel [data-preview-guide]').getClientRects().length > 0;
      })()`)).toBe(true);
      await browser.client.send('Page.navigate', { url: new URL(guide + '#data', server.url).href });
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline && !await browser.client.evaluateAtCurrentReadyDocument("Boolean(document.querySelector('#data .code-panel button'))", 1000)) await Bun.sleep(40);
      const result = await browser.client.evaluateAtCurrentReadyDocument(`(async () => {
        if (!document.querySelector('#data .code-panel button')) return null;
        let copied;
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text; } } });
        document.querySelector('#data .code-panel button').click();
        await Promise.resolve();
        return [JSON.parse(copied)[1].invoiceNumber, document.documentElement.scrollWidth <= innerWidth + 1,
          Boolean(document.querySelector('#code .code-panel button'))];
      })()`, 10000);
      expect(result).toEqual(['FF-2026-186', true, true]);
    } finally { await browser.close(); }
  } finally { server.stop(true); await rm(output, { recursive: true, force: true }); }
}, 45000);
