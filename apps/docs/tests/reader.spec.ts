import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { readLocalPdf } from "../../preview/src/browser/local-pdf-file.service.ts";
import { BROWSER_PDF_OPERATION_LIMITS } from "../../preview/src/browser/pdf-operations.service.ts";
import { docsBrowser } from "./browser-fixture.helper.ts";
import { syntheticPdf } from "../../../libs/benchmark-contract/pdf-corpus.service.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import { languageIconHref } from "../../../libs/app-shell/language-icons.constant.ts";
import { distribution } from "../src/data/distribution.service.ts";
import { buildDocs } from "../src/server/build.script.ts";

test("local readers share the per-PDF browser budget and reject changed file lengths", async () => {
  const file = new File(["x"], "input.pdf");
  let reads = 0;
  file.arrayBuffer = async () => { reads++; return new ArrayBuffer(1); };
  const declared = (size: number) => Object.defineProperty(file, "size", { value: size, configurable: true });
  for (const size of [0, -1, 0.5, Number.MAX_SAFE_INTEGER + 1, BROWSER_PDF_OPERATION_LIMITS.inputBytes + 1]) {
    await expect(readLocalPdf(declared(size))).rejects.toThrow(RangeError);
  }
  expect(reads).toBe(0);
  await expect(readLocalPdf(declared(BROWSER_PDF_OPERATION_LIMITS.inputBytes))).rejects.toThrow("size changed");
  expect(reads).toBe(1);
});

// Emulate the size without allocating a large fixture in the test browser.
const checkFileBudget = `async (input, status) => {
  const transfer = new DataTransfer();
  const file = new File(["x"], "oversized.pdf", { type: "application/pdf" });
  let read = false;
  Object.defineProperty(file, "size", { value: 2 ** 32 });
  file.arrayBuffer = async () => { read = true; throw Error("Unexpected file read"); };
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change"));
  await new Promise(resolve => setTimeout(resolve, 20));
  if (read || !status.textContent || status.hidden) throw Error("Oversized PDF must be rejected before reading");
}`;

const root = resolve(import.meta.dir, "../../..");
const browserPath = docsBrowser(root);
const base = "/yampdf/";

test("the public reader opens a device PDF privately, paints one page and releases it on close", () =>
  exerciseReader("pt/", false), 40_000);

test("the reader keeps reading when the inspection adapter cannot be fetched", () =>
  exerciseReader("pt/", true), 40_000);

test("the compiled CLI studio opens a local PDF and returns to the selected template", () =>
  exerciseReader("pt/preview/?template=invoice", false), 40_000);

test("SDK selector and install tabs show readable original language artwork at desktop and mobile widths", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-language-artwork-"));
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      if (!pathname.startsWith(base)) return new Response(null, { status: 404 });
      const asset = Bun.file(join(output, pathname.slice(base.length), pathname.endsWith("/") ? "index.html" : ""));
      return await asset.exists() ? new Response(asset) : new Response(null, { status: 404 });
    },
  });
  try {
    await buildDocs(base, output);
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      for (const route of ["playground", "distribution"]) {
        const playground = route === "playground";
        const browser = await openOwnedPreviewBrowser({
          root, enginePath: browserPath(), url: new URL(`${base}es/${route}/`, server.url).href,
          profilePrefix: "docs-language-artwork", width, height, noSandbox: process.platform === "linux",
          defaultEvaluateTimeoutMs: 10_000, evaluateTimeoutMessage: () => "Language artwork evaluation timed out",
          startupStderr: "capture",
          startupError: (error, width, height, diagnostics) => `Language artwork at ${width}x${height}: ${error} ${diagnostics}`,
          readyExpression: playground ? 'document.querySelector("[data-playground-language] + .dd-btn") !== null'
            : 'document.querySelector(".install img[data-language-icon]") !== null',
        });
        try {
          const { paths, readable, fits } = await browser.client.evaluate(`(async () => {
            const operation = document.querySelector('[data-playground-operation]');
            if (operation) {
              operation.value = 'merge';
              operation.dispatchEvent(new Event('change', { bubbles: true }));
            }
            const menu = document.querySelector('[data-playground-language]')?.closest('.dd');
            menu?.querySelector('.dd-btn').click();
            const images = [...(menu ?? document.querySelector('.install'))
              .querySelectorAll('img:is([data-icon-kind="language"], [data-language-icon])')];
            await Promise.all(images.map(image => image.decode()));
            const readable = ['brand', 'light', 'dark'].every(theme => {
              document.documentElement.dataset.theme = theme;
              return images.every(image => {
                const style = getComputedStyle(image);
                return image.naturalWidth > 0 && style.filter === 'none' && style.maskImage === 'none'
                  && style.opacity === '1' && style.backgroundColor === 'rgb(248, 250, 252)'
                  && parseFloat(style.height) - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) >= 24
                  && parseFloat(style.width) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) >= 24;
              });
            });
            const fits = images.every(image => {
              const { left, right, width } = image.getBoundingClientRect();
              const row = image.closest('.dd-btn, .dd-option, label')?.getBoundingClientRect();
              return row && width >= 27 && left >= Math.max(0, row.left) - .5 && right <= Math.min(innerWidth, row.right) + .5;
            });
            return { readable, fits, paths: images.map(image => new URL(image.currentSrc).pathname) };
          })()`) as { paths: string[]; readable: boolean; fits: boolean };
          expect(readable, `${route} at ${width}px`).toBe(true);
          expect(fits, `${route} at ${width}px`).toBe(true);
          if (playground) {
            expect(new Set(paths).size, `${route} at ${width}px`).toBeGreaterThanOrEqual(7);
          } else {
            const expected = distribution.rows.filter(row => row.publishedVersion)
              .map(row => {
                const icon = languageIconHref(base, row.id);
                if (!icon) throw new Error(`Missing SDK artwork for ${row.id}`);
                return icon;
              });
            expect(paths.sort()).toEqual(expected.sort());
          }
          for (const path of new Set(paths)) {
            const asset = path.slice(base.length);
            expect(await Bun.file(join(output, asset)).bytes()).toEqual(await Bun.file(join(root, asset)).bytes());
          }
        } finally {
          await browser.close();
        }
      }
    }
  } finally {
    await server.stop(true);
    await rm(output, { recursive: true, force: true });
  }
}, 40_000);

async function exerciseReader(route: string, failAdapter: boolean) {
  const output = await mkdtemp(join(tmpdir(), "yampdf-reader-"));
  const requests: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const { pathname, search } = new URL(request.url);
      requests.push(request.method + " " + pathname + search);
      if (!pathname.startsWith(base)) return new Response(null, { status: 404 });
      if (failAdapter && pathname.endsWith("/assets/yampdf.wasm")) return new Response(null, { status: 503 });
      const asset = Bun.file(join(output, pathname.slice(base.length), pathname.endsWith("/") ? "index.html" : ""));
      return await asset.exists() ? new Response(asset) : new Response(null, { status: 404 });
    },
  });
  const pdf = syntheticPdf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 120 200] /Resources << >> >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 120] /Resources << >> >>",
  ]);
  let browser: Awaited<ReturnType<typeof openOwnedPreviewBrowser>> | undefined;
  try {
    await buildDocs(base, output);
    browser = await openOwnedPreviewBrowser({
      root, enginePath: browserPath(), url: new URL(base + route, server.url).href,
      profilePrefix: "docs-reader-", width: 320, height: 720, noSandbox: process.platform === "linux",
      defaultEvaluateTimeoutMs: 15_000,
      evaluateTimeoutMessage: () => "Reader evaluation timed out",
      startupStderr: "capture",
      startupError: (error, width, height, diagnostics) => `Reader at ${width}x${height}: ${error} ${diagnostics}`,
      readyExpression: route.includes("preview/") ? 'document.querySelector("#examples")?.value === "invoice"' : 'document.querySelector("[data-reader-open]")?.hidden === false',
    });
    expect(requests.some((url) => /pdfview|pdf\.worker|inspect\.worker|yampdf\.wasm/.test(url))).toBe(false);
    if (route.includes("preview/")) {
      const icons = await browser.client.evaluate(`(async () => {
        document.querySelector('#editorTabStyles').click();
        const style = document.querySelector('#styleType').closest('.dd');
        style.querySelector('.dd-btn').click();
        const images = [
          document.querySelector('img.tech-logo'),
          ...style.querySelectorAll('img[data-icon-kind="language"]'),
        ];
        return Promise.all(images.map(async (image) => {
          await image.decode();
          const computed = getComputedStyle(image);
          return {
            path: new URL(image.currentSrc).pathname,
            original: image.naturalWidth > 0 && computed.filter === 'none' && computed.maskImage === 'none',
          };
        }));
      })()`);
      const editorIcons = ["html5", "css3", "css3", "sass", "less", "sass"];
      expect(icons).toEqual(editorIcons.map((name) => ({ path: `${base}assets/languages/${name}.svg`, original: true })));
      for (const name of new Set(editorIcons)) {
        const path = `assets/languages/${name}.svg`;
        expect(requests).toContain(`GET ${base}${path}`);
        expect(await Bun.file(join(output, path)).bytes()).toEqual(await Bun.file(join(root, path)).bytes());
      }
      expect(requests.some((url) => url.includes("/assets/preview/icons/"))).toBe(false);
      const studioPdf = syntheticPdf([
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 500] /Resources << >> >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 300] /Resources << >> >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 700] /Resources << >> >>",
      ]);
      const secondPdf = syntheticPdf([
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 160 160] /Resources << >> >>",
      ]);
      const result = await browser.client.evaluate(`(async () => {
        if (window !== window.top || document.querySelector('[data-studio]')) throw Error('Nested workspace');
        const doc = document;
        await (${checkFileBudget})(doc.querySelector('#localPdfFile'), doc.querySelector('#localPdfStatus'));
        const select = doc.querySelector('#examples');
        select.value = 'resume';
        select.dispatchEvent(new window.Event("change"));
        for (let i = 0; i < 80 && !doc.querySelector("#html").value.includes("Mara"); i++) await new Promise(resolve => setTimeout(resolve, 25));
        doc.querySelector('#resetView').click();
        doc.querySelector('#zoomIn').click();
        const openFile = async (encoded, name) => {
          const transfer = new window.DataTransfer();
          transfer.items.add(new window.File([window.Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0))], name, { type: 'application/pdf' }));
          const file = doc.querySelector('#localPdfFile');
          file.files = transfer.files;
          file.dispatchEvent(new window.Event("change"));
          for (let i = 0; i < 250 && !doc.querySelector('#pages canvas'); i++) {
            await new Promise(resolve => setTimeout(resolve, 30));
          }
        };
        await openFile('${Buffer.from(studioPdf).toString('base64')}', 'private-test.pdf');
        const visible = Boolean(doc.querySelector('#pages canvas')?.getClientRects().length);
        const pages = doc.querySelector('#pageJumpTotal').textContent;
        const zoom = doc.querySelector('#zoomLevel');
        if (zoom.value === '125%') throw Error('Document zoom leaked to local PDF');
        const viewer = doc.querySelector('#viewer');
        const jump = doc.querySelector('#pageJump');
        const pageTwo = () => doc.querySelector('#pages .pdf-sheet[data-page="2"]');
        const topOffset = () => pageTwo()?.getBoundingClientRect().top
          - (viewer.getBoundingClientRect().top + viewer.clientTop + parseFloat(getComputedStyle(viewer).paddingTop));
        const waitFor = async (label, check) => {
          for (let i = 0; i < 80; i++) {
            if (check()) return;
            await new Promise(resolve => setTimeout(resolve, 25));
          }
          throw Error(label + ': page ' + jump.value + ', top offset ' + topOffset() + ', zoom ' + zoom.value);
        };
        for (const fit of ['fitPageHeight', 'fitWidth']) {
          zoom.value = '250%';
          zoom.dispatchEvent(new Event('change', { bubbles: true }));
          jump.value = '2';
          jump.dispatchEvent(new Event('change', { bubbles: true }));
          await waitFor('Middle page focus', () => jump.value === '2' && topOffset() < -20 && pageTwo()?.querySelector('canvas'));
          doc.getElementById(fit).click();
          await waitFor(fit, () => zoom.value !== '250%' && Math.abs(topOffset()) <= 1);
          await new Promise(resolve => setTimeout(resolve, 200));
          if (jump.value !== '2' || Math.abs(topOffset()) > 1 || !pageTwo()?.querySelector('canvas')) {
            throw Error(fit + ' lost the local PDF page-two anchor after rendering');
          }
        }
        // The last page has no following sheet to supply the scroll room for this alignment.
        jump.value = '3';
        jump.dispatchEvent(new Event('change', { bubbles: true }));
        doc.getElementById('fitPageHeight').click();
        await waitFor('Last page fit', () => {
          const last = doc.querySelector('#pages .pdf-sheet[data-page="3"]');
          return jump.value === '3' && last?.querySelector('canvas') && Math.abs(last.getBoundingClientRect().top
            - viewer.getBoundingClientRect().top - viewer.clientTop - parseFloat(getComputedStyle(viewer).paddingTop)) <= 1;
        });
        doc.querySelector('#returnToPreview').click();
        if (doc.querySelector('#zoomLevel').value !== '125%') throw Error('Lost browser zoom after local PDF');
        if (doc.querySelector('#pages canvas')) throw Error('Local PDF was retained after return');
        await openFile('${Buffer.from(secondPdf).toString('base64')}', 'private-test-2.pdf');
        if (doc.querySelector('#pageJumpTotal').textContent !== '1' || !doc.querySelector('#pages canvas')?.getClientRects().length) throw Error('Second local PDF did not replace the first');
        doc.querySelector('#returnToPreview').click();
        if (!visible) throw new Error([doc.getElementById('localPdfStatus').textContent, doc.getElementById('status').textContent, doc.querySelector('#pages').innerHTML.slice(0, 100)].join(' '));
        return [visible, pages, Boolean(doc.querySelector('.studio-output').getClientRects().length), location.search];
      })()`);
      expect(result).toEqual([true, "3", true, "?template=resume"]);
      expect(requests).toContain("GET /yampdf/assets/studio/app.js");
      expect(requests.filter(url => !url.startsWith("GET /yampdf/") || url.includes("/api/") || url.includes("private-test"))).toEqual([]);
      return;
    }
    const result = await browser.client.evaluate(`(async () => {
      const dialog = document.querySelector('.reader__dialog');
      const open = document.querySelector('[data-reader-open]');
      if (!open.getClientRects().length) throw new Error("Reader hidden");
      open.click();
      const input = dialog.querySelector('input[type=file]');
      const wait = async () => {
        for (let i = 0; i < 300 && dialog.querySelector('[aria-busy=true]'); i++) {
          await new Promise(resolve => setTimeout(resolve, 25));
        }
      };
      const choose = async (data) => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([data], 'private-test.pdf', { type: 'application/pdf' }));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
        await wait();
      };
      await (${checkFileBudget})(input, dialog.querySelector('[role=status]'));
      await choose('not a PDF');
      const rejected = dialog.querySelector('[role=status]').textContent === dialog.querySelector('[role=status]').dataset.error;
      await choose(Uint8Array.from(atob('${Buffer.from(pdf).toString('base64')}'), ch => ch.charCodeAt(0)));
      const page = () => {
        const canvas = dialog.querySelector('canvas');
        if (!canvas) return dialog.querySelector('[role=status]').textContent;
        return [dialog.querySelectorAll('canvas').length, canvas.width > canvas.height, dialog.querySelector('input[type=number]').value];
      };
      const report = dialog.querySelector('[data-reader-inspection]');
      for (let i = 0; report && !report.value && i < 200; i++) {
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      const inspection = report?.value ?? null;
      const first = page();
      dialog.querySelector('[data-reader-next]').click();
      await wait();
      const second = page();
      const fits = dialog.scrollWidth <= dialog.clientWidth && document.documentElement.scrollWidth <= innerWidth;
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
      dialog.close();
      await closed;
      return { inspection, rejected, first, second, fits, released: !dialog.querySelector('canvas') && !input.value && !report?.value,
        remote: performance.getEntriesByType('resource').some(({ name }) => new URL(name).origin !== location.origin) };
    })()`);
    const enabled = Boolean(process.env.YAMPDF_BROWSER_WASM);
    expect(requests.filter(url => url.endsWith("/assets/yampdf.wasm"))).toHaveLength(enabled ? 1 : 0);
    const report = failAdapter ? "Rust · Inspeção indisponível" : "Número de páginas · Rust (WebAssembly) · 2";
    expect(result).toEqual({ inspection: enabled ? report : null, rejected: true, first: [1, false, "1"], second: [1, true, "2"], fits: true, released: true, remote: false });
    expect(requests).toContain("GET /yampdf/assets/pdf.worker.js");
    expect(requests.filter(url => url.includes("/api/"))).toEqual([]);
    expect(requests.filter((url) => !url.startsWith("GET /yampdf/") || url.includes("private-test"))).toEqual([]);
  } finally {
    await browser?.close();
    await server.stop(true);
    await rm(output, { recursive: true, force: true });
  }
}
