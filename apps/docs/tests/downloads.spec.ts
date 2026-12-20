import { expect, test } from "bun:test";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildDocs, buildDownloadsPages } from "../src/server/build.script.ts";
import { resolvePackageIdentities } from "../../../libs/package-downloads/downloads.registry.ts";
import { selectPackageDownloads } from "../../../libs/package-downloads/downloads-query.service.ts";
import type { DownloadObservation, DownloadSnapshot } from "../../../libs/package-downloads/downloads.model.ts";
import { DownloadsView } from "../../downloads/src/components/downloads-view.component.tsx";
import { ensureTestChrome } from "../../../libs/native/chrome-toolchain.helper.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const catalog = resolvePackageIdentities(root);
const projectReleaseTag = catalog.find((item) => item.componentId === "ts")?.projectReleaseTag;
if (!projectReleaseTag) throw new Error("Downloads browser fixture requires the current verified project release tag");
const testCatalog = catalog.map((item) => item.componentId === "ts" ? {
  ...item,
  projectReleaseTag,
  projectReleaseCommit: "a".repeat(40),
  projectReleaseIdentitySource: "verified-npm-publication" as const,
  releaseUrl: "https://github.com/CartagoGit/yampdf/releases/tag/v0.27.0",
} : item);
const generatedAt = new Date().toISOString();
const daysAgo = (days: number) => new Date(Date.parse(generatedAt) - days * 86_400_000).toISOString();
const day = daysAgo(1).slice(0, 10);

function observation(changes: Partial<DownloadObservation>): DownloadObservation {
  return {
    componentId: "ts", packageName: "yampdf", version: null,
    level: "package", assetName: null, registry: "npm", status: "measured",
    downloads: 17, unit: "downloads", interval: "daily",
    start: day, end: day, observedAt: generatedAt, completeThrough: day,
    confirmedCompleteDays: [day], coverage: "Test provider range", provenance: null, note: null,
    ...changes,
  };
}

test("localized package routes consume the CLI snapshot and preserve evidence states", async () => {
  const temp = await mkdtemp(join(tmpdir(), "yampdf-docs-downloads-"));
  const file = join(temp, "snapshot.json");
  const snapshot: DownloadSnapshot = {
    schemaVersion: 1, generatedAt, requestedWindow: { start: daysAgo(10).slice(0, 10), end: day },
    packages: testCatalog,
    observations: [
      observation({ start: daysAgo(3).slice(0, 10), end: daysAgo(3).slice(0, 10), observedAt: daysAgo(2),
        provenance: { source: "npm", url: `https://api.npmjs.org/downloads/point/${daysAgo(3).slice(0, 10)}:${daysAgo(3).slice(0, 10)}/yampdf`, responseSha256: "b".repeat(64), retrievedAt: generatedAt } }),
      observation({ status: "reportable-zero", downloads: 0, observedAt: daysAgo(2) }),
      observation({ start: daysAgo(2).slice(0, 10), end: daysAgo(2).slice(0, 10), status: "stale", downloads: 11, observedAt: daysAgo(9) }),
      observation({ start: daysAgo(4).slice(0, 10), end: daysAgo(4).slice(0, 10), status: "partial", downloads: 13, observedAt: daysAgo(1) }),
      observation({ componentId: "php", packageName: "yampdf/yampdf", registry: null,
        status: "not-yet-published", downloads: null, interval: null, start: null, end: null }),
      observation({ componentId: "project", packageName: null, registry: "github", sourceReleaseTag: projectReleaseTag,
        level: "native-asset", assetName: "yampdf-worker-linux-x64-glibc", interval: "cumulative",
        status: "measured", downloads: 42, start: null, end: null,
        provenance: { source: "github", url: "https://api.github.com/repos/CartagoGit/yampdf/releases/assets/123", responseSha256: "c".repeat(64), retrievedAt: generatedAt } }),
      observation({ componentId: "project", packageName: null, registry: "github", sourceReleaseTag: projectReleaseTag,
        level: "native-asset", assetName: "yampdf-worker-linux-arm64-glibc", interval: "cumulative",
        status: "unavailable", downloads: null, start: null, end: null }),
    ],
  };
  try {
    await writeFile(file, JSON.stringify(snapshot));
    const output = join(temp, "site");
    await buildDocs("/yampdf/", output);
    expect(await buildDownloadsPages(root, output, "/yampdf/", file)).toBeGreaterThan(2);
    const english = await readFile(join(output, "downloads", "index.html"), "utf8");
    const spanishOverview = await readFile(join(output, "es", "downloads", "index.html"), "utf8");
    const spanish = await readFile(join(output, "es", "downloads", "ts", "index.html"), "utf8");
    expect(english).toContain("Reported zero");
    expect(english).toContain("Older measurement");
    expect(english).toContain("Pending publication");
    expect(english).toContain("Unavailable");
    expect(english).toContain("Project release files");
    expect(english).toContain("Cumulative release counter");
    expect(english).toContain("Response SHA-256");
    expect(english).toContain("Package activity");
    expect(english).toContain('/yampdf/downloads/ts/');
    expect(english).toContain('data-downloads-source="/yampdf/assets/downloads-data.json"');
    expect(spanish).toContain('lang="es"');
    expect(spanish).toContain('href="/yampdf/downloads/ts/"');
    expect(spanish).toContain("Cero confirmado");
    expect(spanishOverview).toContain("Actividad de paquetes");
    expect(spanish).toContain("Archivos del release del proyecto");
    expect(spanish).toContain('href="https://www.npmjs.com/package/yampdf"');
    expect(spanish).toContain("yampdf-worker-linux-x64-glibc");
    expect(spanish).toContain('data-downloads-table="assets"');
    expect(spanish).not.toContain('data-downloads-combined-total');
    expect(await Bun.file(join(output, "assets", "downloads.ui.js")).exists()).toBe(true);
    const embedded = await Bun.file(join(output, "assets", "downloads-data.json")).json() as { snapshot: DownloadSnapshot };
    expect(embedded.snapshot).toEqual(snapshot);
    const filters = { packages: ["ts"], days: 2, version: null, registry: "npm" as const };
    const displayed = selectPackageDownloads(embedded.snapshot, filters, new Date(generatedAt));
    expect(displayed.observations.map(({ downloads }) => downloads)).toEqual([0, 11]);

    const overviewView = render(h(DownloadsView, { locale: "en", prefix: "/yampdf/", snapshot, catalog: testCatalog }));
    const englishView = render(h(DownloadsView, { locale: "en", prefix: "/yampdf/", snapshot, catalog: testCatalog, packageId: "ts" }));
    const spanishView = render(h(DownloadsView, { locale: "es", prefix: "/yampdf/", snapshot, catalog: testCatalog, packageId: "ts" }));
    expect(overviewView).toContain("Registry package status and package details.");
    expect(overviewView).toContain("Package activity");
    expect(overviewView).toContain('class="app-panel downloads__package-card"');
    expect(overviewView).toContain('class="app-action downloads__detail-link"');
    const unpublished = render(h(DownloadsView, {
      locale: "en", prefix: "/yampdf/", snapshot: null,
      catalog: [{ ...testCatalog[0]!, componentId: "candidate", title: "Go SDK candidate", registry: "go-modules", packageName: null, currentVersion: null, published: false, registryUrl: null }],
    }));
    expect(unpublished.match(/Go SDK candidate/gu)).toHaveLength(1);
    expect(overviewView).toContain("View package activity");
    expect(overviewView).toContain('data-downloads-section="registry"');
    expect(overviewView).toContain('data-downloads-section="assets"');
    expect(overviewView).toContain("GitHub reports a separate cumulative counter for each file");
    expect(overviewView).not.toContain('data-downloads-combined-total');
    expect(englishView).toContain("Selected window: 30 days (10 available in this snapshot)");
    expect(englishView).toContain("Coverage: 2/10 measured registry days (4 observed)");
    expect(englishView).toContain("Project release files");
    expect(englishView).toContain("project release file");
    expect(englishView).toContain("42");
    expect(englishView).not.toContain("data-downloads-combined-total");
    expect(englishView).toContain("2 measured, 1 stale, 1 partial");
    const expiredView = render(h(DownloadsView, { locale: "en", prefix: "/yampdf/", snapshot: { ...snapshot, generatedAt: daysAgo(3) }, catalog: testCatalog, packageId: "ts" }));
    expect(expiredView).toContain("This snapshot is out of date.");
    expect(expiredView).toContain("0/10 measured registry days (4 observed)");
    expect(expiredView).not.toContain('data-downloads-daily-total');
    expect(englishView).toContain(`datetime="${daysAgo(2)}"`);
    expect(spanishView).toContain("Intervalo seleccionado: 30 días (10 disponibles en esta captura)");
    expect(spanishView).toContain("Cobertura: 2/10 días del registro medidos (4 observados)");
    expect(spanishView).toContain(`Los contadores siguientes pertenecen al release del proyecto ${projectReleaseTag}.`);
    expect(spanishView).toContain("Detalles de evidencia");
    expect(spanishView).toContain("2 medidos, 1 anteriores, 1 parciales");
    expect(spanishView).toContain(`datetime="${daysAgo(2)}"`);

    const server = Bun.serve({
      hostname: "127.0.0.1", port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (!path.startsWith("/yampdf/")) return new Response(null, { status: 404 });
        const content = Bun.file(join(output, path.slice("/yampdf/".length), path.endsWith("/") ? "index.html" : ""));
        return await content.exists() ? new Response(content) : new Response(null, { status: 404 });
      },
    });
    try {
      const enginePath = ensureTestChrome(root);
      for (const [width, route, locale] of [[1440, "downloads/", "en"], [390, "es/downloads/", "es"], [390, "es/downloads/ts/", "es"]] as const) {
        const browser = await openOwnedPreviewBrowser({
          root, enginePath, url: new URL(`/yampdf/${route}`, server.url).href, profilePrefix: "docs-downloads-",
          width, height: 920, noSandbox: process.platform === "linux", defaultEvaluateTimeoutMs: 5_000,
          evaluateTimeoutMessage: (_expression, milliseconds) => `Downloads evaluation timed out after ${milliseconds} ms`,
          startupStderr: "capture",
          startupError: (error, w, h, diagnostics) => `Downloads failed at ${w}x${h}: ${error}\n${diagnostics}`,
          readyExpression: 'Boolean(document.querySelector(".downloads__filters select:not(:disabled)"))',
        });
        try {
          expect(await browser.client.evaluate(`(() => {
            const total = document.querySelector('[data-downloads-daily-total]');
            const box = total?.getBoundingClientRect();
            return { locale:document.documentElement.lang, total:total?.dataset.downloadsDailyTotal,
              withinViewport:!!box && box.top >= 0 && box.bottom <= innerHeight,
              fits:document.documentElement.scrollWidth <= document.documentElement.clientWidth,
              detailsOpen:document.querySelector('.downloads__coverage').open,
              registrySection:!!document.querySelector('[data-downloads-section="registry"]'),
              assetSection:!!document.querySelector('[data-downloads-section="assets"]'),
              assetRows:document.querySelectorAll('[data-downloads-table="assets"] tbody tr').length,
              sourceLinks:document.querySelectorAll('[data-downloads-table="assets"] .downloads__source-link').length,
              packageCard:!!document.querySelector('.downloads__package-card') };
          })()`)).toEqual({ locale, total: "17", withinViewport: true, fits: true, detailsOpen: false,
            registrySection: true, assetSection: true, assetRows: 2, sourceLinks: 1, packageCard: route.endsWith("downloads/") });
          if (route.endsWith("downloads/ts/")) {
            const exported = await browser.client.evaluate(`(async () => {
              let reportBlob;
              const createObjectURL = URL.createObjectURL;
              const click = HTMLAnchorElement.prototype.click;
              try {
                URL.createObjectURL = blob => { reportBlob = blob; return createObjectURL(blob); };
                HTMLAnchorElement.prototype.click = function() {};
                document.querySelector('.downloads__filters button').click();
                const report = JSON.parse(await reportBlob.text());
                return { packageRows: report.observations.length, packageCoverage: report.coverage.sources.npm.observations,
                  assetRows: report.relatedReleaseAssets.observations.length,
                  assetCoverage: report.relatedReleaseAssets.coverage.sources.github.observations,
                  assetTag: report.relatedReleaseAssets.filters.sourceReleaseTag };
              } finally { URL.createObjectURL = createObjectURL; HTMLAnchorElement.prototype.click = click; }
            })()`);
            expect(exported).toEqual({ packageRows: 4, packageCoverage: 4, assetRows: 2, assetCoverage: 2, assetTag: projectReleaseTag });
          }
          const changeProvider = (provider: string) => browser.client.evaluate(`(async () => {
            const select = [...document.querySelectorAll('.downloads__filters select')]
              .find(select => [...select.options].some(option => option.value === 'github'));
            select.value = ${JSON.stringify(provider)};
            select.dispatchEvent(new Event('change', { bubbles: true }));
            await new Promise(requestAnimationFrame);
            return { dailyTotal:document.querySelector('[data-downloads-daily-total]')?.dataset.downloadsDailyTotal ?? null,
              assetRows:document.querySelectorAll('[data-downloads-table="assets"] tbody tr').length };
          })()`);
          expect(await changeProvider("github")).toEqual({ dailyTotal: null, assetRows: 2 });
          expect(await changeProvider("npm")).toEqual({ dailyTotal: "17", assetRows: 0 });
        } finally { await browser.close(); }
      }
    } finally { server.stop(true); }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}, 30_000);

test("missing download evidence keeps localized package navigation and links usable", async () => {
  const temp = await mkdtemp(join(tmpdir(), "yampdf-docs-no-downloads-"));
  try {
    await buildDownloadsPages(root, temp, "/yampdf/", join(temp, "missing.json"));
    const html = await readFile(join(temp, "es", "downloads", "ts", "index.html"), "utf8");
    expect(html).toContain("no hay una captura de descargas verificada");
    expect(html).toContain('href="/yampdf/es/downloads/"');
    expect(html).toContain('href="https://www.npmjs.com/package/yampdf"');
    expect(html).not.toContain("Cero confirmado");
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
