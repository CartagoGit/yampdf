import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ensureTestChrome } from "../../../libs/native/chrome-toolchain.helper.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import type { StudioData } from "../../benchmarks/src/data/studio.model.ts";
import { buildDocs } from "../src/server/build.script.ts";

const root = resolve(import.meta.dir, "../../..");
const base = "/yampdf/";

test("Benchmarks shares the Docs localization and consumes verified static evidence", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-benchmarks-docs-"));
  try {
    await buildDocs(base, output);
    const data = await Bun.file(join(output, "assets/benchmarks/data.json")).json() as StudioData;
    for (const [route, localizedAlternate] of [["benchmarks/", "es/benchmarks/"], ["es/benchmarks/", "benchmarks/"]] as const) {
      const page = await Bun.file(join(output, route, "index.html")).text();
      expect(page).toContain(`href="${base + route}" aria-current="page"`);
      expect(page).toContain(`href="${base + localizedAlternate}" hreflang=`);
      expect(page).toContain(`data-source="${base}assets/benchmarks/data.json"`);
      expect(page).toContain(`src="${base}assets/benchmarks/studio.ui.js"`);
      expect(page).not.toContain("http://127.0.0.1:4780/");
    }
    if (data.status === "missing") return;
    if (data.comparisons.length === 0) throw new Error("Verified Studio data contains no comparisons.");
    const comparison = data.comparisons.find(({ current }) => current) ?? data.comparisons[0]!;
    expect(await Bun.file(join(output, "assets/benchmarks/evidence", comparison.summaryPath)).exists()).toBe(true);
    for (const pair of comparison.visuals) {
      expect(await Bun.file(join(output, "assets/benchmarks/evidence", pair.left)).exists()).toBe(true);
      expect(await Bun.file(join(output, "assets/benchmarks/evidence", pair.right)).exists()).toBe(true);
    }
    const server = Bun.serve({
      hostname: "127.0.0.1", port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (!path.startsWith(base)) return new Response(null, { status: 404 });
        const relative = path.slice(base.length);
        const file = Bun.file(join(output, relative, path.endsWith("/") ? "index.html" : ""));
        return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
      },
    });
    try {
      const enginePath = ensureTestChrome(root);
      for (const { width, route, locale } of [
        { width: 1440, route: "benchmarks/", locale: "en" },
        { width: 390, route: "es/benchmarks/", locale: "es" },
      ]) {
        const browser = await openOwnedPreviewBrowser({
          root, enginePath, url: new URL(base + route, server.url).href, profilePrefix: "docs-benchmarks-",
          width, height: 900, noSandbox: process.platform === "linux", defaultEvaluateTimeoutMs: 5_000,
          evaluateTimeoutMessage: (_expression, milliseconds) => `Benchmarks evaluation timed out after ${milliseconds} ms`,
          startupStderr: "capture",
          startupError: (error, w, h, diagnostics) => `Benchmarks failed at ${w}x${h}: ${error}\n${diagnostics}`,
          readyExpression: 'document.querySelector("#benchmark-studio")?.dataset.ready === "true"',
        });
        try {
          expect(await browser.client.evaluate(`(() => ({
            locale: document.documentElement.lang,
            language: document.querySelector('#bench-language').value,
            workload: document.querySelector('#bench-workload').value,
            fitsViewport: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          }))()`)).toEqual({ locale, language: comparison.language, workload: comparison.workloadId, fitsViewport: true });
          await browser.client.evaluate("document.querySelector('#bench-language').focus()");
          await browser.client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
          await browser.client.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
          expect(await browser.client.evaluate("document.activeElement?.id")).toBe("bench-alternative");
          if (comparison.visuals.length) {
            expect(await browser.client.evaluate(`[...document.querySelectorAll('[data-testid=bench-studio-visuals] img')].map(img => img.loading)`))
              .toEqual(["lazy", "lazy"]);
            const first = comparison.visuals[0]!;
            if (first.overlay) {
              const toggle = `document.querySelector('[data-testid=bench-studio-visual-overlay-toggle]')`;
              const overlay = `document.querySelector('.bench-studio__visual-pair--overlay') !== null`;
              await browser.client.evaluate(`${toggle}.click()`);
              expect(await browser.client.evaluate(overlay)).toBe(true);
              await browser.client.evaluate(`${toggle}.click()`);
              expect(await browser.client.evaluate(overlay)).toBe(false);
            }
            const next = comparison.visuals[1];
            if (next) {
              const visibleImages = await browser.client.evaluate(`(async () => {
                const select = document.querySelector('[data-testid=bench-studio-page-selector]');
                select.value = ${JSON.stringify(String(next.page))};
                select.dispatchEvent(new Event('change', { bubbles: true }));
                await new Promise(requestAnimationFrame);
                return [...document.querySelectorAll('[data-testid=bench-studio-visuals] img')].map(img => img.getAttribute('src'));
              })()`);
              expect(visibleImages).toEqual([next.left, next.right].map((path) => `${base}assets/benchmarks/evidence/${path}`));
            }
          }
        } finally {
          await browser.close();
        }
      }
    } finally {
      server.stop(true);
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
}, 30_000);
