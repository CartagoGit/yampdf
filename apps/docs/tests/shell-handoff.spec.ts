import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { docsBrowser } from "./browser-fixture.helper.ts";
import { PreviewCdpClient, openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import { findDevToolsPages } from "../../preview/tests/devtools-target.helper.ts";
import { createPreviewServer } from "../../preview/src/server/preview.script.ts";
import { buildDocs } from "../src/server/build.script.ts";

const root = resolve(import.meta.dir, "../../..");
const browserPath = docsBrowser(root);
const docsBase = "/yampdf/";
const previewPort = 4780;
let previewServer: Awaited<ReturnType<typeof createPreviewServer>>;

// The first local Preview startup may also need to compile the native worker.
beforeAll(async () => {
  previewServer = await createPreviewServer({ port: previewPort });
}, 330_000);
afterAll(() => previewServer?.stop());

async function waitFor<T>(read: () => Promise<T | null>, timeoutMs: number, message: string): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await read();
    if (value !== null) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(message);
}

test("an explicit Docs browser handoff opens Preview with the selected app state", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-docs-handoff-"));
  let docsServer: ReturnType<typeof Bun.serve> | undefined;
  let browser: Awaited<ReturnType<typeof openOwnedPreviewBrowser>> | undefined;
  let previewClient: PreviewCdpClient | undefined;
  try {
    await buildDocs(docsBase, output, { localStudio: true });
    docsServer = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (!path.startsWith(docsBase)) return new Response(null, { status: 404 });
        const relativePath = path.slice(docsBase.length);
        const file = Bun.file(join(output, relativePath, path.endsWith("/") ? "index.html" : ""));
        return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
      },
    });
    const enginePath = browserPath();
    browser = await openOwnedPreviewBrowser({
      root,
      enginePath,
      url: new URL(`${docsBase}es/playground/`, docsServer.url).href,
      profilePrefix: "docs-handoff-",
      width: 1440,
      height: 900,
      noSandbox: process.platform === "linux",
      defaultEvaluateTimeoutMs: 5_000,
      evaluateTimeoutMessage: (_expression, milliseconds) => `Docs handoff evaluation timed out after ${milliseconds} ms`,
      startupStderr: "capture",
      startupError: (error, width, height, diagnostics) => `Docs handoff browser failed at ${width}x${height}: ${error}\n${diagnostics}`,
      readyExpression: 'document.querySelector("[data-playground-preview]") !== null',
    });

    await browser.client.evaluate(`(() => {
      const choose = (selector, value) => {
        const control = document.querySelector(selector);
        control.value = value;
        control.dispatchEvent(new Event('change', { bubbles: true }));
      };
      choose('[data-playground-operation]', 'merge');
      choose('[data-playground-language]', 'go');
      choose('[data-playground-example]', 'merge-documents');
      const theme = document.querySelector('#theme');
      theme.value = 'forest';
      theme.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    const selectedHref = await browser.client.evaluate(`(() => {
      const link = document.querySelector('[data-playground-preview]');
      const url = new URL(link.href);
      return {
        href: link.href,
        locale: document.documentElement.lang,
        theme: document.documentElement.dataset.theme,
        operation: url.searchParams.get('operation'),
        language: url.searchParams.get('language'),
        example: url.searchParams.get('example'),
        accessedPreview: performance.getEntriesByType('resource').some(({ name }) => new URL(name).port === '${previewPort}'),
      };
    })()` ) as {
      href: string;
      locale: string;
      theme: string;
      operation: string | null;
      language: string | null;
      example: string | null;
      accessedPreview: boolean;
    };
    expect(selectedHref).toMatchObject({
      locale: "es",
      theme: "forest",
      operation: "merge",
      language: "go",
      example: "merge-documents",
      accessedPreview: false,
    });
    expect(new URL(selectedHref.href).origin).toBe(previewServer.url);
    expect(await findDevToolsPages(browser.profile, (page) => page.url.startsWith(previewServer.url))).toHaveLength(0);

    const bounds = await browser.client.evaluate(`(() => {
      const link = document.querySelector('[data-playground-preview]');
      link.scrollIntoView({ block: 'center' });
      const { x, y, width, height } = link.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    })()`) as { x: number; y: number };
    await browser.client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: bounds.x, y: bounds.y });
    await browser.client.send("Input.dispatchMouseEvent", { type: "mousePressed", x: bounds.x, y: bounds.y, button: "left", buttons: 1, clickCount: 1 });
    await browser.client.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: bounds.x, y: bounds.y, button: "left", buttons: 0, clickCount: 1 });

    const previewPage = await waitFor(async () =>
      (await findDevToolsPages(browser!.profile, (page) => page.url.startsWith(previewServer.url)))[0] ?? null,
      10_000,
      `The explicit Docs click did not open Preview; targets: ${JSON.stringify(await findDevToolsPages(browser.profile, () => true))}`,
    );
    expect(new URL(previewPage.url).search).toBe(new URL(selectedHref.href).search);
    const initialPreviewHtml = await fetch(previewPage.url).then((response) => response.text());
    expect(initialPreviewHtml).toContain('<html lang="es" data-theme="forest">');
    previewClient = new PreviewCdpClient(new WebSocket(previewPage.webSocketDebuggerUrl), previewPage.id, {
      defaultEvaluateTimeoutMs: 5_000,
      evaluateTimeoutMessage: (_expression, milliseconds) => `Preview handoff evaluation timed out after ${milliseconds} ms`,
    });
    await previewClient.ready(10_000);
    await previewClient.trackNavigation(Date.now() + 15_000, 5_000);
    const restored = await waitFor(async () => {
      const state = await previewClient!.evaluate(`(() => ({
        locale: document.documentElement.lang,
        theme: document.documentElement.dataset.theme,
        operation: document.getElementById('operationType')?.value,
        sdkExampleLanguage: document.getElementById('operationSdkExampleLanguage')?.value,
        example: document.getElementById('operationSdkExample')?.dataset.selectedExample,
      }))()`) as Record<string, string | undefined>;
      return state.operation === "merge" && state.sdkExampleLanguage === "go" && state.example === "merge-documents" ? state : null;
    }, 20_000, "Preview did not restore the selected Docs handoff state");
    expect(restored).toEqual({ locale: "es", theme: "forest", operation: "merge", sdkExampleLanguage: "go", example: "merge-documents" });
  } finally {
    previewClient?.close();
    await browser?.close();
    docsServer?.stop(true);
    await rm(output, { recursive: true, force: true });
  }
}, 120_000);
