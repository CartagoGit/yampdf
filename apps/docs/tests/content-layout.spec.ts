import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import { buildDocs } from "../src/server/build.script.ts";
import { docsBrowser } from "./browser-fixture.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const engine = docsBrowser(root);

test("switching apps keeps title baselines and content gutters aligned", async () => {
  const dist = await mkdtemp(join(tmpdir(), "yampdf-content-layout-"));
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (path === "/test-host") return new Response("<!doctype html><body></body>", { headers: { "content-type": "text/html" } });
      const file = Bun.file(join(dist, path, path.endsWith("/") ? "index.html" : ""));
      return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
    },
  });
  try {
    await buildDocs("/", dist, { nativeGallery: false });
    const browser = await openOwnedPreviewBrowser({
      root, enginePath: engine(), url: new URL("test-host", server.url).href, profilePrefix: "content-layout-",
      width: 1440, height: 900, noSandbox: process.platform === "linux",
      startupStderr: "capture", startupError: (error, w, h, diagnostics) => `Layout at ${w}x${h}: ${error} ${diagnostics}`,
      defaultEvaluateTimeoutMs: 30_000, evaluateTimeoutMessage: () => "Layout measurements did not settle",
      readyExpression: "location.protocol === 'http:' && document.readyState === 'complete'",
    });
    try {
      for (const locale of ["es", "en", "fr", "pt"]) {
        const { measurements, headers, overlaps } = await browser.client.evaluate(`(async () => {
          const results = [];
          const headers = [];
          const overlaps = [];
          const locale = ${JSON.stringify(locale)};
          for (const [page, region] of Object.entries({
            home: null, preview: null, downloads: ".downloads__charts, .downloads__package-overview", distribution: ".install > h2",
            playground: ".playground__controls", benchmarks: ".bench-studio__selection, .bench-studio__empty"
          })) {
            const frame = document.createElement('iframe');
            frame.height = "850";
            frame.width = "390";
            const loaded = new Promise(resolve => { frame.onload = () => resolve(); });
            frame.src = (locale === "en" ? "/" : "/" + locale + "/") + (page === "home" ? "" : page + "/");
            document.body.append(frame);
            await loaded;
            const doc = frame.contentDocument;
            if (page === "preview") {
              const deadline = performance.now() + 10000;
              while (!doc.querySelector("#preview-content:not([inert]) #openLocalPdf + #render")) {
                if (performance.now() > deadline) throw new Error("Preview did not mount its print control for " + locale);
                await new Promise(requestAnimationFrame);
              }
            }
            await doc.fonts.ready;
            await Promise.allSettled(doc.getAnimations().filter(animation =>
              animation.effect.getComputedTiming().iterations !== Infinity).map(animation => animation.finished));
            const mobile = [700, 560, 430, 393, 390, 320];
            for (const width of region ? [1920, 1440, 1280, 1024, 768, 760, ...mobile] : mobile) {
              frame.width = String(width);
              await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
              if (width <= 700) {
                const rect = selector => doc.querySelector(".site-header " + selector).getBoundingClientRect();
                const name = rect(".brand-wordmark");
                const label = rect(".brand-mode");
                const menu = rect(".site-menu");
                headers.push({ locale, page, width, positions: [name.left, name.top, label.left, label.top, menu.left, menu.top],
                  stacked: label.top >= name.bottom && label.left === name.left && label.right < menu.left });
              }
              if (page === "preview" && width <= 700) {
                const jump = doc.querySelector(".result-panel-head .workspace-jump").getBoundingClientRect();
                const open = doc.querySelector("#openLocalPdf");
                const action = doc.querySelector("#openLocalPdf + #render");
                const print = action.getBoundingClientRect();
                const start = open.getBoundingClientRect();
                if (start.top !== print.top || start.height !== print.height || start.right > print.left ||
                    open.textContent.trim() || [open, action].some(el => !el.getAttribute("aria-label") || !el.querySelector("svg"))) {
                  overlaps.push({ width, start: start.toJSON(), print: print.toJSON() });
                }
                const value = doc.querySelector(".template-selector-field .dd-value");
                if (!print.width || !jump.width || (jump.right > print.left && jump.bottom > print.top)
                  || !value || value.scrollWidth > value.clientWidth) overlaps.push({
                    width, jump: jump.toJSON(), print: print.toJSON(), label: [value?.scrollWidth, value?.clientWidth],
                  });
              }
              if (!region) continue;
              const { x, y } = doc.querySelector("main h1").getBoundingClientRect();
              const panel = doc.querySelector(region).getBoundingClientRect();
              const title = frame.contentWindow.getComputedStyle(doc.querySelector("main h1"));
              results.push({ locale, page, width, x, y, font: title.fontSize, left: panel.left, right: panel.right, top: panel.top,
                overflow: doc.documentElement.scrollWidth - doc.documentElement.clientWidth });
            }
            frame.remove();
          }
          return { measurements: results, headers, overlaps };
        })()`) as {
          overlaps: unknown[];
          headers: Array<{ page: string; width: number; positions: number[]; stacked: boolean }>;
          measurements: Array<{ page: string; width: number; x: number; y: number; font: string; left: number; right: number; top: number; overflow: number }>;
        };
        expect(overlaps, locale).toEqual([]);
        for (const header of headers) {
          const reference = headers.find(item => item.width === header.width && item.page === "home")!;
          expect(header, JSON.stringify(header)).toEqual({ ...header, positions: reference.positions, stacked: true });
        }
        for (const item of measurements) {
          const reference = measurements.find(({ page, width }) => page === "downloads" && width === item.width)!;
          expect({ page: item.page, width: item.width, x: item.x, y: item.y, font: item.font, overflow: item.overflow })
            .toEqual({ page: item.page, width: item.width, x: reference.x, y: reference.y, font: reference.font, overflow: 0 });
          expect([item.page, item.left, item.right]).toEqual([item.page, reference.left, reference.right]);
          // Tools stack below the lead on narrow screens. Text can wrap there.
          if (item.width > 850) expect([locale, item.page, item.width, item.top]).toEqual([locale, item.page, item.width, reference.top]);
        }
      }
    } finally { await browser.close(); }
  } finally {
    server.stop(true);
    await rm(dist, { recursive: true, force: true });
  }
}, 90_000);
