import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildDocs } from "../src/server/build.script.ts";
import { buildStudioPdfs } from "../src/server/studio-pdf.service.ts";
import { BUILTIN_TEMPLATE_EXAMPLES } from "../../preview/src/client/template-gallery.registry.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import { docsBrowser } from "./browser-fixture.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const engine = docsBrowser(root);
const templates = ["certificate", "event-ticket", "invoice"];

test("fresh gallery selections stay clean and show their fitted PDF on the first visible frame", async () => {
  const dist = await mkdtemp(join(tmpdir(), "yampdf-gallery-selection-"));
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      // Keep at least one browser paint between selection and original delivery.
      if (path.endsWith(".pdf")) await Bun.sleep(100);
      const file = Bun.file(join(dist, path, path.endsWith("/") ? "index.html" : ""));
      return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
    },
  });
  try {
    await buildDocs("/", dist);
    await buildStudioPdfs(join(dist, "assets/studio"), BUILTIN_TEMPLATE_EXAMPLES.filter(entry => templates.includes(entry.id)));
    for (const [width, height] of [[390, 844], [1280, 720], [1440, 900]] as const) {
      const browser = await openOwnedPreviewBrowser({
        root, enginePath: engine(), url: new URL("/preview/?template=certificate", server.url).href,
        width, height, noSandbox: process.platform === "linux", profilePrefix: "gallery-selection-",
        startupStderr: "capture", startupError: (error, w, h, diagnostics) => `Gallery at ${w}x${h}: ${error} ${diagnostics}`,
        defaultEvaluateTimeoutMs: 15_000, evaluateTimeoutMessage: () => "Gallery selection did not settle",
        readyExpression: '!!document.querySelector("#pages canvas") && !document.documentElement.hasAttribute("data-gallery-loading")',
      });
      try {
        for (const id of ["event-ticket", "invoice", "certificate"]) {
          const result = await browser.client.evaluate(`(async () => {
            const select = document.querySelector("#examples");
            const viewer = document.querySelector("#viewer");
            const pages = document.querySelector("#pages");
            const frame = document.querySelector(".studio-output");
            const before = pages.dataset.pdfPublicationId;
            select.value = ${JSON.stringify(id)};
            select.dispatchEvent(new Event("change", { bubbles: true }));
            let flashed = false;
            let firstPaint;
            let centered = true;
            const deadline = performance.now() + 12000;
            while (performance.now() < deadline) {
              await new Promise(requestAnimationFrame);
              flashed ||= frame.checkVisibility({ visibilityProperty: true });
              const sheet = pages.querySelector("canvas");
              if (!sheet || !sheet.checkVisibility({ visibilityProperty: true }) ||
                  !pages.dataset.pdfPublicationId?.startsWith("gallery:") || before === pages.dataset.pdfPublicationId) continue;
              const page = sheet.getBoundingClientRect();
              const bounds = viewer.getBoundingClientRect();
              firstPaint ??= performance.now();
              const center = bounds.left + viewer.clientLeft + viewer.clientWidth / 2;
              centered &&= Math.abs(page.left + page.width / 2 - center) <= 1;
              if (performance.now() - firstPaint < 250) continue;
              return {
                flashed, centered, clean: document.querySelector("#templateDirtyBadge").hidden,
                fits: page.width > 0 && page.height > 0 && page.left >= bounds.left - 1 &&
                  page.top >= bounds.top - 1 && page.right <= bounds.right + 1 && page.bottom <= bounds.bottom + 1,
                selected: select.value,
              };
            }
            throw Error("No gallery publication for " + select.value + " at " + innerWidth);
          })()`);
          expect(result, `${id} at ${width}x${height}`).toEqual({ flashed: false, centered: true, clean: true, fits: true, selected: id });
        }
        // Template resets must not pin the editable paper to the iframe's left edge.
        const draft = await browser.client.evaluate(`(async () => {
          const css = document.querySelector("#css");
          const original = css.value;
          css.value = "html, body { margin: 0 }";
          css.dispatchEvent(new Event("input", { bubbles: true }));
          const frame = document.querySelector(".studio-output");
          const deadline = performance.now() + 4000;
          let centered = true;
          while (performance.now() < deadline) {
            await new Promise(requestAnimationFrame);
            if (!frame.checkVisibility({ visibilityProperty: true })) continue;
            const doc = frame.contentDocument;
            const paper = doc.body.getBoundingClientRect();
            centered &&= Math.abs(paper.left + paper.width / 2 - doc.documentElement.clientWidth / 2) <= 1;
            if (doc.querySelector("#browser-preview-user-style").textContent === css.value) {
              css.value = original;
              css.dispatchEvent(new Event("input", { bubbles: true }));
              return centered;
            }
          }
          throw Error("Editable paper did not appear");
        })()`);
        expect(draft, `Draft alignment at ${width}x${height}`).toBe(true);
        if (width === 1440) {
          const clean = await browser.client.evaluate(`(async () => {
            const select = document.querySelector("#examples");
            const ids = [...select.options].map(option => option.value).filter(Boolean);
            const modified = [];
            for (const id of ids) {
              select.value = id;
              select.dispatchEvent(new Event("change", { bubbles: true }));
              const deadline = performance.now() + 4000;
              while (new URL(location.href).searchParams.get("template") !== id) {
                if (performance.now() > deadline) throw Error("Template selection timed out: " + id);
                await new Promise(requestAnimationFrame);
              }
              await new Promise(requestAnimationFrame);
              if (!document.querySelector("#templateDirtyBadge").hidden) modified.push(id);
            }
            return { count: ids.length, modified };
          })()`, 40_000);
          expect(clean).toEqual({ count: BUILTIN_TEMPLATE_EXAMPLES.length, modified: [] });
        }
      } finally { await browser.close(); }
    }
  } finally {
    server.stop(true);
    await rm(dist, { recursive: true, force: true });
  }
}, 120_000);
