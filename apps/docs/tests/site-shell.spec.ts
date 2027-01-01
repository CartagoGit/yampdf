import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { destinationPages } from "../../../libs/app-shell/app-header.component.tsx";
import { BRAND_LOGO_MAX_BYTES, BRAND_LOGO_VARIANTS, BRAND_LOGO_WIDTH } from "../../../libs/app-shell/brand-assets.constant.ts";
import { PREVIEW_LINK_THEMES } from "../../../libs/capabilities/preview-link.model.ts";
import { docsBrowser, readReadyControls } from "./browser-fixture.helper.ts";
import { openOwnedPreviewBrowser, type PreviewCdpClient } from "../../preview/tests/devtools-browser.helper.ts";
import { buildDocs } from "../src/server/build.script.ts";

const root = resolve(import.meta.dir, "../../..");
const browserPath = docsBrowser(root);
const base = "/yampdf/";
const lastTheme = PREVIEW_LINK_THEMES.at(-1)!;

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

async function readHydratedShell(client: PreviewCdpClient, url: string): Promise<unknown> {
  const expression = `(() => {
    if (location.href !== ${JSON.stringify(url)} || !document.querySelector('#theme + [role=combobox]')) return null;
    return {
      url: location.href,
      locale: document.documentElement.lang,
      theme: document.documentElement.dataset.theme,
      selection: document.querySelector('#theme').value,
      logo: document.querySelector('.app-shell__logo').getAttribute('src'),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  })()`;
  return readReadyControls(client, url, expression);
}

test("the mobile drawer keeps its footer at the bottom and scrolls independently on short screens", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-mobile-drawer-"));
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      if (!pathname.startsWith(base)) return new Response(null, { status: 404 });
      const file = Bun.file(join(output, pathname.slice(base.length), pathname.endsWith("/") ? "index.html" : ""));
      return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
    },
  });
  try {
    await buildDocs(base, output, { nativeGallery: false });
    for (const route of ["es/playground/", "es/preview/"]) {
      const browser = await openOwnedPreviewBrowser({
        root, enginePath: browserPath(), url: new URL(base + route, server.url).href,
        profilePrefix: "docs-mobile-drawer-", width: 366, height: 887, noSandbox: process.platform === "linux",
        defaultEvaluateTimeoutMs: 5_000, evaluateTimeoutMessage: () => "Mobile drawer evaluation timed out",
        startupStderr: "capture",
        startupError: (error, w, h, diagnostics) => `Mobile drawer failed at ${w}x${h}: ${error}\n${diagnostics}`,
        readyExpression: 'Boolean(document.querySelector("#site-drawer #theme + .dd-btn") && !document.querySelector("#preview-content")?.inert)',
      });
      try {
        const setMotion = (value: "reduce" | "no-preference") => browser.client.send("Emulation.setEmulatedMedia", {
          features: [{ name: "prefers-reduced-motion", value }],
        });
        const drawerMotion = () => browser.client.evaluate(`(() => {
          const drawer = document.querySelector('#site-drawer');
          return [null, '::backdrop'].map(pseudo => {
            const style = getComputedStyle(drawer, pseudo);
            return { anim: style.animationName, moves: style.transitionDuration.split(',').some(time => parseFloat(time) > 0) };
          });
        })()`);
        await setMotion("reduce");
        const tall = await browser.client.evaluate(`(() => {
          window.scrollTo({ top: 120, behavior: 'instant' });
          const before = scrollY;
          document.querySelector('[aria-controls="site-drawer"]').click();
          const drawer = document.querySelector('#site-drawer');
          const footer = drawer.querySelector('footer').getBoundingClientRect();
          const theme = drawer.querySelector('#theme + .dd-btn').getBoundingClientRect();
          const bounds = drawer.getBoundingClientRect();
          return {
            anchored: Math.abs(bounds.bottom - footer.bottom - parseFloat(getComputedStyle(drawer).paddingBottom)) <= 1,
            separated: footer.top - theme.bottom >= 12,
            fits: drawer.scrollWidth === drawer.clientWidth,
            locked: getComputedStyle(document.documentElement).overflowY === 'hidden' && scrollY === before,
          };
        })()`);
        expect(tall, route).toEqual({ anchored: true, separated: true, fits: true, locked: true });
        expect(await drawerMotion(), route).toEqual([{ anim: "none", moves: false }, { anim: "none", moves: false }]);
        await setMotion("no-preference");
        expect(await drawerMotion(), route).toEqual([{ anim: "none", moves: true }, { anim: "none", moves: true }]);
        await setMotion("reduce");

        await browser.client.send("Emulation.setDeviceMetricsOverride", {
          width: 366, height: 440, deviceScaleFactor: 1, mobile: true,
        });
        const { background, ...point } = await browser.client.evaluate(`(async () => {
          const drawer = document.querySelector('#site-drawer');
          for (let frame = 0; frame < 60; frame++) {
            await new Promise(requestAnimationFrame);
            const { left, height } = drawer.getBoundingClientRect();
            const x = left + 6;
            const y = Math.min(height, innerHeight) / 2;
            if (innerHeight === 440 && document.elementFromPoint(x, y) === drawer) {
              return { x, y, background: scrollY };
            }
          }
          throw Error('Could not find a wheel target in the drawer padding');
        })()`) as { x: number; y: number; background: number };
        for (let i = 0; i < 2; i++) {
          await browser.client.send("Input.dispatchMouseEvent", { type: "mouseWheel", ...point, deltaY: 900, deltaX: 0 });
        }
        const short = await browser.client.evaluate(`(async () => {
          const drawer = document.querySelector('#site-drawer');
          const footer = drawer.querySelector('footer');
          for (let frame = 0; frame < 60 && drawer.scrollTop < drawer.scrollHeight - drawer.clientHeight - 1; frame++) {
            await new Promise(requestAnimationFrame);
          }
          const bounds = drawer.getBoundingClientRect();
          const end = footer.getBoundingClientRect();
          return {
            scrolls: drawer.scrollTop > 0,
            footerVisible: end.top >= bounds.top && end.bottom <= bounds.bottom,
            fits: drawer.scrollWidth === drawer.clientWidth,
            background: scrollY,
          };
        })()`);
        expect(short, route).toEqual({ scrolls: true, footerVisible: true, fits: true, background });
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.stop(true);
    await rm(output, { recursive: true, force: true });
  }
}, 35_000);

test("the built Docs shell supports keyboard navigation and readable themes", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-docs-shell-"));
  try {
    await buildDocs(base, output);
    let waitForSiteControls: Promise<void> | undefined;
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (!path.startsWith(base)) return new Response(null, { status: 404 });
        const file = Bun.file(join(output, path.slice(base.length), path.endsWith("/") ? "index.html" : ""));
        if (path === base + "assets/site-controls.ui.js") {
          await waitForSiteControls;
          return new Response(file, { headers: { "Cache-Control": "no-store" } });
        }
        return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
      },
    });
    try {
      const enginePath = browserPath();
      for (const { locale, route, alternate, width, logoWidth } of [
        { locale: "en", route: "playground/", alternate: "es/playground/", width: 1440, logoWidth: BRAND_LOGO_WIDTH },
        { locale: "es", route: "es/playground/", alternate: "playground/", width: 390, logoWidth: 40 },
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
            logo: document.querySelector('header .app-shell__logo')?.getAttribute('src'),
            footer: document.querySelector('footer')?.classList.contains('app-shell__footer'),
            alternate: document.querySelector('#lang option[data-href]')?.getAttribute('data-href'),
            benchmarks: document.querySelector('header nav a[href*="benchmarks"]')?.getAttribute('href'),
          }))()`)).toEqual({ locale, active: base + route, logo: base + "assets/branding/logo.png", footer: true, alternate: base + alternate, benchmarks: base + (locale === "es" ? "es/benchmarks/" : "benchmarks/") });

          for (const { density, filename } of BRAND_LOGO_VARIANTS) {
            await browser.client.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: density, mobile: false });
            const navigationUrl = new URL(`${base}${route}?density=${density}`, server.url).href;
            await browser.client.send("Page.navigate", { url: navigationUrl });
            await browser.client.trackNavigation(Date.now() + 15_000, 5_000);
            const selected = await browser.client.evaluate(`(async () => {
              const logo = document.querySelector('.app-shell__logo');
              await logo.decode();
              const resource = performance.getEntriesByName(logo.currentSrc, 'resource').at(-1);
              return {
                current: new URL(logo.currentSrc).pathname,
                width: logo.getBoundingClientRect().width,
                encodedBytes: resource?.encodedBodySize,
              };
            })()`) as { current: string; width: number; encodedBytes?: number };
            expect(selected.current).toBe(`${base}assets/branding/${filename}`);
            expect(selected.width).toBe(logoWidth);
            expect(selected.encodedBytes ?? 0).toBeGreaterThan(0);
            expect(selected.encodedBytes ?? Infinity).toBeLessThan(BRAND_LOGO_MAX_BYTES);
          }

          if (width > 700) {
            for (const viewport of [768, 1241, 1280, width]) {
              await browser.client.send("Emulation.setDeviceMetricsOverride", {
                width: viewport, height: 900, deviceScaleFactor: 1, mobile: false,
              });
              expect(await browser.client.evaluate(`(() => {
                const links = [...document.querySelectorAll('header nav a')];
                return new Set(links.map(link => link.offsetTop)).size === 1 &&
                  links.every(link => link.scrollWidth <= link.clientWidth) &&
                  document.documentElement.scrollWidth <= innerWidth;
              })()`)).toBe(true);
            }
          }
          await press(browser.client, "Tab", "Tab", 9);
          expect(await browser.client.evaluate('document.activeElement?.className')).toBe("site-skip");
          await press(browser.client, "Enter", "Enter", 13);
          expect(await browser.client.evaluate('document.activeElement?.id')).toBe("site-content");

          expect(await browser.client.evaluate(`(() => {
            const summary = document.querySelector('.app-shell__banner-disclosure summary');
            summary.focus();
            return { label: summary.getAttribute('aria-label'), focused: document.activeElement === summary };
          })()`)).toEqual({ label: locale === "es" ? "Ver el banner de YamPdf" : "View YamPdf banner", focused: true });
          await press(browser.client, " ", "Space", 32);
          expect(await browser.client.evaluate("document.querySelector('.app-shell__banner-disclosure').open")).toBe(true);
          expect(await browser.client.evaluate(`(async () => {
            const disclosure = document.querySelector('.app-shell__banner-disclosure');
            const image = disclosure.querySelector('img.app-shell__banner-image');
            const { left, right, width } = image.getBoundingClientRect();
            await image.decode();
            return { open: disclosure.open, width: image.naturalWidth,
              fits: left >= 0 && right <= innerWidth && width > 0 };
          })()`)).toEqual({ open: true, width: 1672, fits: true });
          await press(browser.client, " ", "Space", 32);
          expect(await browser.client.evaluate("document.querySelector('.app-shell__banner-disclosure').open")).toBe(false);

          expect(await browser.client.evaluate(`getComputedStyle(document.querySelector('header nav a')).transitionProperty`)).toContain("color");
          const resultAnimation = `(() => {
            const result = document.createElement('div');
            result.className = 'playground__verified';
            document.body.append(result);
            const name = getComputedStyle(result).animationName;
            result.remove();
            return name;
          })()`;
          expect(await browser.client.evaluate(resultAnimation)).toBe("playground-result-in");
          await browser.client.send("Emulation.setEmulatedMedia", {
            features: [{ name: "prefers-reduced-motion", value: "reduce" }],
          });
          expect(await browser.client.evaluate(resultAnimation)).toBe("none");
          expect(await browser.client.evaluate('document.querySelector("#theme option[value=forest]").textContent')).toBe(locale === "es" ? "Bosque" : "Forest");
          if (width <= 700) {
            const toggle = `document.querySelector('[aria-controls="site-drawer"]')`;
            await browser.client.evaluate(`${toggle}.focus()`);
            await press(browser.client, " ", "Space", 32);
            expect(await browser.client.evaluate('document.querySelector("#site-drawer").open')).toBe(true);
            expect(await browser.client.evaluate('document.querySelector("#site-drawer footer") !== null')).toBe(true);
            await press(browser.client, "Escape", "Escape", 27);
            expect(await browser.client.evaluate(`document.activeElement === ${toggle}`)).toBe(true);
            await press(browser.client, " ", "Space", 32);
          }
          expect(await browser.client.evaluate(`(() => {
            const footer = document.querySelector("footer");
            const destinations = [...footer.querySelectorAll(".site-footer__links a")];
            return [
              destinations.length,
              footer.querySelectorAll(".site-footer__owner .f-link").length,
              new Set([...footer.querySelectorAll("a")].map(link => getComputedStyle(link).color)).size,
              [...document.querySelectorAll("header .app-shell__navigation a")].every(link =>
                destinations.some(target => target.href === link.href))
            ];
          })()`)).toEqual([destinationPages.length + 2, 5, 1, true]);
          expect(await browser.client.evaluate('Array.from(document.querySelectorAll("footer a")).every(link => !link.textContent.trim() && link.hasAttribute("aria-label"))')).toBe(true);
          for (const [index, theme] of PREVIEW_LINK_THEMES.entries()) {
            await browser.client.evaluate(`document.getElementById('theme').closest('.dd').querySelector('[role="combobox"]').focus()`);
            await press(browser.client, " ", "Space", 32);
            await press(browser.client, "Home", "Home", 36);
            for (let offset = 0; offset < index; offset++) await press(browser.client, "ArrowDown", "ArrowDown", 40);
            await press(browser.client, "Enter", "Enter", 13);
            expect(await browser.client.evaluate('document.documentElement.dataset.theme')).toBe(theme);
            expect(await browser.client.evaluate('document.getElementById("theme").value')).toBe(theme);
            const result = await browser.client.evaluate(`(() => {
              const background = getComputedStyle(document.documentElement).backgroundColor;
              const styles = (selector) => getComputedStyle(document.querySelector(selector));
              const action = styles('[data-playground-copy]');
              const control = styles('#theme + [role=combobox]');
              return {
                text: {
                  introduction: [styles('.lede').color, background],
                  eyebrow: [styles('.eyebrow').color, background],
                  navigation: [styles('header nav a').color, background],
                  copyAction: [action.color, action.backgroundColor],
                  sourceText: [styles('.playground__source').color, styles('.playground__source').backgroundColor],
                  themeControl: [control.color, control.backgroundColor],
                },
                nonText: {
                  keyboardFocus: [control.borderTopColor, background],
                },
                focusRing: control.boxShadow,
                sharedSurface: getComputedStyle(document.documentElement).getPropertyValue('--surface').trim().toLowerCase(),
              };
            })()`) as { text: Record<string, [string, string]>; nonText: Record<string, [string, string]>; focusRing: string; sharedSurface: string };
            expect(result.focusRing).not.toBe("none");
            expect(result.sharedSurface).toBe(({ brand: "#14243a", light: "#f6f4ee", dark: "#14161c", forest: "#122722", paper: "#fff5e9", iris: "#211a33" })[theme]);
            for (const [pairs, minimum] of [[result.text, 4.5], [result.nonText, 3]] as const) {
              const failures = Object.entries(pairs).filter(([, pair]) => contrast(...pair) < minimum);
              expect({ locale, theme, minimum, failures }).toEqual({ locale, theme, minimum, failures: [] });
            }
          }
          expect(await browser.client.evaluate(`(() => {
            const link = document.querySelector('[data-playground-preview]');
            return {
              hasLocalLink: Boolean(link),
              accessed: performance.getEntriesByType('resource').some(({ name }) => new URL(name).port === '4780'),
              overflow: document.documentElement.scrollWidth > window.innerWidth,
            };
          })()`)).toEqual({ hasLocalLink: false, accessed: false, overflow: false });

          await browser.client.evaluate(`(() => {
            history.replaceState(null, '', '?source=dashboard#site-content');
            document.getElementById('lang').closest('.dd').querySelector('[role="combobox"]').focus();
          })()`);
          await press(browser.client, " ", "Space", 32);
          if (locale === "en") await press(browser.client, "ArrowDown", "ArrowDown", 40);
          else await press(browser.client, "Home", "Home", 36);
          await press(browser.client, "Enter", "Enter", 13);
          const targetLocale = locale === "en" ? "es" : "en";
          let navigated: unknown;
          for (let attempt = 0; attempt < 40; attempt++) {
            navigated = await browser.client.evaluate(`({
              path: location.pathname, query: location.search, fragment: location.hash,
              locale: document.documentElement.lang, theme: document.documentElement.dataset.theme
            })`).catch(() => undefined);
            if ((navigated as { locale?: string; theme?: string } | undefined)?.locale === targetLocale
                && (navigated as { theme?: string }).theme === lastTheme) break;
            await Bun.sleep(50);
          }
          expect(navigated).toEqual({ path: base + alternate, query: "?source=dashboard", fragment: "#site-content", locale: targetLocale, theme: lastTheme });

          const localePath = targetLocale === "es" ? "es/" : "";
          let frame: unknown;
          for (const section of ["", "distribution/", "benchmarks/", "downloads/", "playground/", "preview/"]) {
            const url = new URL(base + localePath + section, server.url).href;
            // Hold the bundle on Downloads so this also covers an interactive document before its controls initialize.
            const controls = section === "downloads/" ? Promise.withResolvers<void>() : undefined;
            waitForSiteControls = controls?.promise;
            try {
              await browser.client.send("Page.navigate", { url });
              await browser.client.trackNavigation(Date.now() + 15_000, 5_000);
              if (controls) {
                expect(await browser.client.evaluate(`({
                  url: location.href,
                  storedTheme: localStorage.getItem('yampdf-theme'),
                  appliedTheme: document.documentElement.dataset.theme,
                  enhanced: Boolean(document.querySelector('#theme + [role=combobox]'))
                })`)).toEqual({ url, storedTheme: lastTheme, appliedTheme: lastTheme, enhanced: false });
              }
              const shell = readHydratedShell(browser.client, url);
              controls?.resolve();
              expect(await shell).toEqual({ url, locale: targetLocale, theme: lastTheme, selection: lastTheme, logo: base + "assets/branding/logo.png", overflow: false });
              expect(await browser.client.evaluate(`[".site-header", ".site-footer"].map(selector =>
                getComputedStyle(document.querySelector(selector)).animationName)`)).toEqual(["none", "none"]);
              expect(await browser.client.evaluate(`getComputedStyle(document.querySelector("main")).animationName ===
                (matchMedia("(prefers-reduced-motion: reduce)").matches || CSS.supports("view-transition-name: page") ? "none" : "sheet-settle")`)).toBe(true);
              const geometry = await browser.client.evaluate(`(() => {
                const selectors = [".site-header", ".app-shell__logo", ".app-shell__navigation", ".app-shell__controls",
                  ".site-footer", ".site-footer__links", ".site-footer__owner"];
                if (innerWidth > 960) selectors.push("main");
                return selectors.map(selector => {
                  const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
                  return [x, y, width, height].map(Math.round);
                });
              })()`);
              frame ??= geometry;
              expect(geometry, section).toEqual(frame);
              if (width > 960) {
                expect(await browser.client.evaluate(`document.documentElement.scrollHeight === innerHeight &&
                  document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth`), section).toBe(true);
              }
              if (section === "distribution/") {
                expect(await browser.client.evaluate(`(() => {
                  const bar = document.querySelector(".site-header");
                  const content = innerWidth > 960 ? document.querySelector("main") : document.scrollingElement;
                  const top = bar.getBoundingClientRect().top;
                  content.scrollTop = 320;
                  const style = getComputedStyle(bar, '::after');
                  const fixed = content.scrollTop > 0 && top === bar.getBoundingClientRect().top;
                  const footer = document.querySelector(".site-footer");
                  const fade = getComputedStyle(footer, '::after');
                  const article = content.getBoundingClientRect();
                  const padding = getComputedStyle(content);
                  // Desktop articles scroll independently. Both surfaces must cross the
                  // clip edge while leaving enough room for keyboard focus at either end.
                  const overlapTop = bar.getBoundingClientRect().bottom - parseFloat(style.bottom) - article.top;
                  const overlapBottom = article.bottom - footer.getBoundingClientRect().top - parseFloat(fade.top);
                  const blends = content === document.scrollingElement || (
                    overlapTop > 0 && parseFloat(padding.scrollPaddingTop) >= overlapTop &&
                    overlapBottom > 0 && parseFloat(padding.scrollPaddingBottom) >= overlapBottom &&
                    style.pointerEvents === 'none' && fade.pointerEvents === 'none'
                  );
                  content.scrollTop = 0;
                  return fixed && blends && style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.maskImage.includes("linear-gradient") &&
                    (!CSS.supports("backdrop-filter: blur(1px)") || style.backdropFilter.includes("blur("));
                })()`)).toBe(true);
                const copied = await browser.client.evaluate(`(async () => {
                  const written = [];
                  Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
                    writeText: async text => { written.push(text); }
                  } });
                  const guides = [...document.querySelectorAll(".install__choice")];
                  const references = document.querySelectorAll("details.reference");
                  if (!references.length || [...references].some(item => item.open)) return false;
                  for (const guide of guides) {
                    if (!guide.querySelector(".tk-st") || !guide.querySelector(".tk-kw")) return false;
                    guide.querySelector("input").click();
                    const details = guide.querySelector("details");
                    if (details) details.open = true;
                    for (const block of guide.querySelectorAll("[data-install-snippet]")) {
                      const button = block.querySelector("button");
                      if (button.hidden || !button.offsetWidth || getComputedStyle(block.querySelector("pre")).whiteSpace !== "pre") return false;
                      button.click();
                      await Promise.resolve();
                      await Promise.resolve();
                      if (written.at(-1) !== block.querySelector("code").textContent ||
                          !block.querySelector('[role="status"]').textContent) return false;
                    }
                    if (document.documentElement.scrollWidth > innerWidth) return false;
                  }
                  const block = guides.at(-1).querySelector("[data-install-snippet]");
                  const button = block.querySelector("button");
                  const status = block.querySelector('[role="status"]');
                  let resolve;
                  navigator.clipboard.writeText = () => new Promise(done => { resolve = done; });
                  button.click();
                  navigator.clipboard.writeText = async () => { throw new Error("Permission denied"); };
                  button.click();
                  await Promise.resolve();
                  resolve();
                  await Promise.resolve();
                  if (status.textContent !== button.dataset.copyFailed) return false;
                  guides[0].querySelector("input").click();
                  return !status.textContent && written.length >= guides.length * 2;
                })()`);
                expect(copied).toBe(true);
              }
            } finally {
              controls?.resolve();
              waitForSiteControls = undefined;
            }
          }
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

test("localized shared navigation uses equal targets and fades only the page chrome", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-navigation-spacing-"));
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      if (!pathname.startsWith(base)) return new Response(null, { status: 404 });
      const file = Bun.file(join(output, pathname.slice(base.length), pathname.endsWith("/") ? "index.html" : ""));
      return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
    },
  });
  try {
    await buildDocs(base, output, { nativeGallery: false });
    for (const locale of ["en", "es", "fr", "pt"]) {
      const localePath = locale === "en" ? "" : `${locale}/`;
      const browser = await openOwnedPreviewBrowser({
        root, enginePath: browserPath(), url: new URL(`${base}${localePath}playground/`, server.url).href,
        profilePrefix: "docs-navigation-spacing-", width: 1440, height: 887, noSandbox: process.platform === "linux",
        defaultEvaluateTimeoutMs: 5_000, evaluateTimeoutMessage: () => "Navigation dimensions did not settle",
        startupStderr: "capture", startupError: (error, w, h, diagnostics) => `Navigation failed at ${w}x${h}: ${error}\n${diagnostics}`,
        readyExpression: 'Boolean(document.querySelector("#theme + .dd-btn"))',
      });
      try {
        for (const width of [1920, 1440, 1380, 1280, 1201, 1024, 961, 761, 701, 366, 320]) {
          await browser.client.send("Emulation.setDeviceMetricsOverride", {
            width, height: 887, deviceScaleFactor: 1, mobile: width <= 700,
          });
          const result = await browser.client.evaluate(`(async () => {
            await new Promise(requestAnimationFrame);
            await new Promise(requestAnimationFrame);
            const header = document.querySelector('.site-header');
            const navigation = header.querySelector('.app-shell__navigation');
            const surface = getComputedStyle(header, '::after');
            const footer = document.querySelector('.site-footer');
            const drawer = document.querySelector('#site-drawer');
            if (innerWidth <= 700 && !drawer.open) {
              header.querySelector('[aria-controls="site-drawer"]').click();
              await Promise.all(drawer.getAnimations().map(animation => animation.finished));
            }
            const links = [...navigation.querySelectorAll('a')];
            const measurements = links.map(link => {
              const { left, right, top, bottom, width } = link.getBoundingClientRect();
              const box = getComputedStyle(link);
              const label = document.createRange();
              label.selectNodeContents(link.lastChild);
              const text = label.getBoundingClientRect();
              return {
                name: link.textContent,
                width,
                horizontalPadding: parseFloat(box.paddingInlineStart) + parseFloat(box.paddingInlineEnd),
                fits: left >= 0 && right <= innerWidth && text.left >= left - .5 && text.right <= right + .5,
                clickable: link.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2)),
              };
            });
            const language = document.querySelector('#lang + .dd-btn .dd-option-label');
            const widths = measurements.map(item => item.width);
            const mobile = innerWidth <= 700;
            const gap = parseFloat(getComputedStyle(navigation).gap);
            const nav = navigation.getBoundingClientRect();
            const start = links[0].getBoundingClientRect().left - nav.left;
            const end = nav.right - links.at(-1).getBoundingClientRect().right;
            const fades = (bar, style, upwards) => getComputedStyle(bar).viewTransitionName === 'none' &&
              style.pointerEvents === 'none' &&
              style.maskImage.includes('linear-gradient') && style.maskImage.includes('66.667%') &&
              style.maskImage.includes('rgba(0, 0, 0, 0) 100%') && style.maskImage.includes('to top') === upwards &&
              style.backdropFilter.includes('blur');
            return {
              locale: document.documentElement.lang,
              innerWidth,
              links: measurements.length,
              languageFits: language.clientWidth > 0 && language.scrollWidth <= language.clientWidth,
              balanced: innerWidth < 1201 || Math.abs((nav.left + nav.right) / 2 - innerWidth / 2) <= 1,
              equalWidths: Math.max(...widths) - Math.min(...widths) <= 1,
              centered: mobile || (Math.abs(start - end) <= 1 && (innerWidth < 1440 || start >= 32)),
              compact: mobile || Math.max(...widths) <= 140,
              padded: measurements.every(item => mobile ? item.horizontalPadding >= 18 : item.horizontalPadding === 12),
              spaced: mobile ? gap >= 8 : gap === 4,
              fits: measurements.every(item => item.fits) && document.documentElement.scrollWidth <= innerWidth,
              interactive: measurements.every(item => item.clickable),
              headerFade: fades(header, surface, false),
              footerFade: fades(footer, getComputedStyle(footer, '::after'), true),
              measurements,
            };
          })()`) as { measurements: unknown; [key: string]: unknown };
          const { measurements, ...layout } = result;
          expect(layout, JSON.stringify(measurements)).toEqual({
            locale, innerWidth: width, links: destinationPages.length, languageFits: true, balanced: true, equalWidths: true,
            centered: true, compact: true, padded: true, spaced: true, fits: true, interactive: true, headerFade: true, footerFade: width > 700,
          });
        }
        for (const width of [320, 390]) {
          await browser.client.send("Emulation.setDeviceMetricsOverride", {
            width, height: 887, deviceScaleFactor: 1, mobile: true,
          });
          const measurements: [number, number][] = [];
          for (const route of ["playground/", "benchmarks/", "downloads/", "preview/"]) {
            const url = new URL(`${base}${localePath}${route}`, server.url).href;
            await browser.client.send("Page.navigate", { url });
            await browser.client.trackNavigation(Date.now() + 15_000, 5_000);
            await readHydratedShell(browser.client, url);
            const layout = await browser.client.evaluate(`(() => {
              const header = document.querySelector('.site-header');
              const wordmark = header.querySelector('.brand-wordmark').getBoundingClientRect();
              const mode = header.querySelector('.brand-mode').getBoundingClientRect();
              const menu = header.querySelector('.site-menu').getBoundingClientRect();
              return {
                height: header.getBoundingClientRect().height,
                menuTop: menu.top,
                stacked: Math.abs(mode.left - wordmark.left) <= .5 && mode.top >= wordmark.bottom,
                fits: mode.right <= menu.left,
              };
            })()`) as { height: number; menuTop: number; stacked: boolean; fits: boolean };
            expect({ stacked: layout.stacked, fits: layout.fits }, `${locale} ${width} ${route}`).toEqual({ stacked: true, fits: true });
            measurements.push([layout.height, layout.menuTop]);
          }
          const [baseline, ...subsequent] = measurements;
          if (!baseline) throw new Error('Missing mobile header baseline');
          expect(subsequent, `${locale} ${width}`).toEqual(subsequent.map(() => baseline));
        }
      } finally { await browser.close(); }
    }
  } finally {
    await server.stop(true);
    await rm(output, { recursive: true, force: true });
  }
}, 60_000);
