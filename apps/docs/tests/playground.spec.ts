import { inspectExportControls } from "../../preview/tests/export-controls.helper.ts";
import { beforeAll, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { compileCapabilityCatalog } from "../../../libs/capabilities/capability-compiler.service.ts";
import { createPreviewLinkQuery, parsePreviewLinkQuery } from "../../../libs/capabilities/preview-link.model.ts";
import { resolvePackageDistributions } from "../../../libs/package-downloads/downloads.registry.ts";
import { buildSdkOperationExample } from "../../../libs/capabilities/sdk-operation-examples.service.ts";
import { PlaygroundPage, type PlaygroundExample } from "../src/components/playground-page.component";
import { BROWSER_PREVIEW_COPY } from "../src/components/browser-preview-copy.constant.ts";
import { BUILTIN_TEMPLATE_EXAMPLES } from "../../preview/src/client/template-gallery.registry.ts";
import { SiteVersions } from "../src/components/site-layout.component.tsx";
import type { SiteAppVersions } from "../src/data/app-versions.service.ts";
import { playgroundInputs } from "../src/data/playground-inputs.service.ts";
import { buildDocs } from "../src/server/build.script";
import { docsBrowser, readReadyControls } from "./browser-fixture.helper.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const browserPath = docsBrowser(root);
const catalog = await compileCapabilityCatalog(root);
const dist = resolve(import.meta.dir, "../dist");

function renderPlayground(props: Parameters<typeof PlaygroundPage>[0]): string {
  const manifest = JSON.parse(readFileSync(resolve(dist, "app-versions.json"), "utf8")) as SiteAppVersions;
  return render(h(SiteVersions.Provider, { value: manifest }, h(PlaygroundPage, props)));
}

// The gallery probes for a native PDF before exposing its editable fallback.
const visibleResumeDraft = `
  !document.documentElement.hasAttribute("data-gallery-loading") &&
  document.querySelector("#examples")?.value === "resume" &&
  !!document.querySelector(".studio-output")?.clientWidth &&
  !!document.querySelector(".studio-output")?.contentDocument?.querySelector("main[data-yampdf-resume]")
`;

beforeAll(async () => {
  await buildDocs("/yampdf");
}, 30_000);

test("generated SDK samples and deep links are limited to catalog identifiers", () => {
  const operation = catalog.operations.find((candidate) => candidate.id === "merge")!;
  const example = operation.examples[0]!;
  const selection = {
    locale: "es" as const,
    operation: operation.id,
    language: "ts",
    theme: "dark" as const,
    example: example.id,
  };
  const query = createPreviewLinkQuery(selection, catalog);
  expect(query).toBeTruthy();
  expect(parsePreviewLinkQuery(query!, catalog)).toEqual(selection);
  expect(parsePreviewLinkQuery(`${query}&operation=evil`, catalog)).toBeNull();
  expect(parsePreviewLinkQuery(`${query}&callback=javascript%3Aalert(1)`, catalog)).toBeNull();
  expect(createPreviewLinkQuery({ ...selection, operation: "unknown" }, catalog)).toBeNull();
  expect(createPreviewLinkQuery({ ...selection, example: "../../private" }, catalog)).toBeNull();
  expect(createPreviewLinkQuery({ ...selection, language: "c" }, catalog)).toBeNull();

  const generated = buildSdkOperationExample(catalog, "ts", "merge");
  expect(generated?.source).toContain("merge(");
  expect(generated?.source).toContain("writeFile");
});

test("every available generated example has a catalog-valid link and appears in both locales", () => {
  const pages = [readFileSync(resolve(dist, "playground/index.html"), "utf8"),
    readFileSync(resolve(dist, "es/playground/index.html"), "utf8")];
  const operations = new Set<string>();
  for (const operation of catalog.operations) {
    if (operation.available === false) continue;
    for (const language of catalog.languages) {
      if (!buildSdkOperationExample(catalog, language.id, operation.id)) continue;
      for (const example of operation.examples) {
        const selection = {
          locale: "es" as const, theme: "brand" as const,
          operation: operation.id, language: language.id, example: example.id,
        };
        const query = createPreviewLinkQuery(selection, catalog);
        expect(query).not.toBeNull();
        expect(parsePreviewLinkQuery(query!, catalog)).toEqual(selection);
        for (const html of pages) {
          expect(html).toContain(`data-operation="${operation.id}" data-language="${language.id}" data-example="${example.id}"`);
        }
        operations.add(operation.id);
      }
    }
  }
  expect(operations.has("mergeFiles")).toBe(true);
  expect(operations.has("arrangePages")).toBe(true);
});

test("the optional execution target is independent from the displayed SDK example", () => {
  const operation = catalog.operations.find(({ id }) => id === "render")!;
  const selection = {
    locale: "es" as const, theme: "dark" as const,
    operation: operation.id, language: "js", example: operation.examples[0]!.id,
    execution: "python",
  };
  const query = createPreviewLinkQuery(selection, catalog)!;
  expect(parsePreviewLinkQuery(query, catalog)).toEqual(selection);
  expect(parsePreviewLinkQuery(query.replace("&execution=python", ""), catalog)).not.toHaveProperty("execution");
  expect(parsePreviewLinkQuery(`${query}&execution=php`, catalog)).toBeNull();
  for (const unavailable of ["", "c", "go", "web-js", "../python", "Python"]) {
    expect(createPreviewLinkQuery({ ...selection, execution: unavailable }, catalog)).toBeNull();
    expect(parsePreviewLinkQuery(query.replace("execution=python", `execution=${encodeURIComponent(unavailable)}`), catalog)).toBeNull();
  }
  const merge = catalog.operations.find(({ id }) => id === "merge")!;
  expect(createPreviewLinkQuery({ ...selection, operation: merge.id, example: merge.examples[0]!.id }, catalog)).toBeNull();
});

test("static playground routes carry generated samples without a loopback dependency", () => {
  for (const route of ["playground", "es/playground"]) {
    const html = readFileSync(resolve(dist, route, "index.html"), "utf8");
    expect(html).toContain("data-playground-record");
    expect(html).not.toContain("127.0.0.1:4780");
    expect(html).toContain("/yampdf/assets/site.css");
    expect(html).not.toContain("data-playground-execution");
    expect(html).not.toContain('data-execution-targets="');
    expect(html).not.toContain("&amp;execution=");
    expect(html).not.toContain("fetch(\"http://127.0.0.1");
  }
  const english = readFileSync(resolve(dist, "playground/index.html"), "utf8");
  const spanish = readFileSync(resolve(dist, "es/playground/index.html"), "utf8");
  expect(english).toContain("Explore the SDK examples.");
  expect(spanish).toContain("Explora los ejemplos del SDK.");
  expect(english).toContain("Verified results come from running these examples");
  expect(spanish).toContain("Los resultados verificados se obtienen");
  expect(english).toContain("This example has no saved output yet.");
  expect(spanish).toContain("Este ejemplo todavía no tiene un resultado guardado.");
  expect(spanish).toContain("Inspeccionar la estructura del PDF");
  expect(spanish).toContain("Etiqueta imprimible");
  expect(spanish).toContain("Generar un PDF por lotes");
  expect(spanish).toContain("Consultar las medidas de página");
  expect(english).toContain("/yampdf/playground/");
  expect(spanish).toContain('lang="es"');
});

test("the browser Preview panel uses localized UI and the reusable Preview sample in all Docs locales", () => {
  for (const locale of ["en", "es", "fr", "pt"] as const) {
    const route = locale === "en" ? "playground" : `${locale}/playground`;
    const html = readFileSync(resolve(dist, route, "index.html"), "utf8");
    expect(html).toContain(BROWSER_PREVIEW_COPY[locale].liveEditor);
    expect(html).toContain(BROWSER_PREVIEW_COPY[locale].sdkExamples);
    expect(html).toContain('data-studio-link');
    const studio = readFileSync(resolve(dist, route.replace("playground", "preview"), "index.html"), "utf8");
    expect(studio).toContain('id="preview-content"');
    expect(studio).toContain('src="/yampdf/assets/studio/app.js"');
    expect(studio).toContain('href="/yampdf/assets/studio/style.css"');
    expect(studio).toContain(BROWSER_PREVIEW_COPY[locale].print);
    expect(html).not.toContain('src="http://127.0.0.1:4780');
  }
  for (const sample of BUILTIN_TEMPLATE_EXAMPLES) {
    const assets = JSON.parse(sample.mediaArchive || '{"assets":[]}').assets as { alias: string; dataUrl: string }[];
    for (const [,alias] of `${sample.html}\n${sample.css}`.matchAll(/asset:([A-Za-z0-9_-]+)/gu)) {
      expect(assets.find(asset => asset.alias === alias)?.dataUrl).toMatch(/^data:image\/(?:png|jpeg|webp|gif);base64,/u);
    }
  }
});


test("localized example records expose the verified install or source channel", () => {
  const channels = new Map(resolvePackageDistributions(root).map(({ identity, installation }) => [identity.componentId, installation]));
  for (const [locale, route] of [["en", "playground"], ["es", "es/playground"]] as const) {
    const html = readFileSync(resolve(dist, route, "index.html"), "utf8");
    for (const id of ["ts", "python", "php"] as const) {
      const match = html.match(new RegExp(`<template[^>]*data-operation="merge" data-language="${id}"[^>]*>(.*?)</template>`, "s"));
      const recipe = match?.[1]?.match(/<div data-playground-record-setup="true">(.*?)<\/div>/s)?.[1];
      const channel = channels.get(id)!;
      expect(recipe).toBeDefined();
      expect(recipe).toContain(`data-sdk-setup="${channel.kind}"`);
      if ("url" in channel) expect(recipe).toContain(`href="${channel.url}"`);
      if (channel.kind === "published") {
        expect(recipe).toContain(locale === "en" ? "Published package" : "Paquete publicado");
        expect(recipe).toContain(`<code>${channel.command}</code>`);
      }
      if (channel.kind === "source") expect(recipe).toContain(locale === "en" ? "Released source code" : "Código fuente de la release");
      for (const command of ["npm install", "pip install", "composer require"]) {
        if (channel.kind !== "published" || !channel.command.includes(command)) expect(recipe).not.toContain(command);
      }
      expect(recipe).not.toContain("Chromium");
    }
    const renderRecord = html.match(/<template[^>]*data-operation="render" data-language="ts"[^>]*>(.*?)<\/template>/s)?.[1];
    expect(renderRecord).toContain('data-sdk-setup="browser"');
  }
});

function serveBuiltDocs(beforeControls?: () => Promise<void> | undefined, localPage?: string) {
  const base = "/yampdf/";
  return Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (!path.startsWith(base)) return new Response(null, { status: 404 });
      if (localPage && path === base + "es/playground/") return new Response(localPage, { headers: { "content-type": "text/html" } });
      if (path === base + "assets/site-controls.ui.js") await beforeControls?.();
      const file = Bun.file(resolve(dist, path.slice(base.length), path.endsWith("/") ? "index.html" : ""));
      return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
    },
  });
}

test("static Preview export controls align with and without artwork", async () => {
  const server = serveBuiltDocs();
  try {
    const browser = await openOwnedPreviewBrowser({
      root, enginePath: browserPath(), url: new URL("/yampdf/es/preview/", server.url).href,
      profilePrefix: "docs-export-controls-", width: 1440, height: 900, noSandbox: process.platform === "linux",
      defaultEvaluateTimeoutMs: 10_000, evaluateTimeoutMessage: () => "Export controls did not settle",
      startupStderr: "capture",
      startupError: (error, w, h, diagnostics) => `Export controls at ${w}x${h}: ${error} ${diagnostics}`,
      readyExpression: visibleResumeDraft,
    });
    try {
      for (const width of [1440, 960, 390, 320]) {
        await browser.client.send("Emulation.setDeviceMetricsOverride", {
          width, height: 900, deviceScaleFactor: 1, mobile: width <= 700,
        });
        expect(await browser.client.evaluate(inspectExportControls), String(width)).toEqual([]);
      }
    } finally { await browser.close(); }
  } finally { server.stop(true); }
}, 60_000);

test("source comparison restores both scroll axes and identifies each file action", async () => {
  const server = serveBuiltDocs();
  try {
    for (const [width, route, showFile, showAll] of [
      [390, "es/preview/", "Ver solo este archivo", "Ver todos los archivos"],
      [1440, "preview/", "Show only this file", "Show all files"],
    ] as const) {
      const browser = await openOwnedPreviewBrowser({
        root, enginePath: browserPath(), url: new URL(`/yampdf/${route}`, server.url).href,
        profilePrefix: "docs-source-comparison-", width, height: 450, noSandbox: process.platform === "linux",
        defaultEvaluateTimeoutMs: 10_000, evaluateTimeoutMessage: () => "Source comparison evaluation timed out",
        startupStderr: "capture",
        startupError: (error, width, height, diagnostics) => `Source comparison at ${width}x${height}: ${error} ${diagnostics}`,
        readyExpression: visibleResumeDraft,
      });
      try {
        const result = await browser.client.evaluate(`(async () => {
          const html = document.getElementById('html');
          html.value = '<main>Comparison test</main>';
          html.dispatchEvent(new Event('input', { bubbles: true }));
          document.getElementById('editorTabSummary').click();
          const language = document.getElementById('summaryLanguage');
          language.value = 'python';
          language.dispatchEvent(new Event('change', { bubbles: true }));
          const expand = document.querySelector('#copySummary + [data-code-action="expand"]');
          const projectReady = () => !expand.disabled && document.querySelectorAll('[data-summary-file]').length >= 3;
          for (let attempt = 0; !projectReady() && attempt < 150; attempt++) {
            await new Promise(resolve => setTimeout(resolve, 25));
          }
          if (!projectReady()) throw Error('Project source did not become available: ' + document.getElementById('summaryState').textContent);
          expand.click();
          const grid = document.querySelector('.code-focus[open] .code-focus__files');
          if (!grid) throw Error('Project source did not open');
          const panes = [...grid.querySelectorAll('.code-focus__pane')];
          const readers = panes.map(pane => pane.querySelector('pre'));
          for (const reader of readers) {
            reader.querySelector('code').append(('x'.repeat(240) + '\\n').repeat(120));
            reader.scrollTo(reader.scrollWidth, reader.scrollHeight);
          }
          const positions = () => [...readers, grid].map(node => [node.scrollLeft, node.scrollTop]);
          const fileName = pane => pane.querySelector('strong').textContent;
          const fileAction = pane => pane.querySelector('[data-code-action="single"]');
          const members = panes.map(pane => [fileName(pane), fileAction(pane).getAttribute('aria-label')]);
          const toggle = fileAction(panes.at(-1));
          toggle.focus({ preventScroll: true });
          grid.scrollTop = grid.scrollHeight;
          const compared = positions();
          toggle.click();
          const zoomed = { label: toggle.getAttribute('aria-label'), focused: document.activeElement === toggle,
            visible: panes.filter(pane => !pane.hidden).length, offset: positions().at(-2) };
          toggle.click();
          return { members, compared, zoomed, restored: positions(), label: toggle.getAttribute('aria-label'),
            focused: document.activeElement === toggle, visible: panes.filter(pane => !pane.hidden).length };
        })()`) as {
          members: [string, string][];
          compared: [number, number][];
          zoomed: { label: string; focused: boolean; visible: number; offset: [number, number] };
          restored: [number, number][];
          label: string;
          focused: boolean;
          visible: number;
        };
        expect(result.members.length).toBeGreaterThanOrEqual(3);
        for (const [file, label] of result.members) expect(label).toBe(`${showFile} · ${file}`);
        const readerOffset = result.compared.at(-2)!;
        expect(readerOffset.every(offset => offset > 0)).toBe(true);
        if (width === 390) expect(result.compared.at(-1)![1]).toBeGreaterThan(0);
        expect(result.zoomed).toMatchObject({ label: showAll, focused: true, visible: 1 });
        expect(result.zoomed.offset.some((offset, axis) => offset < readerOffset[axis]!)).toBe(true);
        expect(result.restored).toEqual(result.compared);
        expect(result.label).toBe(result.members.at(-1)![1]);
        expect(result.focused).toBe(true);
        expect(result.visible).toBe(result.members.length);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.stop(true);
  }
}, 30_000);

test("SDK sample selectors use compact labels and original artwork", async () => {
  const expected = {
    ts: ["TypeScript", "/yampdf/assets/languages/typescript.svg"],
    js: ["JavaScript", "/yampdf/assets/languages/javascript.svg"],
    php: ["PHP", "/yampdf/assets/languages/php.svg"],
    python: ["Python", "/yampdf/assets/languages/python.svg"],
    dotnet: [".NET", "/yampdf/assets/languages/dotnetcore.svg"],
    go: ["Go", "/yampdf/assets/languages/go.svg"],
    java: ["Java", "/yampdf/assets/languages/java.svg"],
    core: ["Rust", "/yampdf/assets/languages/rust.svg"],
    ruby: ["Ruby", "/yampdf/assets/languages/ruby.svg"],
    cpp: ["C++", "/yampdf/assets/languages/cplusplus.svg"],
    c: ["C", "/yampdf/assets/languages/c.svg"],
  };
  for (const route of ["playground", "es/playground", "fr/playground", "pt/playground"]) {
    const html = readFileSync(resolve(dist, route, "index.html"), "utf8");
    const selector = html.match(/<select[^>]*data-playground-language[^>]*>(.*?)<\/select>/s)?.[1];
    const options = [...(selector ?? "").matchAll(/<option value="([^"]*)"[^>]*data-icon-src="([^"]*)"[^>]*>([^<]*)<\/option>/g)];
    expect(Object.fromEntries(options.map(([, id, icon, title]) => [id, [title, icon]])), route).toEqual(expected);
  }

  const server = serveBuiltDocs();
  let browser: Awaited<ReturnType<typeof openOwnedPreviewBrowser>> | undefined;
  try {
    browser = await openOwnedPreviewBrowser({
      root, enginePath: browserPath(), url: new URL("/yampdf/es/playground/", server.url).href,
      profilePrefix: "docs-sdk-labels-", width: 900, height: 720, noSandbox: process.platform === "linux",
      defaultEvaluateTimeoutMs: 10_000, evaluateTimeoutMessage: () => "SDK selector evaluation timed out",
      startupStderr: "capture",
      startupError: (error, width, height, diagnostics) => `SDK selector at ${width}x${height}: ${error} ${diagnostics}`,
      readyExpression: 'document.querySelector("[data-playground-language] + .dd-btn") !== null',
    });
    const options = await browser.client.evaluate(`(async () => {
      const operation = document.querySelector('[data-playground-operation]');
      operation.value = 'render';
      operation.dispatchEvent(new Event('change', { bubbles: true }));
      const control = document.querySelector('[data-playground-language]').closest('.dd');
      control.querySelector('.dd-btn').click();
      const rows = [...control.querySelectorAll('.dd-option[role="option"]')];
      return Object.fromEntries(await Promise.all(rows.map(async row => {
        const icon = row.querySelector('img[data-icon-kind="language"]');
        if (icon) await icon.decode();
        return [row.dataset.value, [
          row.querySelector('.dd-option-label').textContent,
          icon?.naturalWidth > 0 && getComputedStyle(icon).filter === 'none' && getComputedStyle(icon).maskImage === 'none'
            ? new URL(icon.currentSrc).pathname : null,
        ]];
      })));
    })()`);
    expect(options).toEqual(expected);
  } finally {
    await browser?.close();
    await server.stop(true);
  }
}, 30_000);

test("Pages opens a clean localized starter and preserves edits when switching templates", async () => {
  const server = serveBuiltDocs();
  try {
    for (const [locale, heading] of [["es", "Experiencia"], ["fr", "Expérience"], ["pt", "Experiência"]]) {
      const browser = await openOwnedPreviewBrowser({
        root, enginePath: browserPath(), url: new URL(`/yampdf/${locale}/preview/`, server.url).href,
        profilePrefix: "docs-starter-", width: 1440, height: 900, noSandbox: process.platform === "linux",
        defaultEvaluateTimeoutMs: 10_000,
        evaluateTimeoutMessage: () => "Starter resume evaluation timed out",
        startupStderr: "capture",
        startupError: (error, width, height, diagnostics) => `Starter at ${width}x${height}: ${error} ${diagnostics}`,
        readyExpression: visibleResumeDraft,
      });
      try {
        const result = await browser.client.evaluate(`(async () => {
          const field = id => document.getElementById(id);
          const select = field('examples');
          const html = field('html');
          const css = field('css');
          const badge = field('templateDirtyBadge');
          const frame = document.querySelector('.studio-output');
          const inspect = () => ({
            hidden: badge.hidden,
            visible: getComputedStyle(badge).display !== 'none' && badge.getClientRects().length > 0,
            dirty: select.closest('.dd').classList.contains('is-dirty'),
          });
          const change = (element, value, event = 'change') => {
            element.value = value;
            element.dispatchEvent(new Event(event, { bubbles: true }));
          };
          const switchTo = async (id, done) => {
            change(select, id);
            for (let i = 0; i < 180 && !done(); i++) await new Promise(requestAnimationFrame);
            if (!done()) throw Error('Template did not finish loading: ' + id);
          };
          const source = new DOMParser().parseFromString(html.value, 'text/html');
          const rendered = frame.contentDocument.querySelector('main[data-yampdf-resume]');
          const starter = {
            ...inspect(),
            sourceLocale: source.documentElement.lang,
            renderedLocale: rendered.lang,
            heading: rendered.querySelector('h2').textContent,
          };
          const initialHtml = html.value;
          const initialCss = css.value;
          change(html, initialHtml + '<!-- restored HTML -->', 'input');
          change(css, initialCss + '/* restored CSS */', 'input');
          const edited = inspect();
          await switchTo('invoice', () => !html.value.includes('data-yampdf-resume'));
          const switched = inspect();
          await switchTo('resume', () => html.value.endsWith('<!-- restored HTML -->') && css.value.endsWith('/* restored CSS */'));
          const restored = inspect();
          change(html, initialHtml, 'input');
          change(css, initialCss, 'input');
          return { starter, edited, switched, restored, reverted: inspect() };
        })()`);
        const clean = { hidden: true, visible: false, dirty: false };
        const modified = { hidden: false, visible: true, dirty: true };
        expect(result, locale).toEqual({
          starter: { ...clean, sourceLocale: locale, renderedLocale: locale, heading },
          edited: modified,
          switched: clean,
          restored: modified,
          reverted: clean,
        });
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.stop(true);
  }
}, 30_000);

test("the Pages browser edition previews safe edits without executing, requesting, or navigating", async () => {
  const base = "/yampdf/";
  let blockedRequests = 0;
  let compilerRequests = 0;
  let lessRequests = 0;
  let catalogs = 0;
  const backendRequests: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (path === base + "assets/studio/studio-sass.worker.js") compilerRequests++;
      if (path === base + "assets/studio/studio-less.worker.js") lessRequests++;
      if (path === base + "assets/studio/capabilities.json") catalogs++;
      if (path.startsWith("/api/") || path.startsWith(base + "api/")) backendRequests.push(path);
      if (path === "/__blocked") {
        blockedRequests++;
        return new Response("blocked probe");
      }
      if (!path.startsWith(base)) return new Response(null, { status: 404 });
      const file = Bun.file(resolve(dist, path.slice(base.length), path.endsWith("/") ? "index.html" : ""));
      return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
    },
  });
  const browser = await openOwnedPreviewBrowser({
    root, enginePath: browserPath(), url: new URL(`${base}preview/`, server.url).href,
    profilePrefix: "docs-browser-edition-", width: 1440, height: 900, noSandbox: process.platform === "linux",
    defaultEvaluateTimeoutMs: 10_000,
    evaluateTimeoutMessage: () => "Browser edition evaluation timed out",
    startupStderr: "capture",
    startupError: (error, width, height, diagnostics) => `Browser edition at ${width}x${height}: ${error} ${diagnostics}`,
    readyExpression: visibleResumeDraft,
  });
  try {
    const sampleChecks = await browser.client.evaluate(`(async () => {
      const root = document.getElementById('preview-content');
      const select = root.querySelector('#examples');
      const frame = root.querySelector('.studio-output');
      if (!root.querySelector("#viewer") || !root.querySelector("#editorTabTemplates")) throw Error("CLI studio missing");
      const zoom = root.querySelector('#zoomLevel');
      const scale = () => Number(frame.contentDocument.body.style.zoom);
      for (const id of ['zoomIn', 'zoomOut', 'zoomLevel', 'fitWidth', 'fitPageHeight', 'fitAllPages', 'resetView', 'fullscreen']) {
        const control = root.querySelector('#' + id);
        if (!control.getClientRects().length || control.disabled) throw Error('Unavailable viewer control: ' + id);
      }
      root.querySelector('#resetView').click();
      root.querySelector('#zoomIn').click();
      if (scale() !== 1.25 || zoom.value !== '125%') throw Error('Zoom did not update the document');
      root.querySelector('#zoomOut').click();
      if (scale() !== 1) throw Error('Zoom out failed');
      zoom.value = '85%';
      zoom.dispatchEvent(new Event('change'));
      if (scale() !== .85) throw Error('Manual zoom failed');
      root.querySelector('#fitWidth').click();
      const widthScale = scale();
      root.querySelector('#fitAllPages').click();
      if (scale() > widthScale || scale() <= 0) throw Error('Fit exceeded viewer');
      root.querySelector('#resetView').click();
      const source = root.querySelector('#html');
      source.value += '<!-- draft -->';
      source.dispatchEvent(new Event('input', { bubbles: true }));
      const styles = root.querySelector('#css');
      styles.value += '/* resume */';
      styles.dispatchEvent(new Event('input', { bubbles: true }));
      const results = [];
      const switchTo = async (id) => {
        const previous = source.value;
        select.value = id;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        for (let i = 0; i < 200 && source.value === previous; i++) await new Promise(resolve => setTimeout(resolve, 5));
        if (source.value === previous) throw Error('Template did not load: ' + id);
      };
      for (const id of ['certificate', 'event-ticket', 'invoice', 'resume']) {
        await switchTo(id);
        if (id === 'certificate') {
          source.value += '<!-- certificate -->';
          styles.value += '/* certificate */';
          for (const editor of [source, styles]) editor.dispatchEvent(new Event('input', { bubbles: true }));
        }
        await new Promise(resolve => setTimeout(resolve, 450));
        const doc = frame.contentDocument;
        const image = doc.body.querySelector('img');
        results.push({ id, width: doc.getElementById('browser-preview-canvas').textContent.match(/width:([0-9.]+mm)/)?.[1], imageLoaded: id === "resume" ? !image : Boolean(image && image.complete && image.naturalWidth > 0),
          localImage: !image || image.src.startsWith('data:image/'), zoom: Number(doc.body.style.zoom) });
      }
      if (!source.value.endsWith("<!-- draft -->") || !styles.value.endsWith("/* resume */")) throw Error("Sample switch discarded edits");
      await switchTo('certificate');
      if (!source.value.endsWith('<!-- certificate -->') || !styles.value.endsWith('/* certificate */')) throw Error('Certificate draft lost');
      await switchTo('resume');
      if (root.inert || !source.value.endsWith('<!-- draft -->') || !styles.value.endsWith('/* resume */')) throw Error('Resume did not reopen');
      return results;
    })()`) as Array<{id: string; width: string; imageLoaded: boolean; localImage: boolean; zoom: number}>;
    expect(sampleChecks.map(({ id }) => id)).toEqual(["certificate", "event-ticket", "invoice", "resume"]);
    expect(sampleChecks.map(({ width }) => width)).toEqual(["297mm", "180mm", "210mm", "210mm"]);
    expect(sampleChecks.every(({ imageLoaded, localImage, zoom }) => imageLoaded && localImage && zoom > 0 && zoom <= 1)).toBe(true);

    const target = new URL("/__blocked", server.url).href;
    expect(compilerRequests).toBe(0);
    expect(lessRequests).toBe(0);
    const compiled = await browser.client.evaluate(`(async () => {
      const field = id => document.getElementById(id);
      const frame = document.querySelector('.studio-output');
      const style = field('styleType');
      const print = field('render');
      const diagnostic = field('cssDiagnostic');
      const change = (id, value, event = 'change') => {
        field(id).value = value;
        field(id).dispatchEvent(new Event(event, { bubbles: true }));
      };
      const wait = async (check) => {
        for (let i = 0; i < 250; i++) {
          if (check()) return;
          await new Promise(resolve => setTimeout(resolve, 15));
        }
        throw Error('Draft did not settle in ' + style.value + ': ' + diagnostic.textContent);
      };
      const color = () => {
        const heading = frame.contentDocument.querySelector('#sample');
        return heading && frame.contentWindow.getComputedStyle(heading).color;
      };
      const enabled = Array.from(style.options).filter(item => !item.disabled).map(item => item.value);
      change('examples', 'shipping-label');
      await wait(() => !field('css').value.endsWith('/* resume */') && !print.disabled);
      const starterCss = field('css').value;
      change('styleType', 'sass');
      await wait(() => !print.disabled && diagnostic.hidden && field('css').value !== starterCss);
      change('styleType', 'css');
      if (field('css').value !== starterCss) throw Error('Starter CSS lost after Sass switch');
      change('examples', 'resume');
      await wait(() => field('css').value.endsWith('/* resume */'));
      change('size', 'css');
      change('html', '<main><h1 id="sample">Proof</h1></main>', 'input');
      change('styleType', 'scss');
      const scss = '$width: 100mm; @page {size: $width 150mm} main {h1 {color: #123456}}';
      change('css', scss, 'input');
      await wait(() => !print.disabled && color() === 'rgb(18, 52, 86)');
      const paper = frame.contentDocument.getElementById('browser-preview-canvas').textContent;
      change('examples', 'invoice');
      await wait(() => field('css').value !== scss && style.value === 'css');
      change('examples', 'resume');
      await wait(() => field('css').value === scss && style.value === 'scss' && !print.disabled);
      field('editorTabSummary').click();
      await wait(() => !field('editorSummaryPanel').hidden && !field('copySummary').disabled);
      const menus = ['sdkLang', 'summaryLanguage'].map(id => {
        const select = field(id);
        const icons = Array.from(select.options, o => o.dataset.iconSrc);
        if (!icons.length || !icons.every(src => src?.startsWith('/yampdf/assets/languages/'))) throw Error('Missing SDK icon: ' + id);
        return Array.from(select.options, o => o.value).sort();
      });
      const language = field('summaryLanguage');
      if (language.value !== 'ts' || [...language.options].some(o => o.textContent.includes('C ABI · C ABI'))) throw Error('Ambiguous export language');
      language.closest('.dd').querySelector('.dd-btn').click();
      const logos = [...language.closest('.dd').querySelectorAll('img[data-icon-kind="language"]')];
      await Promise.all(logos.map(image => image.decode()));
      if (logos.length < language.options.length || logos.some(image => !image.naturalWidth || getComputedStyle(image).filter !== 'none')) throw Error('Invalid SDK images');
      language.closest('.dd').querySelector('.dd-btn').click();
      change('summaryLanguage', 'python');
      if (!field('summarySource').textContent.includes('from yampdf import') || field('downloadSummaryProject').hidden) throw Error('Missing Python project');
      const files = Array.from(document.querySelectorAll('[data-summary-file]'), b => b.dataset.summaryFile);
      let copied;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text; } } });
      const expand = field('copySummary').parentElement.querySelector('[data-code-action="expand"]');
      const editor = field('summarySource').parentElement;
      if (!editor.contains(expand) || !editor.contains(field('copySummary'))) throw Error('Detached code actions');
      if (field('summarySource').getBoundingClientRect().bottom > editor.getBoundingClientRect().bottom + 1) throw Error('Source clipped');
      const summaryPanel = field('editorSummaryPanel');
      if (editor.getBoundingClientRect().bottom > summaryPanel.getBoundingClientRect().bottom + 1) throw Error('Code panel exceeds the editor');
      const guide = summaryPanel.querySelector('details');
      if (guide.open || !guide.contains(field('summarySetup'))) throw Error('Setup obscures code');
      guide.open = true;
      if (!field('summarySetup').offsetHeight) throw Error('Setup not accessible');
      guide.open = false;
      expand.focus();
      expand.click();
      const dialog = document.querySelector('dialog.code-focus[open]');
      const panes = [...dialog.querySelectorAll('.code-focus__pane')];
      if (panes.length !== files.length || files.length < 3) throw Error('Missing source file');
      const firstPane = panes[0];
      const reader = firstPane.querySelector('pre');
      reader.scrollTop = 90;
      const offset = reader.scrollTop;
      firstPane.querySelector('[data-code-action="single"]').click();
      if (panes.some((pane, i) => i > 0 && pane.offsetWidth) || firstPane.offsetWidth < dialog.clientWidth * .9) throw Error('Single source did not fill the display');
      firstPane.querySelector('[data-code-action="all"]').click();
      if (panes.some(pane => !pane.offsetWidth) || reader.scrollTop !== offset) throw Error('Source comparison lost its place');
      for (const [index, pane] of panes.entries()) {
        const code = pane.querySelector('code');
        if (pane.querySelector('strong').textContent !== files[index] || !code.querySelector('span')) throw Error('Source label or syntax missing');
        pane.querySelector('[data-code-action="copy"]').click();
        await wait(() => copied === code.textContent);
      }
      dialog.querySelector('[data-code-action="restore"]').click();
      if (dialog.open || document.activeElement !== expand) throw Error('Focus was not restored');
      change('summaryMode', 'inline');
      const python = field('summarySource').textContent;
      field('copySummary').click();
      await wait(() => copied === python);
      delete navigator.clipboard;
      if (!python.includes('Proof') || !python.includes('$width') || !python.includes('from yampdf import')) throw Error('Outdated Python draft');
      change('summaryLanguage', 'php');
      if (!field('summarySource').textContent.includes('YamPdf') || !field('summarySource').textContent.includes('Proof')) throw Error('Missing PHP draft');
      const status = field('summaryState').textContent;
      change('css', 'h1 {\\n color: $missing;\\n}', 'input');
      await wait(() => !diagnostic.hidden && diagnostic.textContent.includes('Undefined variable'));
      if (field('summarySource').textContent || !field('copySummary').disabled || !field('downloadSummaryProject').hidden) throw Error('Stale source after failure');
      const jump = field('summaryDiagnostic');
      if (jump.hidden || !jump.textContent.includes('Undefined variable')) throw Error('Missing Summary error detail');
      jump.click();
      await wait(() => document.activeElement === field('css'));
      field('editorTabSummary').click();
      const rejected = print.disabled && field('css').getAttribute('aria-invalid') === 'true';
      change('css', '@use "${target}";', 'input');
      await wait(() => !diagnostic.hidden && !diagnostic.textContent.includes('Undefined variable'));
      const importDenied = print.disabled;
      change('styleType', 'sass');
      change('css', '$ink: #005544\\nmain\\n  h1\\n    color: $ink', 'input');
      await wait(() => !print.disabled && diagnostic.hidden && color() === 'rgb(0, 85, 68)');
      if (!jump.hidden || field('copySummary').disabled || !field('summarySource').textContent.includes('$ink')) throw Error('Missing recovered draft');
      field('editorTabHtml').click();
      frame.contentWindow.print = () => { frame.dataset.sassPrint = color(); };
      field('livePreview').click();
      change('css', 'h1\\n  color: #993311', 'input');
      print.click();
      await wait(() => frame.dataset.sassPrint === 'rgb(153, 51, 17)');
      field('livePreview').click();
      field('editorTabSummary').click();
      change('styleType', 'less');
      change('css', '@ink: #315773; main { h1 { color: @ink; } }', 'input');
      await wait(() => !print.disabled && diagnostic.hidden && color() === 'rgb(49, 87, 115)');
      change('summaryMode', 'files');
      const lessFiles = [...document.querySelectorAll('[data-summary-file]')];
      const compiledStyle = lessFiles.find(b => b.dataset.summaryFile.endsWith('.css'));
      const lessSource = lessFiles.find(b => b.dataset.summaryFile.endsWith('.less'));
      if (!lessSource || !compiledStyle) throw Error('Missing Less source or CSS');
      compiledStyle.click();
      if (!field('summarySource').textContent.includes('#315773') || field('summarySource').textContent.includes('@ink')) throw Error('Uncompiled Less export');
      lessSource.click();
      if (field('summarySource').textContent !== field('css').value) throw Error('Less author source changed');
      change('css', '@import "${target}";', 'input');
      await wait(() => !diagnostic.hidden && field('copySummary').disabled && print.disabled);
      change('styleType', 'css');
      return { menus, files, status, enabled, paper, rejected, importDenied, printed: frame.dataset.sassPrint };
    })()`) as { menus: string[][]; files: string[]; status: string; enabled: string[]; paper: string; rejected: boolean; importDenied: boolean; printed: string };
    const exportLanguages = catalog.languages.filter(item => item.purpose !== "code-example" && item.transport !== "local-http").map(item => item.id).sort();
    expect(compiled.menus).toEqual([exportLanguages, exportLanguages]);
    expect(compiled.files.some(path => path.endsWith(".scss"))).toBe(true);
    expect(compiled.status).toBe("Browser draft");
    expect(catalogs).toBe(1);
    expect(backendRequests).toEqual([]);
    expect(compiled.enabled).toEqual(["css", "scss", "less", "sass"]);
    expect(compiled.paper).toContain("width:100mm;min-height:150mm");
    expect(compiled.rejected).toBe(true);
    expect(compiled.importDenied).toBe(true);
    expect(compiled.printed).toBe("rgb(153, 51, 17)");
    expect(compilerRequests).toBe(1);
    expect(lessRequests).toBe(1);
    expect(blockedRequests).toBe(0);

    const updated = await browser.client.evaluate(`(() => {
      const root = document.getElementById('preview-content');
      const html = root.querySelector('#html');
      const css = root.querySelector('#css');
      const frame = root.querySelector('.studio-output');
      const malicious = '<main><h1>Safe edit</h1><a href="${target}">external link</a><form action="${target}"><input name="x"></form><img src="${target}"><script>window.__browserPreviewRan = true</script><meta http-equiv="refresh" content="0;url=${target}"></main>';
      html.value = malicious;
      css.value = '@import url("${target}"); h1{background-image:url("${target}")}';
      html.dispatchEvent(new Event('input', { bubbles: true }));
      css.dispatchEvent(new Event('input', { bubbles: true }));
      return new Promise(resolve => setTimeout(() => {
        const doc = frame.contentDocument;
        return resolve({
          title: doc.body.textContent.includes('Safe edit'),
          dangerousElements: ['a','form','input','img','script','meta'].some(tag => doc.body.querySelector(tag) !== null),
          scriptRan: frame.contentWindow.__browserPreviewRan === true,
          sandbox: frame.getAttribute('sandbox'),
          csp: doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content,
          src: frame.getAttribute('src'),
          frameLocation: frame.contentWindow.location.href,
          printButton: document.querySelector('#render').disabled,
        });
      }, 350));
    })()`) as {
      title: boolean; dangerousElements: boolean; scriptRan: boolean; sandbox: string; csp: string;
      src: string | null; frameLocation: string; printButton: boolean;
    };
    expect(updated.title).toBe(true);
    expect(updated.dangerousElements).toBe(false);
    expect(updated.scriptRan).toBe(false);
    expect(updated.sandbox.split(" ")).not.toContain("allow-scripts");
    expect(updated.sandbox.split(" ")).not.toContain("allow-forms");
    expect(updated.sandbox.split(" ")).not.toContain("allow-top-navigation");
    expect(updated.csp).toContain("connect-src 'none'");
    expect(updated.csp).toContain("frame-src 'none'");
    expect(updated.src).toBeNull();
    expect(updated.frameLocation).toBe("about:srcdoc");
    expect(updated.printButton).toBe(false);
    expect(blockedRequests).toBe(0);

    const printSpyInstalled = await browser.client.evaluate(`(() => {
      const frame = document.querySelector('.studio-output');
      frame.contentWindow.print = () => { frame.dataset.printInvoked = 'true'; };
      const button = document.querySelector('#render');
      button.scrollIntoView({ block: 'center' });
      const rect = button.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    })()`) as { x: number; y: number };
    await browser.client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: printSpyInstalled.x, y: printSpyInstalled.y });
    await browser.client.send("Input.dispatchMouseEvent", { type: "mousePressed", x: printSpyInstalled.x, y: printSpyInstalled.y, button: "left", buttons: 1, clickCount: 1 });
    await browser.client.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: printSpyInstalled.x, y: printSpyInstalled.y, button: "left", buttons: 0, clickCount: 1 });
    expect(await browser.client.evaluate(`({
      printInvoked: document.querySelector('.studio-output').dataset.printInvoked === 'true',
      status: document.querySelector('#status').textContent,
    })`)).toMatchObject({ printInvoked: true, status: "Print dialog requested. Choose Save as PDF in your browser." });
    expect(await browser.client.evaluate(`(() => {
      const source = document.querySelector('#html').value;
      const lang = document.querySelector('#lang');
      lang.value = 'es';
      lang.dispatchEvent(new Event('change', { bubbles: true }));
      return [
        document.querySelector('#html').value === source,
        location.pathname,
        document.querySelector('.app-shell__navigation [aria-current]').pathname,
        document.querySelector('.site-footer__links a').pathname,
        document.querySelector('#render').title,
        document.documentElement.scrollHeight <= innerHeight,
      ];
    })()`)).toEqual([true, "/yampdf/es/preview/", "/yampdf/es/preview/", "/yampdf/es/", BROWSER_PREVIEW_COPY.es.print, true]);
    expect(blockedRequests).toBe(0);
  } finally {
    await browser.close();
    server.stop();
  }
}, 30_000);

test.each([["en", 1280, 720], ["es", 390, 844], ["fr", 320, 640], ["pt", 1440, 900]] as const)(
  "dashboard opens hosted examples without starting the local studio in %s", async (locale, width, height) => {
  const base = "/yampdf/";
  const localizedBase = locale === "en" ? base : `${base}${locale}/`;
  const server = serveBuiltDocs();
  try {
    const browser = await openOwnedPreviewBrowser({
      root, enginePath: browserPath(), url: new URL(localizedBase, server.url).href,
      profilePrefix: "docs-dashboard-", width, height, noSandbox: process.platform === "linux",
      defaultEvaluateTimeoutMs: 10_000,
      evaluateTimeoutMessage: () => "Dashboard evaluation timed out",
      startupStderr: "capture",
      startupError: (error, width, height, diagnostics) => `Dashboard at ${width}x${height}: ${error} ${diagnostics}`,
      readyExpression: 'document.querySelector("#theme + [role=combobox]") !== null',
    });
    try {
      const result = await browser.client.evaluate(`(() => {
        const studio = document.querySelector('.dashboard__actions a');
        const theme = document.querySelector('#theme');
        theme.value = 'dark';
        theme.dispatchEvent(new Event('change', { bubbles: true }));
        studio.focus();
        const url = new URL(studio.href);
        return {
          path: url.pathname, theme: document.documentElement.dataset.theme,
          visible: [...document.querySelectorAll('.dashboard__destination')].every(card =>
            card.getBoundingClientRect().bottom <= (innerWidth > 960 ? document.querySelector("main").getBoundingClientRect().bottom : innerHeight)),
          active: studio === document.activeElement, projects: Array.from(document.querySelectorAll('.dashboard__destination'), link => new URL(link.href).pathname),
          fits: document.documentElement.scrollWidth === document.documentElement.clientWidth,
        };
      })()`);
      expect(result).toEqual({ path: localizedBase + "preview/", theme: "dark", active: true, visible: true, fits: true,
        projects: ["distribution", "playground", "preview", "downloads", "benchmarks"].map((project) => `${localizedBase}${project}/`) });

      const urls = await browser.client.evaluate(`Array.from(document.querySelectorAll(".dashboard .lede a"), link => link.href)`) as string[];
      expect(urls.map(url => new URL(url).searchParams.get("operation"))).toEqual(["render", "merge", "split", "inspect"]);
      for (const url of urls) {
        const { pathname, searchParams } = new URL(url);
        expect(pathname).toBe(localizedBase + "playground/");
        await browser.client.send("Page.navigate", { url });
        await browser.client.trackNavigation(Date.now() + 15_000, 5_000);
        expect(await readReadyControls(browser.client, url, `(() => {
          if (location.href !== ${JSON.stringify(url)} || document.querySelector('[data-playground-copy]')?.hidden !== false) return null;
          return ["operation", "language", "example"].map(key => document.querySelector("[data-playground-" + key + "]").value);
        })()`)).toEqual(["operation", "language", "example"].map(key => searchParams.get(key)));
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.stop();
  }
}, 20_000);

test("switching SDK examples replaces the live setup, links and copied code", async () => {
  const base = "/yampdf/";
  let delayControls = false;
  const controls = Promise.withResolvers<void>();
  const server = serveBuiltDocs(() => delayControls ? controls.promise : undefined);
  try {
    const browser = await openOwnedPreviewBrowser({
      root, enginePath: browserPath(), url: new URL(base + "es/playground/", server.url).href,
      profilePrefix: "docs-playground-setup-", width: 900, height: 900, noSandbox: process.platform === "linux",
      defaultEvaluateTimeoutMs: 10_000,
      evaluateTimeoutMessage: () => "Docs Playground setup evaluation timed out",
      startupStderr: "capture",
      startupError: (error, width, height, diagnostics) => `Docs Playground at ${width}x${height}: ${error} ${diagnostics}`,
      readyExpression: 'document.querySelector("[data-playground-copy]")?.hidden === false',
    });
    try {
      const observations = await browser.client.evaluate(`(async () => {
        let copied = '';
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (source) => { copied = source; } } });
        const change = (selector, value) => {
          const field = document.querySelector(selector);
          field.value = value;
          field.dispatchEvent(new Event('change', { bubbles: true }));
        };
        change('[data-playground-operation]', 'render');
        const op = document.querySelector('[data-playground-operation]');
        if (!op.closest('.dd').querySelector('.dd-btn').textContent.includes(op.selectedOptions[0].textContent)) {
          throw new Error('SDK control displays the previous operation');
        }
        for (const [design, term, goal] of [
          ['resume', 'Mara Soler', 'currículum'], ['proposal', 'Linden Library', 'presupuesto'],
          ['presentation', 'Night bus pilot', 'diapositivas'],
        ]) {
          change('[data-playground-example]', 'render-' + design);
          const chosen = document.querySelector('[data-playground-example]');
          if (!chosen.closest('.dd').querySelector('.dd-btn').textContent.includes(chosen.selectedOptions[0].textContent)) {
            throw new Error('SDK control displays the previous design');
          }
          change('[data-playground-language]', 'python');
          const studio = new URL(document.querySelector('[data-studio-link]').href);
          if (!document.querySelector('[data-playground-code]').textContent.includes(term)
              || !document.querySelector('[data-playground-guide-goal]').textContent.includes(goal)
              || studio.searchParams.get('template') !== design
              || new URL(location.href).searchParams.get('example') !== 'render-' + design) {
            throw new Error('SDK design, language, guide and editor link disagree for ' + design);
          }
        }
        for (const [id, title] of [['c', 'C'], ['cpp', 'C++'], ['ruby', 'Ruby'], ['core', 'Rust']]) {
          change('[data-playground-language]', id);
          if (id === 'c' || id === 'cpp') {
            const command = document.querySelector('[data-playground-setup] code').textContent;
            if (!command.includes('sha256sum --check') || !command.includes(id === 'c' ? 'gcc -std=c99 main.c' : 'g++ -std=c++11 main.cpp')
                || command.includes('cmake -S')) throw Error('SDK example depends on unprovided build files');
          }
          if (!document.querySelector('[data-playground-sdk-tip]').textContent.startsWith(title)
              || !document.querySelector('[data-playground-code]').textContent.includes('Night bus pilot')
              || !document.querySelector('[data-playground-setup] code')
              || !document.querySelector('[data-playground-code] span')) throw Error('Missing SDK presentation for ' + id);
        }
        for (const [operation, language, snippet] of [
          ['compose', 'cpp', 'composed.pdf'], ['repeat', 'c', 'repeat'],
          ['mergeFiles', 'ruby', 'filePaths'], ['split', 'core', 'pdf_service::split'],
        ]) {
          change('[data-playground-operation]', operation);
          change('[data-playground-language]', language);
          const query = new URL(location.href).searchParams;
          if (query.get('language') !== language || query.get('operation') !== operation || query.has('execution')
              || !document.querySelector('[data-playground-code]').textContent.includes(snippet)
              || !document.querySelector('[data-playground-guide-goal]').textContent.trim()) {
            throw Error('Missing native operation or stale handoff for ' + language + '/' + operation);
          }
        }
        const split = document.querySelector('[data-playground-language]');
        if ([...split.options].some(o => ['c', 'cpp', 'ruby'].includes(o.value))) {
          throw Error('Unsupported split operation offered');
        }
        change('[data-playground-operation]', 'render');
        change('[data-playground-language]', 'ts');
        change('[data-playground-example]', 'render-label');
        if (new URL(document.querySelector('[data-studio-link]').href).searchParams.has('template')) {
          throw new Error('Stale template after returning to catalog');
        }
        const result = [];
        for (const language of ['ts', 'python', 'ts']) {
          change('[data-playground-language]', language);
          document.querySelector('[data-playground-copy]').click();
          await Promise.resolve();
          const source = document.querySelector('[data-playground-code]').textContent;
          const row = document.querySelector('[data-playground-setup] [data-sdk-setup]');
          const link = row?.querySelector('a');
          const dropdown = document.querySelector("[data-playground-language]").closest(".dd");
          const logo = dropdown.querySelector('.dd-btn img[data-icon-kind="language"]');
          const selectedLogo = logo?.getAttribute("src");
          const combo = dropdown.querySelector('[role=combobox]');
          combo.focus();
          combo.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
          const menu = dropdown.querySelector('[role=listbox]');
          const name = combo.getAttribute('aria-label');
          if (!name || menu.getAttribute('aria-label') !== name || combo.getAttribute('aria-expanded') !== 'true') {
            throw Error('Keyboard-opened SDK list is missing its field name');
          }
          const menuLogos = [...dropdown.querySelectorAll('.dd-option img[data-icon-kind="language"]')];
          dropdown.querySelector(".dd-btn").click();
          const sourceMatches = copied === source && source.length > 0;
          const setupCode = row?.querySelector('code');
          if (setupCode) {
            const panel = setupCode.closest('.code-panel');
            panel.style.maxInlineSize = '248px';
            const copy = panel.querySelector('.code-panel__copy');
            if (setupCode.scrollWidth > setupCode.clientWidth + 1
              || setupCode.getBoundingClientRect().top < copy.getBoundingClientRect().bottom) {
              throw new Error('Narrow installation command is clipped by the toolbar: ' + language);
            }
            copy.click();
            await Promise.resolve();
          }
          result.push({
            language: new URL(location.href).searchParams.get('language'),
            setup: row?.dataset.sdkSetup,
            href: link?.getAttribute('href') ?? null,
            selectedLogo,
            listed: menuLogos.some(item => item.getAttribute("src") === selectedLogo),
            copied: sourceMatches && (!setupCode || copied === setupCode.textContent),
          });
        }
        return result;
      })()`) as { language: string; setup: string; href: string | null; copied: boolean }[];
      const channels = new Map(resolvePackageDistributions(root).map(({ identity, installation }) => [identity.componentId, installation]));
      for (const [index, language] of (["ts", "python", "ts"] as const).entries()) {
        const channel = channels.get(language)!;
        expect(observations[index]).toMatchObject({
          language, setup: channel.kind, copied: true, listed: true,
          selectedLogo: language === "ts" ? "/yampdf/assets/languages/typescript.svg" : "/yampdf/assets/languages/python.svg",
          href: "url" in channel ? channel.url : null,
        });
      }
      delayControls = true;
      const target = await browser.client.evaluate(`(() => {
        const sdk = document.querySelector('[data-playground-language]');
        sdk.value = 'python';
        sdk.dispatchEvent(new Event('change'));
        const destination = new URL(document.querySelector('#lang option[value=fr]').dataset.href, location.href);
        destination.search = location.search;
        const locale = document.querySelector('#lang');
        locale.value = 'fr';
        locale.dispatchEvent(new Event('change'));
        return destination.href;
      })()`) as string;
      await browser.client.trackNavigation(Date.now() + 15_000, 5_000);
      const restored = readReadyControls(browser.client, target, `(() => {
        if (location.href !== ${JSON.stringify(target)} || document.querySelector('[data-playground-copy]')?.hidden !== false) return null;
        return {
          url: location.href,
          lang: document.documentElement.lang,
          sdk: document.querySelector('[data-playground-language]').value,
          selected: document.querySelector('[data-playground-operation]').value,
          local: Boolean(document.querySelector('[data-playground-preview]'))
        };
      })()`);
      controls.resolve();
      expect(await restored).toEqual({ url: target, lang: 'fr', sdk: 'python', selected: 'render', local: false });
    } finally {
      controls.resolve();
      await browser.close();
    }
  } finally {
    server.stop();
  }
}, 20_000);

test("SDK inputs use the exact sample file names and require the selected binding's repeat output", () => {
  const files = { first: "document-A", second: "document-B" };
  for (const operation of ["merge", "mergeFiles", "arrangePages"]) {
    expect(playgroundInputs(operation, files)).toEqual([{ name: "first.pdf", file: "document-A" }, { name: "second.pdf", file: "document-B" }]);
  }
  for (const operation of ["save", "inspect", "compose", "split"]) {
    expect(playgroundInputs(operation, files, "three-pages")).toEqual([{ name: "source.pdf",
      file: operation === "compose" ? "document-B" : operation === "split" ? "three-pages" : "document-A" }]);
  }
  expect(() => playgroundInputs("split", files)).toThrow("three-page");
  for (const operation of ["render", "renderBatch", "repeat"]) expect(playgroundInputs(operation, files)).toEqual([]);
});

test("maps verified result fragments, source and local handoff to the same selection", async () => {
  const pdf = "/yampdf/assets/playground-output/ts-merge-merge-documents.pdf";
  const files = { first: "/yampdf/assets/playground-output/first.pdf", second: "/yampdf/assets/playground-output/second.pdf" };
  const merge: PlaygroundExample = {
    inputs: playgroundInputs("merge", files),
    operation: "merge", operationTitle: "Merge PDFs", language: "ts", languageTitle: "TypeScript",
    example: "merge-documents", exampleTitle: "Combine ordered PDFs", entrypoint: "yampdf",
    setup: { installation: { kind: "archive", version: "1.2.3", url: "https://example.com/yampdf.zip", sha256: "a".repeat(64) },
      prerequisites: [], needsWorker: false, needsBrowser: false }, source: "merge(['first.pdf', 'second.pdf']);",
    previewQuery: "?operation=merge&language=ts&example=merge-documents&theme=brand",
    executionTargets: [],
    result: { kind: "pdf", sdkVersion: "1.2.3", runtime: "Bun 1.4.3", pdf, thumbnail: pdf.replace(/\.pdf$/, ".png") },
  };
  const inspect: PlaygroundExample = {
    ...merge,
    inputs: playgroundInputs("inspect", files),
    operation: "inspect", operationTitle: "Inspect structure", language: "php", languageTitle: "PHP",
    example: "inspect-pages", exampleTitle: "Read page geometry", source: "inspect('source.pdf');",
    setup: { ...merge.setup, installation: { kind: "source", version: "1.2.3", url: "https://example.com/yampdf-source" } },
    previewQuery: "?operation=inspect&language=php&example=inspect-pages&theme=brand",
    result: { kind: "json", sdkVersion: "1.2.3", runtime: "PHP 8.2.36", report: '{"pages":1}' },
  };
  const dotnetPdf = "/yampdf/assets/playground-output/dotnet-merge-merge-documents.pdf";
  const dotnetExample = buildSdkOperationExample(catalog, "dotnet", "merge")!;
  const dotnet: PlaygroundExample = {
    ...merge,
    language: "dotnet", languageTitle: catalog.languages.find(({ id }) => id === "dotnet")!.title,
    source: dotnetExample.source, entrypoint: dotnetExample.entrypoint, setup: dotnetExample.setup,
    previewQuery: "?operation=merge&language=dotnet&example=merge-documents&theme=brand",
    result: { kind: "pdf", sdkVersion: "1.2.3", runtime: ".NET 8.0.10", pdf: dotnetPdf, thumbnail: dotnetPdf.replace(/\.pdf$/, ".png") },
  };
  const html = renderPlayground({ locale: "es", base: "/yampdf/", routePath: "es/playground", examples: [merge, inspect, dotnet] });
  for (const command of ["npm install", "pip install", "composer require"]) expect(html).not.toContain(command);
  expect(html).toContain("Guarda estos archivos en la carpeta desde la que ejecutas el programa.");
  expect(html).toContain(`href="${files.first}" download="source.pdf"`);
  expect(html).toContain(`href="${files.second}" download="second.pdf"`);
  expect(html).toContain("Resultado del ejemplo");
  expect(html).toContain('<a href="https://example.com/yampdf.zip">Archivo de release verificado 1.2.3</a>');
  expect(html).toContain(`SHA-256 ${"a".repeat(64)}`);
  expect(html).toContain(`href="${pdf}"`);
  expect(html).not.toContain(`src="${pdf}"`);
  expect(html).toContain('loading="lazy"');
  expect(html).toContain("TypeScript SDK 1.2.3 · Bun 1.4.3");
  expect(html).toContain("PHP SDK 1.2.3 · PHP 8.2.36");
  expect(html).toContain(".NET SDK 1.2.3 · .NET 8.0.10");
  expect(html).toContain("data-playground-report");
  expect(html).toContain("data-playground-record-source");
  expect(html).toContain("data-example=\"inspect-pages\"");
  expect(html).not.toContain("127.0.0.1:4780");
  const localPage = renderPlayground({
    locale: "es", base: "/yampdf/", routePath: "es/playground", localStudio: true,
    examples: [merge, inspect, { ...merge, language: "core", languageTitle: "Rust", previewQuery: "", executionTargets: [] }],
  });
  const server = serveBuiltDocs(undefined, localPage);
  try {
    const browser = await openOwnedPreviewBrowser({
      root, enginePath: browserPath(), url: new URL("/yampdf/es/playground/", server.url).href,
      profilePrefix: "docs-handoff-recovery-", width: 900, height: 900, noSandbox: process.platform === "linux",
      defaultEvaluateTimeoutMs: 10_000, evaluateTimeoutMessage: () => "Local handoff did not settle",
      startupStderr: "capture", startupError: error => String(error),
      readyExpression: 'document.querySelector("[data-playground-copy]")?.hidden === false',
    });
    try {
      expect(await browser.client.evaluate(`(() => {
        const language = document.querySelector('[data-playground-language]');
        const link = document.querySelector('[data-playground-preview]');
        const handoff = link.closest('.playground__handoff');
        function change(value) {
          language.value = value;
          language.dispatchEvent(new Event('change'));
        }
        change('core');
        const status = document.querySelector('[data-playground-status][role=status]');
        const title = document.querySelector('[data-playground-example]').selectedOptions[0].textContent;
        if (status.textContent !== 'Rust · ' + title || document.querySelector('[data-playground-output]').closest('[aria-live], [role=status]')) {
          throw Error('SDK result should announce only the language and localized example');
        }
        const hidden = handoff.hidden && !link.hasAttribute('href');
        change('ts');
        const url = new URL(link.href);
        const restored = [hidden, handoff.hidden, url.origin, url.searchParams.get('language'), url.searchParams.get('operation')];
        const operation = document.querySelector('[data-playground-operation]');
        operation.value = 'inspect';
        operation.dispatchEvent(new Event('change'));
        const report = document.querySelector('[data-playground-output] [data-playground-report]');
        const inspectTitle = document.querySelector('[data-playground-example]').selectedOptions[0].textContent;
        if (!report || report.closest('[aria-live], [role=status]') || status.textContent !== 'PHP · ' + inspectTitle) {
          throw Error('Inspection should keep the JSON report out of the announcement');
        }
        return restored;
      })()`)).toEqual([true, false, "http://127.0.0.1:4780", "ts", "merge"]);
    } finally {
      await browser.close();
    }
  } finally {
    server.stop();
  }
});


test("published SDK recipes retain exact commands in both locales without leaking another registry", () => {
  for (const locale of ["en", "es"] as const) for (const language of ["ts", "php", "python"] as const) {
    const command = { ts: "npm install yampdf@1.2.3", php: "composer require yampdf/yampdf:1.2.3", python: "python -m pip install yampdf==1.2.3" }[language];
    const url = { ts: "https://www.npmjs.com/package/yampdf/v/1.2.3", php: "https://packagist.org/packages/yampdf/yampdf", python: "https://pypi.org/project/yampdf/1.2.3/" }[language];
    const example: PlaygroundExample = {
      operation: "merge", operationTitle: "Merge PDFs", language, languageTitle: { ts: "TypeScript", php: "PHP", python: "Python" }[language],
      example: "merge-documents", entrypoint: "yampdf", source: "merge(['first.pdf', 'second.pdf']);",
      setup: { installation: { kind: "published", version: "1.2.3", url, command }, prerequisites: [], needsWorker: false, needsBrowser: false },
      previewQuery: `?operation=merge&language=${language}&example=merge-documents&theme=brand`, executionTargets: [],
    };
    const html = renderPlayground({ locale, base: "/yampdf/", routePath: locale === "es" ? "es/playground" : "playground", examples: [example] });
    expect(html).toContain('data-sdk-setup="published"');
    expect(html).toContain(`<code>${command}</code>`);
    expect(html).toContain(`<a href="${url}">${locale === "en" ? "Published package" : "Paquete publicado"} 1.2.3</a>`);
    for (const other of ["npm install", "pip install", "composer require"]) if (!command.includes(other)) expect(html).not.toContain(other);
  }
});
