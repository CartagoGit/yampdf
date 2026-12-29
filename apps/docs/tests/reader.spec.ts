import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { docsBrowser } from "./browser-fixture.helper.ts";
import { syntheticPdf } from "../../../libs/benchmark-contract/pdf-corpus.service.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import { buildDocs } from "../src/server/build.script.ts";

const root = resolve(import.meta.dir, "../../..");
const browserPath = docsBrowser(root);
const base = "/yampdf/";

test("the public reader opens a device PDF privately, paints one page and releases it on close", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-reader-"));
  const requests: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const { pathname, search } = new URL(request.url);
      requests.push(request.method + " " + pathname + search);
      if (!pathname.startsWith(base)) return new Response(null, { status: 404 });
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
      root, enginePath: browserPath(), url: new URL(base + "pt/", server.url).href,
      profilePrefix: "docs-reader-", width: 320, height: 720, noSandbox: process.platform === "linux",
      defaultEvaluateTimeoutMs: 15_000,
      evaluateTimeoutMessage: () => "Reader evaluation timed out",
      startupStderr: "capture",
      startupError: (error, width, height, diagnostics) => `Reader at ${width}x${height}: ${error} ${diagnostics}`,
      readyExpression: 'document.querySelector("[data-reader-open]")?.hidden === false',
    });
    expect(requests.some((url) => /pdfview|pdf\.worker/.test(url))).toBe(false);
    const result = await browser.client.evaluate(`(async () => {
      const dialog = document.querySelector('.reader__dialog');
      const open = document.querySelector('[data-reader-open]');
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
      await choose('not a PDF');
      const rejected = dialog.querySelector('[role=status]').textContent === dialog.querySelector('[role=status]').dataset.error;
      await choose(Uint8Array.from(atob('${Buffer.from(pdf).toString('base64')}'), ch => ch.charCodeAt(0)));
      const page = () => {
        const canvas = dialog.querySelector('canvas');
        if (!canvas) return dialog.querySelector('[role=status]').textContent;
        return [dialog.querySelectorAll('canvas').length, canvas.width > canvas.height, dialog.querySelector('input[type=number]').value];
      };
      const first = page();
      dialog.querySelector('[data-reader-next]').click();
      await wait();
      const second = page();
      const fits = dialog.scrollWidth <= dialog.clientWidth && document.documentElement.scrollWidth <= innerWidth;
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
      dialog.close();
      await closed;
      return { rejected, first, second, fits, released: !dialog.querySelector('canvas') && !input.value,
        remote: performance.getEntriesByType('resource').some(({ name }) => new URL(name).origin !== location.origin) };
    })()`);
    expect(result).toEqual({ rejected: true, first: [1, false, "1"], second: [1, true, "2"], fits: true, released: true, remote: false });
    expect(requests).toContain("GET /yampdf/assets/pdf.worker.js");
    expect(requests.every((url) => url.startsWith("GET /yampdf/") && !url.includes("private-test"))).toBe(true);
  } finally {
    await browser?.close();
    await server.stop(true);
    await rm(output, { recursive: true, force: true });
  }
}, 40_000);
