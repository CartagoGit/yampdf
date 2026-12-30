import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { StudioView } from "../../benchmarks/src/components/studio-view.component.tsx";
import { jsonPanelLabels } from "../../../libs/app-shell/json-panel.ui.ts";
import { PREVIEW_LINK_LOCALES, PREVIEW_LINK_THEMES } from "../../../libs/capabilities/preview-link-preferences.constant.ts";
import type { StudioData } from "../../benchmarks/src/data/studio.model.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import { buildDocs } from "../src/server/build.script.ts";
import { docsBrowser } from "./browser-fixture.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const browserPath = docsBrowser(root);
const base = "/test/site/";
const evidence = base + "assets/benchmarks/evidence/";
const participant = {
  library: "YamPdf", version: "0.1.0", runtime: "Node", engine: null, source: "public-release",
  observations: [{ pair: 1, wallMs: 42, cpuMs: 20, peakProcessTreeBytes: 1024, scratchBytes: 0, outputBytes: 2048 }],
};
const generatedAt = "2026-12-14T12:00:00.000Z";
const fixture: StudioData = {
  status: "verified", generatedAt, latestAttempt: null,
  comparisons: [{
    key: "sha256:" + "a".repeat(64), comparisonSetKey: null, createdAt: generatedAt, workloadId: "render-invoice",
    language: "javascript", environment: "local", platform: "linux", cpu: "Synthetic", profileTitle: "smoke",
    sourceCount: 1, oracles: [], limitations: [], visuals: [], current: true, status: "comparable",
    left: participant, right: { ...participant, library: "pdf-lib", source: "public-registry" },
    summaryPath: "runs/one/summary.json", manifestPath: "manifest.json",
  }],
};
const files = [
  { path: "runs/one/summary.json", value: { observations: participant.observations } },
  { path: "manifest.json", value: { title: "<img src=x onerror=alert(1)>", counts: [42, true, null] } },
];

test("the two benchmark evidence links open highlighted JSON and retain original downloads", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-json-"));
  try {
    await buildDocs(base, output);
    const studio = render(h(StudioView, { locale: "es", assetBase: evidence, data: fixture }));
    let releaseHydration!: () => void;
    const hydration = new Promise<void>(resolve => { releaseHydration = resolve; });
    let unavailable = false;
    const server = Bun.serve({
      hostname: "127.0.0.1", port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (!path.startsWith(base)) return new Response(null, { status: 404 });
        if (path === base + "assets/benchmarks/data.json") {
          await hydration;
          return Response.json(fixture);
        }
        const item = files.find(item => path === evidence + item.path);
        if (item) return unavailable ? new Response(null, { status: 503 }) : Response.json(item.value);
        const file = Bun.file(join(output, path.slice(base.length), path.endsWith("/") ? "index.html" : ""));
        if (path === base + "es/benchmarks/") {
          const html = (await file.text()).replace(/(<div id="benchmark-studio"[^>]*>)[\s\S]*?(<\/div><script src="[^"]+studio.ui.js")/,
            (_, start, end) => start + studio + end);
          return new Response(html, { headers: { "content-type": "text/html" } });
        }
        return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
      },
    });
    try {
      const browser = await openOwnedPreviewBrowser({
        root, enginePath: browserPath(), url: new URL(base + "es/benchmarks/", server.url).href,
        profilePrefix: "docs-json-", width: 390, height: 844, noSandbox: process.platform === "linux",
        defaultEvaluateTimeoutMs: 8_000, evaluateTimeoutMessage: () => "JSON panel did not respond",
        startupStderr: "capture", startupError: (error, w, h, diagnostics) => `JSON panel at ${w}x${h}: ${error} ${diagnostics}`,
        readyExpression: 'document.readyState === "complete" && !!document.querySelector(".bench-studio__reproduction code")',
      });
      try {
        const client = browser.client;
        // Release the fetch only after all deferred modules have seen the populated server markup.
        releaseHydration();
        await client.evaluate(`(async () => {
          while (!document.querySelector("#benchmark-studio[data-ready]")) await new Promise(resolve => setTimeout(resolve, 20));
        })()`);
        const press = async (key: string, windowsVirtualKeyCode: number) => {
          for (const type of ["keyDown", "keyUp"]) await client.send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode });
        };
        const anchors = 'document.querySelectorAll(".bench-studio__downloads a[data-json-action]")';
        expect(await client.evaluate(`Array.from(${anchors}, a => a.textContent)`)).toEqual(["Resumen de ejecución", "Manifiesto de evidencia"]);
        await client.evaluate(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
          writeText: async text => { window.copied = text; }
        } })`);
        expect(await client.evaluate(`(() => {
          const command = document.querySelector(".bench-studio__reproduction");
          const copy = command.querySelectorAll("button.code-panel__copy");
          const expand = command.querySelectorAll("button[data-code-action=expand]");
          copy[0]?.click();
          expand[0]?.click();
          const modal = document.querySelector("dialog.code-focus:modal");
          return [copy.length, expand.length, !!command.querySelector(".tk-pn"), window.copied,
            modal?.querySelector("code")?.textContent, !!modal?.querySelector(".tk-pn")];
        })()`)).toEqual([1, 1, true, "bun run benchmarks -- --check", "bun run benchmarks -- --check", true]);
        await press("Escape", 27);
        expect(await client.evaluate(`(async () => {
          while (document.querySelector("dialog.code-focus")) await new Promise(requestAnimationFrame);
          return document.activeElement.matches(".bench-studio__reproduction [data-code-action=expand]");
        })()`)).toBe(true);
        for (const [index, theme] of PREVIEW_LINK_THEMES.entries()) {
          const locale = PREVIEW_LINK_LOCALES[index % PREVIEW_LINK_LOCALES.length]!;
          const labels = jsonPanelLabels[locale];
          const target = index % files.length;
          const file = files[target]!;
          if (index === 2) await client.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
          await client.evaluate(`(() => {
            document.documentElement.lang = "${locale}";
            document.documentElement.dataset.theme = "${theme}";
            const link = ${anchors}[${target}];
            link.focus();
            if (${target}) link.click();
          })()`);
          if (!target) await press("Enter", 13);
          const result = await client.evaluate(`(async () => {
            const panel = document.querySelector(".json-panel[open]");
            while (panel.querySelector("pre").hidden) await new Promise(resolve => setTimeout(resolve, 20));
            const copy = panel.querySelector(".json-panel__copy");
            if (${index} === 1) {
              Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
              document.execCommand = cmd => {
                window.copied = document.activeElement.value;
                return cmd === "copy" && document.activeElement.matches("textarea");
              };
            }
            window.copied = null;
            copy.click();
            await new Promise(resolve => setTimeout(resolve, 0));
            const code = panel.querySelector("code");
            const rect = panel.getBoundingClientRect();
            const download = panel.querySelector("a[download]");
            return {
              open: panel.matches(":modal"), focused: panel.contains(document.activeElement),
              fits: rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
              highlighted: Boolean(code.querySelector(".tk-st") && code.querySelector(".tk-nm") && !code.querySelector("img")),
              text: code.textContent, copied: window.copied, status: panel.querySelector("[role=status]").textContent,
              download: download.pathname, label: download.textContent, animation: getComputedStyle(panel).animationName,
              copyAboveCode: copy.getBoundingClientRect().bottom < code.getBoundingClientRect().top,
            };
          })()`);
          const text = JSON.stringify(file.value, null, 2);
          expect(result).toEqual({ open: true, focused: true, fits: true, highlighted: true, text, copied: text,
            status: labels.copied, download: evidence + file.path, label: labels.download, animation: index < 2 ? "rise" : "none", copyAboveCode: true });
          if (!target) await press("Escape", 27);
          else await client.evaluate('document.querySelector(".json-panel[open] .json-panel__close").click()');
          expect(await client.evaluate(`!document.querySelector(".json-panel[open]") && document.activeElement === ${anchors}[${target}]`)).toBe(true);
        }
        // Observe native activation without letting the browser navigate or download.
        expect(await client.evaluate(`(() => {
          const untouched = [];
          function check(link, ctrlKey = false) {
            document.addEventListener("click", event => {
              untouched.push(!event.defaultPrevented);
              event.preventDefault();
            }, { once: true });
            link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey }));
          }
          check(${anchors}[0], true);
          const other = document.createElement("a");
          other.href = "${base}app-versions.json";
          document.querySelector("#benchmark-studio").append(other);
          check(other);
          other.href = "https://example.invalid/manifest.json";
          document.querySelector(".bench-studio__downloads").append(other);
          check(other);
          other.remove();
          return untouched;
        })()`)).toEqual([true, true, true]);
        unavailable = true;
        expect(await client.evaluate(`(async () => {
          document.documentElement.lang = "es";
          const link = ${anchors}[0];
          link.click();
          const panel = document.querySelector(".json-panel[open]");
          const status = panel.querySelector("[role=status]");
          while (status.textContent === "${jsonPanelLabels.es.loading}") await new Promise(resolve => setTimeout(resolve, 20));
          return [status.textContent, panel.querySelector("a").href === link.href, panel.querySelector(".json-panel__copy").disabled];
        })()`)).toEqual([jsonPanelLabels.es.unavailable, true, true]);
      } finally {
        await browser.close();
      }
    } finally {
      releaseHydration();
      await server.stop(true);
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
}, 90_000);
