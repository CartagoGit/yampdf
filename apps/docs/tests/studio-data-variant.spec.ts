import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openOwnedPreviewBrowser } from '../../preview/tests/devtools-browser.helper.ts';
import { BUILTIN_DATA_PRESETS } from '../../preview/src/client/data-presets.ui.ts';
import { projectTrustedDataVariantRow, TRUSTED_DATA_VARIANT_PROJECTION } from '../../preview/src/client/data-variant-preview.ui.ts';
import { BUILTIN_EXAMPLES } from '../../preview/src/client/examples.ui.ts';
import { repositoryRootsFrom } from '../../../libs/native/repository-root.helper.ts';
import { buildDocs } from '../src/server/build.script.ts';
import { docsBrowser } from './browser-fixture.helper.ts';

const root = resolve(import.meta.dir, '../../..');
const browserFixtureRoot = repositoryRootsFrom(root).sharedRoot;
const engine = docsBrowser(root);
const invoiceVariant = BUILTIN_DATA_PRESETS.find(({ id }) => id === 'invoice-research');
const invoiceTemplate = BUILTIN_EXAMPLES.find(({ id }) => id === 'invoice');
if (!invoiceVariant || !invoiceTemplate) throw new Error('The bundled invoice row fixture is missing');
const selectedRow = { ...(invoiceVariant.data[0] as Record<string, unknown>), copy: 'Pages trusted invoice row', invoiceNumber: 'INV-PAGES-802' };
const expected = projectTrustedDataVariantRow(selectedRow, { html: invoiceTemplate.html }).html ?? '';

test('Pages static studio paints, prints and exports the selected trusted data row', async () => {
  const output = await mkdtemp(join(tmpdir(), 'yampdf-static-data-row-'));
  const server = Bun.serve({
    hostname: '127.0.0.1', port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname;
      const file = Bun.file(join(output, path, path.endsWith('/') ? 'index.html' : ''));
      return new Response(file);
    },
  });
  let browser: Awaited<ReturnType<typeof openOwnedPreviewBrowser>> | undefined;
  try {
    await buildDocs('/', output, { nativeGallery: false });
    browser = await openOwnedPreviewBrowser({
      root: browserFixtureRoot, enginePath: engine(), url: new URL('/preview/?template=invoice', server.url).href,
      profilePrefix: 'studio-data-row-', width: 390, height: 844, noSandbox: process.platform === 'linux',
      startupStderr: 'capture', startupError: (error, width, height, diagnostics) => `Static studio ${width}x${height}: ${error} ${diagnostics}`,
      defaultEvaluateTimeoutMs: 30_000, evaluateTimeoutMessage: () => 'Static data row projection did not settle',
      readyExpression: "document.readyState === 'complete' && document.getElementById('lang')?.classList.contains('dd-native') && document.getElementById('dataVariantRow') !== null",
    });
    const { client } = browser;
    await client.evaluate(`(async () => {
      const deadline = performance.now() + 10000;
      const frame = document.querySelector('.studio-output');
      while (document.getElementById('examples').value !== 'invoice' || !frame.contentDocument.body.textContent.includes('Folio')) {
        if (performance.now() > deadline) throw Error('Invoice template did not reach the Pages iframe');
        await new Promise(requestAnimationFrame);
      }
    })()`);
    const picked = await client.evaluate(`(async () => {
      document.getElementById('editorTabData').click();
      const preset = document.getElementById('repeatPreset');
      const deadline = performance.now() + 5000;
      while (!preset.parentElement.getClientRects().length) {
        if (performance.now() > deadline) throw Error('Data tab did not open');
        await new Promise(requestAnimationFrame);
      }
      preset.parentElement.querySelector('[role=combobox]').click();
      const options = [...document.querySelectorAll('[role=listbox]:not([inert]) [role=option]')];
      const choice = options.find(option => option.textContent.includes(${JSON.stringify(invoiceVariant.name.en)}));
      if (!choice) throw Error('Invoice preset was missing from the open dropdown');
      choice.click();
      const row = document.getElementById('dataVariantRow');
      const picker = row.parentElement.querySelector('[role=combobox]');
      picker.click();
      const menu = document.getElementById(picker.getAttribute('aria-controls'));
      const second = menu.querySelectorAll('[role=option]')[2];
      if (!second.textContent.includes(${JSON.stringify((invoiceVariant.data[1] as { copy: string }).copy)})) throw Error('Missing second invoice caption');
      second.click();
      const body = document.querySelector('.data-workspace__body');
      if (!body.querySelector('.data-item-row') || body.scrollWidth > body.clientWidth || body.scrollLeft !== 0) {
        throw Error('Invoice controls must not move or overflow the Data panel');
      }
      return { preset: preset.value, visible: picker.getClientRects().length > 0, rows: row.options.length - 1 };
    })()`);
    expect(picked).toEqual({ preset: invoiceVariant.id, visible: true, rows: invoiceVariant.data.length });
    const secondInvoice = (invoiceVariant.data[1] as { invoiceNumber: string }).invoiceNumber;
    await client.evaluate(`(async () => {
      const frame = document.querySelector('.studio-output');
      const deadline = performance.now() + 10000;
      while (!frame.contentDocument.body.textContent.includes(${JSON.stringify(secondInvoice)})) {
        if (performance.now() > deadline) throw Error('The second preset row was not painted');
        await new Promise(requestAnimationFrame);
      }
    })()`);
    await client.evaluate(`(() => {
      const set = (id, value) => {
        const field = document.getElementById(id);
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      };
      set('repeatData', ${JSON.stringify(JSON.stringify([selectedRow]))});
      set('repeatTemplate', ${JSON.stringify(TRUSTED_DATA_VARIANT_PROJECTION)});
      const row = document.getElementById('dataVariantRow');
      row.value = '0';
      row.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    const painted = await client.evaluate(`(async () => {
      const frame = document.querySelector('.studio-output');
      const deadline = performance.now() + 10000;
      while (document.getElementById('render').disabled || !frame.contentDocument.body.innerHTML.includes('INV-PAGES-802')) {
        if (performance.now() > deadline) throw Error('Selected row did not reach the Pages iframe: ' + JSON.stringify({
          html: document.getElementById('html').value.slice(0, 100),
          data: document.getElementById('repeatData').value.slice(0, 100),
          callback: document.getElementById('repeatTemplate').value.slice(0, 80),
          callbackEqual: document.getElementById('repeatTemplate').value === ${JSON.stringify(TRUSTED_DATA_VARIANT_PROJECTION)},
          runtime: document.getElementById('sdkLang').value,
          row: document.getElementById('dataVariantRow').value,
          rowStatus: document.getElementById('dataVariantRowStatus').textContent,
          projectionState: document.getElementById('projectionValidation').textContent,
          renderDisabled: document.getElementById('render').disabled,
          frame: frame.contentDocument.body.innerHTML.slice(0, 200),
        }));
        await new Promise(requestAnimationFrame);
      }
      frame.contentWindow.print = () => { window.__staticDataRowPrintedHtml = frame.contentDocument.body.innerHTML; };
      document.getElementById('render').click();
      const printDeadline = performance.now() + 5000;
      while (window.__staticDataRowPrintedHtml === undefined) {
        if (performance.now() > printDeadline) throw Error('Pages print spy did not run');
        await new Promise(requestAnimationFrame);
      }
      return { printed: window.__staticDataRowPrintedHtml, frame: frame.contentDocument.body.innerHTML };
    })()`);
    expect((painted as { printed: string }).printed).toContain('INV-PAGES-802');
    expect((painted as { printed: string }).printed).toContain('Pages trusted invoice row');
    expect((painted as { frame: string }).frame).toContain('INV-PAGES-802');
    expect(expected).toContain('INV-PAGES-802');

    const exported = await client.evaluate(`(async () => {
      const deadline = performance.now() + 10000;
      const select = document.getElementById('summaryLanguage');
      while (!select.options.length || ![...select.options].some(option => option.value === 'python')) {
        if (performance.now() > deadline) throw Error('Static source export languages did not initialize');
        await new Promise(requestAnimationFrame);
      }
      document.getElementById('editorTabSummary').click();
      select.value = 'python';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      const mode = document.getElementById('summaryMode');
      mode.value = 'files';
      mode.dispatchEvent(new Event('change', { bubbles: true }));
      const source = document.getElementById('summarySource');
      const sourceDeadline = performance.now() + 10000;
      let htmlDownload;
      while (!htmlDownload) {
        if (performance.now() > sourceDeadline) throw Error('Selected row was not included in exported source: ' + JSON.stringify({
          source: source.textContent.slice(0, 200), state: document.getElementById('summaryState').textContent,
          runtime: select.value, row: document.getElementById('dataVariantRow').value,
          rowStatus: document.getElementById('dataVariantRowStatus').textContent,
          tab: document.getElementById('editorSummaryPanel').hidden,
        }));
        htmlDownload = [...document.querySelectorAll('[data-summary-download]')].find(button => button.dataset.summaryDownload.endsWith('.html'));
        await new Promise(requestAnimationFrame);
      }
      let captured;
      let filename = '';
      Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: blob => { captured = blob; return 'blob:static-data-row'; } });
      Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => {} });
      Object.defineProperty(HTMLAnchorElement.prototype, 'click', { configurable: true, value() { filename = this.download; } });
      htmlDownload.click();
      if (!captured) throw Error('Source file download did not start');
      return { filename, source: await captured.text() };
    })()` ) as { filename: string; source: string };
    expect(exported.filename).toBe('document.html');
    expect(exported.source).toContain('INV-PAGES-802');
    expect(exported.source).toContain('Pages trusted invoice row');

    const blocked = await client.evaluate(`(() => {
      window.__staticDataRowCallbackRan = false;
      const callback = document.getElementById('repeatTemplate');
      callback.value = "globalThis.__staticDataRowCallbackRan = true; return { html: '<main>unsafe</main>' };";
      callback.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    expect(blocked).toBe(true);
    const guard = await client.evaluate(`(async () => {
      const frame = document.querySelector('.studio-output');
      const deadline = performance.now() + 10000;
      while (!document.getElementById('render').disabled) {
        if (performance.now() > deadline) throw Error('Unsafe callback input left static print enabled');
        await new Promise(requestAnimationFrame);
      }
      const diagnostic = document.getElementById('summaryDiagnostic');
      const explainsRow = !diagnostic.hidden && diagnostic.textContent.includes(document.getElementById('dataVariantRowStatus').textContent);
      document.getElementById('editorTabSummary').click();
      diagnostic.click();
      await new Promise(requestAnimationFrame);
      return {
        explainsRow,
        trustNoteHidden: getComputedStyle(document.querySelector('.data-variant-preview__trust')).display === 'none',
        focusesRecovery: document.activeElement.id === 'clearDataVariantRow',
        callbackRan: window.__staticDataRowCallbackRan,
        unsafeMarkup: frame.contentDocument.body.textContent.includes('unsafe'),
        printDisabled: document.getElementById('render').disabled,
        status: document.getElementById('dataVariantRowStatus').dataset.state,
      };
    })()`);
    expect(guard).toEqual({ explainsRow: true, trustNoteHidden: true, focusesRecovery: true, callbackRan: false, unsafeMarkup: false, printDisabled: true, status: 'warning' });

  } finally {
    await browser?.close();
    server.stop(true);
    await rm(output, { recursive: true, force: true });
  }
}, 90_000);
