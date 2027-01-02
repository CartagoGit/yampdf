import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildDocs } from "../src/server/build.script.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import { onePagePdf } from "../../preview/tests/synthetic-pdf.helper.ts";
import { inspectPreviewPdf } from "../../preview/src/server/preview-pdf.service.ts";
import { docsPdfBrowser } from "./browser-fixture.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const enabled = Boolean(process.env.YAMPDF_BROWSER_WASM);
const engine = docsPdfBrowser(root, "inspect", enabled);

test.skipIf(!enabled)("Pages merges and repeats PDF bytes locally and downloads the exact result", async () => {
  const dist = await mkdtemp(join(tmpdir(), "yampdf-operations-"));
  const writes: string[] = [];
  let loads = 0;
  let delay = false;
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (request.method !== "GET" || path.startsWith("/api/")) writes.push(path);
      if (path.endsWith(".wasm")) {
        loads++;
        if (delay) await Bun.sleep(1000);
      }
      const file = Bun.file(join(dist, path, path.endsWith("/") ? "index.html" : ""));
      return await file.exists() ? new Response(file, { headers: { "cache-control": "no-store" } }) : new Response(null, { status: 404 });
    },
  });
  try {
    await buildDocs("/", dist, { nativeGallery: false });
    const studio = join(dist, "assets/studio");
    const gallery = await Promise.all(["label", "proposal"].map(async (templateId, index) => {
      const bytes = Buffer.from(onePagePdf(index ? 540 : 360), "base64");
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      await Bun.write(join(studio, sha256 + ".pdf"), bytes);
      const { pages, boxesMm } = inspectPreviewPdf(bytes);
      return [sha256, { templateId, sha256, bytes: bytes.length, pages, boxesMm }];
    }));
    await Bun.write(join(studio, "gallery.json"), JSON.stringify(Object.fromEntries(gallery)));
    const browser = await openOwnedPreviewBrowser({
      root, enginePath: engine(), url: new URL("es/preview/", server.url).href, profilePrefix: "studio-operations-",
      width: 1280, height: 800, noSandbox: process.platform === "linux",
      startupStderr: "capture", startupError: (error, w, h, diagnostics) => `Operations at ${w}x${h}: ${error} ${diagnostics}`,
      defaultEvaluateTimeoutMs: 20_000, evaluateTimeoutMessage: () => "PDF operations did not settle",
      readyExpression: '!!document.querySelector("#preview-content:not([inert]) .pdf-merge__trigger") && !!document.querySelector("#operationType:enabled")',
    });
    try {
      expect(loads).toBe(0);
      const run = (action: "merge" | "repeat" | "cancel", sample = false) => browser.client.evaluate(`(async () => {
        const action = '${action}';
        const find = selector => document.querySelector(selector);
        const wait = async (probe, label) => {
          const deadline = performance.now() + 12000;
          while (!probe()) {
            if (find('.pdf-merge__error') || performance.now() > deadline)
              throw Error(label + ": " + (find('.pdf-merge__error')?.textContent || find('#status')?.textContent));
            await new Promise(requestAnimationFrame);
          }
        };
        if (!find('#operationType option[value=merge]') || !find('#operationType option[value=repeat]')) throw Error("Incomplete operation catalog");
        const previous = find("#downloadPdf").href;
        if (action !== "cancel") {
          const operation = find("#operationType");
          operation.value = action;
          operation.dispatchEvent(new Event("change", { bubbles: true }));
          await new Promise(requestAnimationFrame);
          if (find(".pdf-merge[open]")) throw Error("Operation selection hijacked the file picker");
        }
        const download = async () => {
          await wait(() => !find(".pdf-merge[open]") && find("#downloadPdf").href !== previous, "Publish result");
          const link = find("#downloadPdf");
          if (!link.href.startsWith("blob:") || !link.getBoundingClientRect().width) throw Error("Missing download");
          const bytes = new Uint8Array(await (await fetch(link.href)).arrayBuffer());
          return btoa(String.fromCharCode(...bytes));
        };
        if (${sample}) {
          await wait(() => find("#tryPdfExample:enabled:not([hidden])")?.getBoundingClientRect().width, "Show examples");
          find("#tryPdfExample").click();
          return download();
        }
        find(".pdf-merge__trigger").click();
        await wait(() => find(".pdf-merge[open]"), 'Open dialog');
        if (action === "merge") {
          const transfer = new DataTransfer();
          for (const [index, raw] of ${JSON.stringify([onePagePdf(360), onePagePdf(540)])}.entries()) {
            const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
            transfer.items.add(new File([bytes], index + ".pdf", { type: "application/pdf" }));
          }
          const picker = find('.pdf-merge input[type=file]');
          picker.files = transfer.files;
          picker.dispatchEvent(new Event('change', { bubbles: true }));
          await wait(() => find('.pdf-merge__row:nth-child(2)'), "Inspect inputs");
        } else {
          find('.pdf-merge__browser button').click();
          await wait(() => find('.pdf-merge__copies input'), "Read displayed PDF");
          const copies = find('.pdf-merge__copies input');
          copies.value = "3";
          copies.dispatchEvent(new Event('input', { bubbles: true }));
          await new Promise(requestAnimationFrame);
        }
        const submit = find('.pdf-merge__footer .primary');
        await wait(() => !submit.disabled, "Enable submission");
        submit.click();
        if (action === "cancel") {
          await wait(() => find('.pdf-merge--busy'), "Start work");
          find(".pdf-merge__footer button").click();
          await new Promise(resolve => setTimeout(resolve, 1200));
          return previous === find("#downloadPdf").href;
        }
        return download();
      })()`);
      for (const action of ["merge", "repeat"] as const) {
        const bytes = Buffer.from(await run(action) as string, "base64");
        const pdf = inspectPreviewPdf(bytes);
        expect(pdf.pages).toBe(action === "merge" ? 2 : 6);
        expect(pdf.boxesMm.map(box => Math.round(box.w * 72 / 25.4))).toEqual(action === "merge" ? [360, 540] : [360, 540, 360, 540, 360, 540]);
      }
      for (const action of ["merge", "repeat"] as const) {
        const pdf = inspectPreviewPdf(Buffer.from(await run(action, true) as string, "base64"));
        expect(pdf.boxesMm.map(box => Math.round(box.w * 72 / 25.4))).toEqual(action === "merge" ? [360, 540] : [360, 360, 360]);
      }
      delay = true;
      expect(await run("cancel")).toBe(true);
      expect(await browser.client.evaluate(`(async () => {
        const sample = document.querySelector("#tryPdfExample");
        const link = document.querySelector("#downloadPdf");
        const previous = link.href;
        sample.click();
        if (!sample.disabled || !sample.hasAttribute("aria-busy")) return false;
        const operation = document.querySelector("#operationType");
        operation.value = "render";
        operation.dispatchEvent(new Event("change", { bubbles: true }));
        await new Promise(resolve => setTimeout(resolve, 1200));
        return sample.hidden && !sample.hasAttribute("aria-busy") && link.href === previous;
      })()`)).toBe(true);
      expect(loads).toBeGreaterThan(0);
      expect(writes).toEqual([]);
    } finally { await browser.close(); }
  } finally {
    server.stop(true);
    await rm(dist, { recursive: true, force: true });
  }
}, 50_000);
