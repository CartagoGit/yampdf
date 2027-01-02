import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import { buildDocs } from "../src/server/build.script.ts";
import { docsBrowser } from "./browser-fixture.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const browserPath = docsBrowser(root);

test("the mobile SDK panel copies only its own highlighted content and restores keyboard focus", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-code-"));
  const base = "/test/site/";
  try {
    await buildDocs(base, output);
    const server = Bun.serve({
      hostname: "127.0.0.1", port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (!path.startsWith(base)) return new Response(null, { status: 404 });
        const file = Bun.file(join(output, path.slice(base.length), path.endsWith("/") ? "index.html" : ""));
        if (!await file.exists()) return new Response(null, { status: 404 });
        if (!path.endsWith("/playground/")) return new Response(file);
        // Release evidence is optional in local builds. Exercise a report through the real template switch.
        const report = '<div data-code-language="json"><pre><code data-playground-report>{"ok":true,"text":"&lt;img&gt;"}</code></pre></div>';
        return new Response((await file.text()).replaceAll(/<div data-playground-record-output[^>]*>/g, "$&" + report),
          { headers: { "content-type": "text/html" } });
      },
    });
    try {
      const browser = await openOwnedPreviewBrowser({
        root, enginePath: browserPath(), url: new URL(base + "es/playground/", server.url).href,
        profilePrefix: "docs-code-", width: 360, height: 800, noSandbox: process.platform === "linux",
        defaultEvaluateTimeoutMs: 8_000, evaluateTimeoutMessage: () => "Code panels did not respond",
        startupStderr: "capture", startupError: (error, w, h, diagnostics) => `Code panel at ${w}x${h}: ${error} ${diagnostics}`,
        readyExpression: '!!document.querySelector("[data-playground-copy]")',
      });
      try {
        // Let the browser render the same documents without running their enhancement scripts.
        expect(await browser.client.evaluate(`(async () => {
          const frame = document.createElement("iframe");
          frame.sandbox = "allow-same-origin";
          frame.style.width = "360px";
          document.body.append(frame);
          const results = [];
          for (const page of ["distribution", "playground"]) {
            await new Promise(resolve => {
              frame.onload = resolve;
              frame.src = "../" + page + "/";
            });
            const blocks = [...frame.contentDocument.querySelectorAll("[data-code-language] > pre")]
              .filter(block => block.clientWidth && block.scrollWidth > block.clientWidth);
            results.push(blocks.length > 0 && blocks.every(block => {
              block.scrollLeft = 100;
              return block.scrollLeft > 0 && frame.contentWindow.getComputedStyle(block).overflowX === "auto";
            }));
          }
          frame.remove();
          return results;
        })()`)).toEqual([true, true]);
        expect(await browser.client.evaluate(`(async () => {
          Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
          let copied = "";
          document.execCommand = cmd => {
            copied = document.activeElement.value;
            return cmd === "copy";
          };
          const setup = document.querySelector("[data-sdk-setup] .code-panel");
          if (setup) {
            // The benchmark reproduction grid aligns its children to the start.
            setup.parentElement.style.cssText = "display:grid;justify-items:start;";
            if (setup.clientWidth < setup.parentElement.clientWidth - 2) return "collapsed command";
          }
          const panels = [...document.querySelectorAll(".code-panel")];
          for (const panel of panels) {
            const buttons = panel.querySelectorAll("button");
            if (buttons.length !== 2) return "control count";
            const button = buttons[0];
            const code = panel.querySelector("code");
            const block = panel.getBoundingClientRect();
            const action = button.getBoundingClientRect();
            if (block.right - action.right > 18 || action.top - block.top > 18 || action.right > innerWidth) return "alignment";
            button.focus();
            button.click();
            await Promise.resolve();
            if (document.activeElement !== button || !copied || copied !== code.textContent) return "clipboard";
            const expand = panel.querySelector('[data-code-action="expand"]');
            expand.focus();
            expand.click();
            const dialog = document.querySelector("dialog.code-focus[open]");
            if (!dialog || dialog.querySelector('code').textContent !== copied || dialog.scrollWidth > dialog.clientWidth) return "mobile focus";
            dialog.querySelector('[data-code-action="restore"]').click();
            if (dialog.open || document.activeElement !== expand) return "restore";
          }
          const report = document.querySelector("[data-playground-report]");
          return [panels.length >= 2, !!report.querySelector(".tk-kw"), report.textContent, document.documentElement.scrollWidth <= innerWidth];
        })()`)).toEqual([true, true, JSON.stringify({ ok: true, text: "<img>" }, null, 2), true]);
      } finally {
        await browser.close();
      }
    } finally {
      server.stop(true);
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
}, 30_000);
