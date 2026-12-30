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
      if (path === "/") return new Response("<!doctype html><body></body>", { headers: { "content-type": "text/html" } });
      const file = Bun.file(join(dist, path, path.endsWith("/") ? "index.html" : ""));
      return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
    },
  });
  try {
    await buildDocs("/", dist);
    const browser = await openOwnedPreviewBrowser({
      root, enginePath: engine(), url: server.url.href, profilePrefix: "content-layout-",
      width: 1440, height: 900, noSandbox: process.platform === "linux",
      startupStderr: "capture", startupError: (error, w, h, diagnostics) => `Layout at ${w}x${h}: ${error} ${diagnostics}`,
      defaultEvaluateTimeoutMs: 30_000, evaluateTimeoutMessage: () => "Layout measurements did not settle",
      readyExpression: "location.protocol === 'http:' && document.readyState === 'complete'",
    });
    try {
      const measurements = await browser.client.evaluate(`(async () => {
        const results = [];
        for (const locale of ["es", "en", "fr", "pt"]) for (const [page, region] of Object.entries({
          downloads: ".downloads__disclosure", distribution: ".install > h2",
          playground: ".playground__controls", benchmarks: ".bench-studio__selection, .bench-studio__empty"
        })) {
          const frame = document.createElement('iframe');
          frame.height = "850";
          const loaded = new Promise(resolve => { frame.onload = () => resolve(); });
          frame.src = (locale === "en" ? "/" : "/" + locale + "/") + page + "/";
          document.body.append(frame);
          await loaded;
          const doc = frame.contentDocument;
          await doc.fonts.ready;
          await Promise.allSettled(doc.getAnimations().filter(animation =>
            animation.effect.getComputedTiming().iterations !== Infinity).map(animation => animation.finished));
          for (const width of [1920, 1440, 1280, 1024, 768, 390, 320]) {
            frame.width = String(width);
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const { x, y } = doc.querySelector("main h1").getBoundingClientRect();
            const panel = doc.querySelector(region).getBoundingClientRect();
            const title = frame.contentWindow.getComputedStyle(doc.querySelector("main h1"));
            results.push({ locale, page, width, x, y, font: title.fontSize, left: panel.left, right: panel.right, top: panel.top,
              overflow: doc.documentElement.scrollWidth - doc.documentElement.clientWidth });
          }
          frame.remove();
        }
        return results;
      })()`) as Array<{locale: string; page: string; width: number; x: number; y: number; font: string; left: number; right: number; top: number; overflow: number}>;
      for (const item of measurements) {
        const reference = measurements.find(({ locale, page, width }) => locale === item.locale && page === "downloads" && width === item.width)!;
        expect({ page: item.page, width: item.width, x: item.x, y: item.y, font: item.font, overflow: item.overflow })
          .toEqual({ page: item.page, width: item.width, x: reference.x, y: reference.y, font: reference.font, overflow: 0 });
        expect([item.page, item.left, item.right]).toEqual([item.page, reference.left, reference.right]);
        // Tools stack below the lead on narrow screens. Text can wrap there.
        if (item.width > 850) expect([item.locale, item.page, item.width, item.top]).toEqual([item.locale, item.page, item.width, reference.top]);
      }
    } finally { await browser.close(); }
  } finally {
    server.stop(true);
    await rm(dist, { recursive: true, force: true });
  }
}, 90_000);
