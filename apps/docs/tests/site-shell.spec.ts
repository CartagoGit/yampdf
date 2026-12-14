import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ensureTestChrome } from "../../../libs/native/chrome-toolchain.helper.ts";
import { openOwnedPreviewBrowser, type PreviewCdpClient } from "../../preview/tests/devtools-browser.helper.ts";
import { buildDocs } from "../src/server/build.script.ts";

const root = resolve(import.meta.dir, "../../..");
const base = "/yampdf/";

function luminance(color: string): number {
  const rgb = color.match(/\d+(?:\.\d+)?/gu)?.slice(0, 3).map(Number);
  if (!rgb || rgb.length !== 3) throw new Error(`Expected an RGB color, got ${color}`);
  const [red, green, blue] = rgb.map((value) => {
    const component = value / 255;
    return component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

function contrast(first: string, second: string): number {
  const colors = [luminance(first), luminance(second)];
  return (Math.max(...colors) + 0.05) / (Math.min(...colors) + 0.05);
}

async function press(client: PreviewCdpClient, key: string, code: string, virtualKey: number): Promise<void> {
  await client.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: virtualKey });
  await client.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: virtualKey });
}

test("the built Docs shell supports keyboard navigation and readable themes", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-docs-shell-"));
  try {
    await buildDocs(base, output);
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (!path.startsWith(base)) return new Response(null, { status: 404 });
        const file = Bun.file(join(output, path.slice(base.length), path.endsWith("/") ? "index.html" : ""));
        return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
      },
    });
    try {
      const enginePath = ensureTestChrome(root);
      for (const { locale, route, alternate, width } of [
        { locale: "en", route: "playground/", alternate: "es/playground/", width: 1440 },
        { locale: "es", route: "es/playground/", alternate: "playground/", width: 390 },
      ]) {
        const browser = await openOwnedPreviewBrowser({
          root,
          enginePath,
          url: new URL(base + route, server.url).href,
          profilePrefix: "docs-shell-",
          width,
          height: 900,
          noSandbox: process.platform === "linux",
          defaultEvaluateTimeoutMs: 5_000,
          evaluateTimeoutMessage: (_expression, milliseconds) => `Docs shell evaluation timed out after ${milliseconds} ms`,
          startupStderr: "capture",
          startupError: (error, w, h, diagnostics) => `Docs shell failed at ${w}x${h}: ${error}\n${diagnostics}`,
          readyExpression: 'document.querySelector("[data-playground-copy]")?.hidden === false',
        });
        try {
          expect(await browser.client.evaluate(`(() => ({
            locale: document.documentElement.lang,
            active: document.querySelector('header nav [aria-current="page"]')?.getAttribute('href'),
            alternate: document.querySelector('.site-controls__locale')?.getAttribute('href'),
            benchmarks: document.querySelector('header nav a[href*="benchmarks"]')?.getAttribute('href'),
          }))()`)).toEqual({ locale, active: base + route, alternate: base + alternate, benchmarks: base + (locale === "es" ? "es/benchmarks/" : "benchmarks/") });

          await press(browser.client, "Tab", "Tab", 9);
          expect(await browser.client.evaluate('document.activeElement?.className')).toBe("site-skip");
          await press(browser.client, "Enter", "Enter", 13);
          expect(await browser.client.evaluate('document.activeElement?.id')).toBe("site-content");

          for (const theme of ["brand", "light", "dark"]) {
            await browser.client.evaluate(`document.querySelector('button[data-theme="${theme}"]').focus()`);
            await press(browser.client, " ", "Space", 32);
            expect(await browser.client.evaluate('document.documentElement.dataset.theme')).toBe(theme);
            expect(await browser.client.evaluate('document.querySelector("button[aria-pressed=true]")?.dataset.theme')).toBe(theme);
            const result = await browser.client.evaluate(`(() => {
              const background = getComputedStyle(document.documentElement).backgroundColor;
              const styles = (selector) => getComputedStyle(document.querySelector(selector));
              const action = styles('[data-playground-preview]');
              const control = styles('button[aria-pressed=true]');
              const ordinaryControl = styles('button[aria-pressed=false]');
              return {
                text: {
                  introduction: [styles('.lede').color, background],
                  eyebrow: [styles('.eyebrow').color, background],
                  navigation: [styles('header nav a').color, background],
                  previewAction: [action.color, action.backgroundColor],
                  selectedTheme: [control.color, control.backgroundColor],
                  ordinaryTheme: [ordinaryControl.color, ordinaryControl.backgroundColor],
                },
                nonText: {
                  themeBorder: [ordinaryControl.borderTopColor, background],
                  keyboardFocus: [control.outlineColor, background],
                },
                focusStyle: control.outlineStyle,
              };
            })()`) as { text: Record<string, [string, string]>; nonText: Record<string, [string, string]>; focusStyle: string };
            expect(result.focusStyle).toBe("solid");
            for (const [pairs, minimum] of [[result.text, 4.5], [result.nonText, 3]] as const) {
              const failures = Object.entries(pairs).filter(([, pair]) => contrast(...pair) < minimum);
              expect({ locale, theme, minimum, failures }).toEqual({ locale, theme, minimum, failures: [] });
            }
          }
          expect(await browser.client.evaluate(`(() => {
            const link = document.querySelector('[data-playground-preview]');
            return {
              origin: new URL(link.href).origin,
              locale: new URL(link.href).searchParams.get('locale'),
              theme: new URL(link.href).searchParams.get('theme'),
              accessed: performance.getEntriesByType('resource').some(({ name }) => new URL(name).port === '4780'),
              overflow: document.documentElement.scrollWidth > window.innerWidth,
            };
          })()`)).toEqual({ origin: "http://127.0.0.1:4780", locale, theme: "dark", accessed: false, overflow: false });
        } finally {
          await browser.close();
        }
      }
    } finally {
      await server.stop(true);
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
}, 120_000);
