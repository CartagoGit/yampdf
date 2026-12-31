import { existsSync } from "node:fs";
import { studioArtifactPath } from "../../benchmarks/src/data/studio-evidence.service.ts";
import { expect, test } from "bun:test";
import { PREVIEW_LINK_LOCALES } from "../../../libs/capabilities/preview-link-preferences.constant.ts";
import { docsRoutePath, docsHref } from "../../../libs/app-shell/navigation.service.ts";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { docsBrowser } from "./browser-fixture.helper.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import type { StudioData } from "../../benchmarks/src/data/studio.model.ts";
import { buildDocs } from "../src/server/build.script.ts";

const root = resolve(import.meta.dir, "../../..");
const browserPath = docsBrowser(root, existsSync(join(studioArtifactPath(root), "manifest.json")));
const base = "/yampdf/";

test("Benchmarks shares the Docs localization and consumes verified static evidence", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-benchmarks-docs-"));
  try {
    await buildDocs(base, output);
    const data = await Bun.file(join(output, "assets/benchmarks/data.json")).json() as StudioData;
    for (const locale of PREVIEW_LINK_LOCALES) {
      const route = docsRoutePath(locale, "benchmarks") + "/";
      const page = await Bun.file(join(output, route, "index.html")).text();
      const alternateLinks: Array<{ href: string | null; locale: string | null }> = [];
      const alternateChoices: Array<{ href: string | null; locale: string | null }> = [];
      const documentLocales: Array<string | null> = [];
      const selectedLocales: Array<string | null> = [];
      await new HTMLRewriter()
        .on("html", {
          element: (html) => { documentLocales.push(html.getAttribute("lang")); },
        })
        .on('link[rel="alternate"]', {
          element: (link) => { alternateLinks.push({ href: link.getAttribute("href"), locale: link.getAttribute("hreflang") }); },
        })
        .on("#lang option[selected]", {
          element: (option) => { selectedLocales.push(option.getAttribute("value")); },
        })
        .on("#lang option[data-href]", {
          element: (option) => { alternateChoices.push({ href: option.getAttribute("data-href"), locale: option.getAttribute("value") }); },
        })
        .transform(new Response(page)).text();
      expect(documentLocales).toEqual([locale]);
      expect(selectedLocales).toEqual([locale]);
      const expectedAlternate = PREVIEW_LINK_LOCALES.filter((target) => target !== locale)
        .map((target) => ({ href: docsHref(base, target, "benchmarks"), locale: target }));
      expect(alternateLinks).toEqual(expectedAlternate);
      expect(alternateChoices).toEqual(expectedAlternate);
      expect(page).toContain(`href="${base + route}" aria-current="page"`);
      expect(page).toContain(`data-source="${base}assets/benchmarks/data.json"`);
      expect(page).toContain(`src="${base}assets/benchmarks/studio.ui.js"`);
      expect(page).not.toContain("http://127.0.0.1:4780/");
    }
    if (data.status === "missing") return;
    if (data.comparisons.length === 0) throw new Error("Verified Studio data contains no comparisons.");
    const comparison = data.comparisons.find(({ current, language }) => current && language === "javascript")
      ?? data.comparisons.find(({ current }) => current) ?? data.comparisons[0]!;
    const pythonComparison = data.comparisons.find(({ current, language }) => current && language === "python");
    const pythonPackageRecords = pythonComparison ? pythonComparison.comparisonSetKey === null ? [pythonComparison] : data.comparisons.filter((item) => item.current
      && item.status === "comparable" && item.language === pythonComparison.language
      && item.workloadId === pythonComparison.workloadId
      && item.comparisonSetKey === pythonComparison.comparisonSetKey) : [];
    const pythonPackageCount = new Set(pythonPackageRecords
      .map((item) => `${item.right.library}@${item.right.version}`)).size;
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
      const enginePath = browserPath();
      for (const { width, route, locale } of [
        { width: 320, route: "es/benchmarks/", locale: "es" },
        { width: 390, route: "es/benchmarks/", locale: "es" },
        { width: 1024, route: "benchmarks/", locale: "en" },
        { width: 1440, route: "benchmarks/", locale: "en" },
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
            canonicalWorkload: document.querySelector('[data-testid=bench-studio-record-status]').dataset.workloadId,
            firstSummaryVisible: (() => { const r = document.querySelector('.bench-studio__metric-card').getBoundingClientRect(); return Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) >= 48; })(),
          }))()`)).toEqual({ locale, language: comparison.language, workload: comparison.workloadId, fitsViewport: true,
            canonicalWorkload: comparison.workloadId, firstSummaryVisible: true });
          if (width <= 560) {
            expect(await browser.client.evaluate(`(() => {
              const selection = document.querySelector(".bench-studio__selection");
              const record = document.querySelector(".bench-studio__record");
              const task = document.querySelector("#bench-workload");
              const button = task.closest('.dd').querySelector('[role=combobox]');
              const value = button.querySelector('.dd-value');
              const bounds = value.getBoundingClientRect();
              return {
                fullTask: value.textContent === task.selectedOptions[0].textContent &&
                  value.scrollWidth <= value.clientWidth && value.scrollHeight <= value.clientHeight,
                picker: button.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)),
                separated: record.getBoundingClientRect().top - selection.getBoundingClientRect().bottom >= 12,
                inset: [selection, record].every(panel => parseFloat(getComputedStyle(panel).paddingLeft) >= 12),
              };
            })()`)).toEqual({ fullTask: true, picker: true, separated: true, inset: true });
          }
          const metricKeys = ["wallMs", "cpuMs", "peakProcessTreeBytes", "scratchBytes", "outputBytes"] as const;
          const measured = metricKeys.filter((key) => [comparison.left, comparison.right].some((side) =>
            side.observations.some((sample) => Number.isFinite(sample[key]))));
          expect(await browser.client.evaluate(`(() => {
            const regions = [...document.querySelectorAll('.bench-studio__table-scroll, .bench-coverage__scroll')];
            const cells = [...document.querySelectorAll('.bench-studio__table-scroll tbody tr:first-child td')];
            const table = document.querySelector('.bench-studio__table-scroll [role=table]');
            const headers = table?.querySelectorAll('[role=rowgroup] [role=row] [role=columnheader][scope=col]');
            return {
              semantics: headers?.length === cells.length + 1 && cells.every(cell =>
                cell.matches('[role=cell]') && cell.parentElement.matches('[role=rowgroup] [role=row]') &&
                cell.parentElement.querySelector('[role=rowheader][scope=row]')),
              aligned: [...document.querySelectorAll('.bench-studio__table-scroll tbody tr')].every(row => {
                const right = (el) => el.getBoundingClientRect().right;
                const top = (el) => el.getBoundingClientRect().top;
                const [label, ...values] = row.children;
                return values.every(cell => [1, 2].every(i => {
                  const value = cell.children[i];
                  const name = label.children[i];
                  return Math.abs(innerWidth <= 850 ? right(value) - right(name) : top(value) - top(name)) < 1;
                }));
              }),
              overflow: regions.filter(region => region.scrollWidth > region.clientWidth).length,
              pairedMetrics: cells.filter(cell => cell.children.length === 3 && cell.lastElementChild.textContent).length,
            };
          })()`)).toEqual({ overflow: 0, semantics: comparison.status === "comparable", aligned: true, pairedMetrics: comparison.status === "comparable" ? measured.length : 0 });
          if (width > 850 && comparison.status === "comparable") {
            expect(await browser.client.evaluate(`(() => {
              const row = document.querySelector('.bench-studio__table-scroll tbody tr');
              const [label, ...cells] = row.children;
              const name = label.children[1];
              const value = cells[0].children[2];
              const original = [name.textContent, value.textContent];
              try {
                name.textContent = 'YamPdf with an exceptionally long library name';
                value.textContent = '1 234 567 890 123 456 789 bytes';
                const top = el => el.getBoundingClientRect().top;
                return cells.every(cell => [1, 2].every(i =>
                  Math.abs(top(label.children[i]) - top(cell.children[i])) < 1
                )) && row.scrollWidth <= row.clientWidth;
              } finally {
                [name.textContent, value.textContent] = original;
              }
            })()`)).toBe(true);
          }
          const fallbackMetricTop = await browser.client.evaluate(`(async () => {
            document.documentElement.style.setProperty('--font-ui', '"DejaVu Sans", sans-serif');
            document.documentElement.style.setProperty('--font-display', 'serif');
            await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
            return document.querySelector('.bench-studio__metric-card').getBoundingClientRect().top;
          })()`);
          expect(fallbackMetricTop).toBeLessThanOrEqual(800);
          if (pythonComparison) {
            const pythonSelection = await browser.client.evaluate(`(async () => {
              const select = document.querySelector('#bench-language');
              select.value = 'python';
              select.dispatchEvent(new Event('change', { bubbles: true }));
              await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
              const record = document.querySelector('[data-testid=bench-studio-record-status]');
              const metric = document.querySelector('.bench-studio__metric-card').getBoundingClientRect();
              const url = new URL(location.href);
              return { language: select.value, workload: document.querySelector('#bench-workload').value,
                canonicalWorkload: record.dataset.workloadId, profileId: record.dataset.profileId,
                sourceVisible: document.body.innerText.includes(${JSON.stringify(locale === "es" ? "Paquete candidato" : "Candidate build")}),
                firstSummaryVisible: Math.min(metric.bottom, innerHeight) - Math.max(metric.top, 0) >= 48,
                packageOptions: document.querySelectorAll('[data-testid=bench-studio-package-selector] input[type=checkbox]').length,
                canonicalQuery: url.searchParams.get('workload') === ${JSON.stringify(pythonComparison.workloadId)}
                  && url.searchParams.get('comparison') === ${JSON.stringify(pythonComparison.key)}
                  && (url.searchParams.get('alternatives')?.split(',') ?? [url.searchParams.get('alternative')]).includes(${JSON.stringify(`${pythonComparison.right.library}@${pythonComparison.right.version}`)}),
                fitsViewport: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
            })()`);
            expect(pythonSelection).toEqual({ language: 'python', workload: pythonComparison.workloadId,
              canonicalWorkload: pythonComparison.workloadId, profileId: pythonComparison.profileTitle,
              sourceVisible: true, firstSummaryVisible: true, packageOptions: pythonPackageCount, canonicalQuery: true, fitsViewport: true });
            expect(await browser.client.evaluate('document.querySelector(".bench-studio__metric-card").getBoundingClientRect().top')).toBeLessThanOrEqual(800);
            const legacySelection = await browser.client.evaluate(`(async () => {
              const url = new URL(location.href);
              url.searchParams.delete('alternatives');
              url.searchParams.set('alternative', ${JSON.stringify(`${pythonComparison.right.library}@${pythonComparison.right.version}`)});
              history.pushState(history.state, '', url);
              window.dispatchEvent(new PopStateEvent('popstate'));
              await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
              return { language: document.querySelector('#bench-language').value,
                checked: [...document.querySelectorAll('[data-testid=bench-studio-package-selector] input[type=checkbox]')].filter(input => input.checked).length,
                package: document.querySelector('[data-testid=bench-studio-package-selector] input:checked')?.value ?? null };
            })()`);
            expect(legacySelection).toEqual({ language: 'python', checked: 1,
              package: `${pythonComparison.right.library}@${pythonComparison.right.version}` });
            expect(await browser.client.evaluate(`(async () => {
              const select = document.querySelector('#bench-language');
              select.value = ${JSON.stringify(comparison.language)};
              select.dispatchEvent(new Event('change', { bubbles: true }));
              await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
              return new URL(location.href).searchParams.get('comparison');
            })()`)).toBe(comparison.key);
          }
          await browser.client.evaluate("document.querySelector('#bench-language + [role=combobox]').focus()");
          await browser.client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
          await browser.client.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
          expect(await browser.client.evaluate("document.activeElement?.matches('#bench-workload + [role=combobox]')")).toBe(true);
          for (const [key, code, expanded] of [["ArrowDown", 40, "true"], ["Escape", 27, "false"]] as const) {
            await browser.client.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: code });
            await browser.client.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: code });
            expect(await browser.client.evaluate("document.activeElement?.getAttribute('aria-expanded')")).toBe(expanded);
          }
          await browser.client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
          await browser.client.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
          expect(await browser.client.evaluate("document.activeElement?.matches('[data-testid=bench-studio-package-selector] input[type=checkbox]')")).toBe(true);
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
          const current = data.comparisons.filter(({ current }) => current);
          // Reopening the same record preserves its page. Changing the record resets it.
          let activeKey = comparison.key;
          for (const item of current) {
            const expectedVisual = activeKey === item.key && item.visuals[1] ? item.visuals[1] : item.visuals[0];
            const result = await browser.client.evaluate(`(async () => {
              const actions = [...document.querySelectorAll('.bench-coverage__action')];
              const button = actions.find(node => !node.closest('details') && node.getClientRects().length &&
                node.dataset.comparisonKey === ${JSON.stringify(item.key)});
              if (!button) return null;
              button.click();
              const details = document.querySelector('[data-testid=bench-studio-record-status]');
              for (let frame = 0; frame < 60; frame++) {
                if (document.activeElement === details && details.dataset.comparisonKey === ${JSON.stringify(item.key)} &&
                  document.querySelector('#bench-workload').value === ${JSON.stringify(item.workloadId)} &&
                  details.dataset.workloadId === ${JSON.stringify(item.workloadId)}) break;
                await new Promise(requestAnimationFrame);
              }
              return {
                focused: document.activeElement === details, rendered: details.dataset.comparisonKey,
                selected: new URL(location.href).searchParams.get('comparison'),
                visiblePage: document.querySelector('.bench-studio__visual-pair img')?.getAttribute('src') ?? null,
                clippedBars: [...document.querySelectorAll('.bench-studio__chart-row, .bench-studio__speed-bar-row')].filter(row => {
                  const [label, track, value] = [...row.children].map(node => node.getBoundingClientRect());
                  const bounds = row.getBoundingClientRect();
                  return track.width < 32 || label.right > value.left || label.left < bounds.left - 1 ||
                    value.right > bounds.right + 1 || row.scrollWidth > row.clientWidth + 1;
                }).length,
                runCount: document.querySelectorAll('.bench-studio__chart-measure').length,
                workload: document.querySelector('#bench-workload').value,
                noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
              };
            })()`);
            expect(result).toMatchObject({ focused: true, rendered: item.key, selected: item.key, workload: item.workloadId, noOverflow: true,
              clippedBars: 0,
              runCount: item.status === 'comparable' ? item.left.observations.length : 0,
              visiblePage: expectedVisual ? `${base}assets/benchmarks/evidence/${expectedVisual.left}` : null,
            });
            activeKey = item.key;
          }
          if (width <= 560) {
            expect(await browser.client.evaluate(`(async () => {
              const share = document.querySelector('[data-testid="bench-studio-copy-selection"]');
              const position = () => {
                const { x, y, width, height } = share.getBoundingClientRect();
                return [x, y + scrollY, width, height];
              };
              const before = position();
              Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => {} } });
              share.click();
              await new Promise(requestAnimationFrame);
              return document.querySelector(".bench-studio__share [role=status]")?.textContent.length > 0
                && position().every((value, i) => value === before[i]);
            })()`)).toBe(true);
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
}, process.env.YAMPDF_BENCHMARK_ARTIFACT ? 120_000 : 30_000);
