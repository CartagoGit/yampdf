import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildDocs } from "../src/server/build.script.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import { docsBrowser } from "./browser-fixture.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const engine = docsBrowser(root);

test("hosted Preview never flashes temporary controls before the gallery or draft is ready", async () => {
  const dist = await mkdtemp(join(tmpdir(), "yampdf-studio-startup-"));
  const requested = Promise.withResolvers<void>();
  const catalog = Promise.withResolvers<void>();
  const gallery = Promise.withResolvers<void>();
  let offline = false;
  const mergeRequests: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (path.includes("/pdf-merge.component-")) mergeRequests.push(path);
      if (path.endsWith("/capabilities.json")) {
        if (offline) return new Response(null, { status: 503 });
        requested.resolve();
        await catalog.promise;
      }
      if (path.endsWith("/gallery.json")) {
        await gallery.promise;
        return new Response(null, { status: 404 });
      }
      const file = Bun.file(join(dist, path, path.endsWith("/") ? "index.html" : ""));
      return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
    },
  });
  try {
    await buildDocs("/", dist);
    const options: Parameters<typeof openOwnedPreviewBrowser>[0] = {
      root, enginePath: engine(), url: new URL("/es/preview/?template=invoice", server.url).href,
      width: 1280, height: 720, noSandbox: process.platform === "linux", profilePrefix: "studio-startup-",
      startupStderr: "capture", startupError: (error, w, h, diagnostics) => `Studio at ${w}x${h}: ${error} ${diagnostics}`,
      defaultEvaluateTimeoutMs: 12_000, evaluateTimeoutMessage: () => "Studio startup did not settle",
      readyExpression: '!!document.querySelector("#preview-content")',
    };
    const browser = await openOwnedPreviewBrowser(options);
    try {
      const snapshot = (ready: string) => browser.client.evaluate(`(async () => {
        const visible = selector => document.querySelector(selector)?.checkVisibility({ visibilityProperty: true }) ?? false;
        const deadline = performance.now() + 8000;
        while (!(${ready})) {
          if (performance.now() > deadline) throw Error("Studio did not reach " + ${JSON.stringify(ready)});
          await new Promise(requestAnimationFrame);
        }
        await new Promise(requestAnimationFrame);
        return {
          mounted: !!document.querySelector("#render"), action: visible("#render"), rawSelect: visible("#examples"),
          editor: visible("#editorTabHtml"), draft: visible(".studio-output")
        };
      })()`);
      await requested.promise;
      const initializing = await snapshot('visible("#editorTabHtml")');
      const loading = await snapshot('document.querySelector("#examples")?.value === "invoice" && !document.querySelector("#preview-content").inert');
      expect(await browser.client.evaluate(`["sdkLang", "summaryLanguage"].every(id => document.getElementById(id).disabled)`)).toBe(true);
      catalog.resolve();
      gallery.resolve();
      const draft = await snapshot('visible(".studio-output") && !document.querySelector("#render").disabled && !document.querySelector("#sdkLang").disabled');
      const pickerOpens = await browser.client.evaluate(`(() => {
        let opened = false;
        document.querySelector("#localPdfFile").addEventListener("click", event => {
          event.preventDefault();
          opened = true;
        }, { once: true });
        document.querySelector("#openLocalPdf").click();
        return opened;
      })()`);
      expect(await browser.client.evaluate(`["sdkLang", "summaryLanguage"].every(id => !document.getElementById(id).disabled)`)).toBe(true);
      expect(mergeRequests).toEqual([]);
      expect(pickerOpens).toBe(true);
      expect(initializing).toEqual({ mounted: true, action: false, rawSelect: false, editor: true, draft: false });
      expect(loading).toEqual({ mounted: true, action: false, rawSelect: false, editor: true, draft: false });
      expect(draft).toEqual({ mounted: true, action: true, rawSelect: false, editor: true, draft: true });
    } finally { await browser.close(); }
    offline = true;
    const fallback = await openOwnedPreviewBrowser({
      ...options,
      width: 390, height: 844,
      readyExpression: 'document.querySelector("#examples")?.value === "invoice" && document.querySelector(".studio-output")?.checkVisibility({ visibilityProperty: true }) && !document.querySelector("#preview-content").inert',
    });
    try {
      expect(await fallback.client.evaluate(`["sdkLang", "summaryLanguage"].every(id => document.getElementById(id).disabled)
        && !document.getElementById("openLocalPdf").disabled && !document.getElementById("html").disabled`)).toBe(true);
    } finally { await fallback.close(); }
  } finally {
    catalog.resolve();
    gallery.resolve();
    server.stop(true);
    await rm(dist, { recursive: true, force: true });
  }
}, 60_000);
