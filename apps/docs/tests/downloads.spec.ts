import { expect, test } from "bun:test";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildDocs, buildDownloadsPages } from "../src/server/build.script.ts";
import { resolveDownloadCatalog } from "../../../libs/package-downloads/downloads.registry.ts";
import type { NativeDistributionLane } from "../../../libs/package-downloads/native-distribution.service.ts";
import { selectPackageDownloads } from "../../../libs/package-downloads/downloads-query.service.ts";
import { statisticsIdentity, registryCounterUrl, type DownloadObservation, type DownloadSnapshot, type PackageIdentity, type SecondaryChannel } from "../../../libs/package-downloads/downloads.model.ts";
import { versionShares, npmVersionShares } from "../../downloads/src/components/downloads-share.component.tsx";
import { DownloadsView } from "../../downloads/src/components/downloads-view.component.tsx";
import { PREVIEW_LINK_THEMES } from "../../../libs/capabilities/preview-link.model.ts";
import { docsBrowser } from "./browser-fixture.helper.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const browserPath = docsBrowser(root);
const { catalog, nativeChannels } = resolveDownloadCatalog(root);
const npmPackage = catalog.find((item) => item.componentId === "ts")!;
const npmPackageUrl = npmPackage.publicEvidence?.installUrl ?? npmPackage.registryUrl;
const projectReleaseTag = npmPackage.projectReleaseTag;
if (!projectReleaseTag) throw new Error("Downloads browser fixture requires the current verified project release tag");
const testCatalog = catalog.map((item) => item.componentId === "ts" ? {
  ...item,
  projectReleaseTag,
  projectReleaseCommit: "a".repeat(40),
  projectReleaseIdentitySource: "verified-npm-publication" as const,
  releaseUrl: "https://github.com/CartagoGit/yampdf/releases/tag/v0.27.0",
} : item);
const day = "2026-12-10";
const generatedAt = "2026-12-11T01:00:00Z";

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

test("period shares deduplicate daily records, prefer exact coverage, and isolate npm rolling responses", () => {
  const daily = observation({ level: "version", version: "1.2.0", downloads: 4 });
  const week = observation({ ...daily, interval: "weekly", start: "2026-12-04", end: day, downloads: 19 });
  const rolling = observation({ ...daily, interval: "seven-day-version", start: null, end: null, downloads: 8, status: "partial" });
  const records = [daily, week, rolling, observation({ ...daily, interval: "cumulative", downloads: 9999 }),
    observation({ ...rolling, observedAt: "2026-12-09T01:00:00Z", version: "1.0", downloads: 330 }),
    observation({ ...rolling, version: "2.0", downloads: 0, status: "reportable-zero" })];
  expect(versionShares(records, [npmPackage], "2026-12-04", day).map(row => row.count)).toEqual([19]);
  expect(versionShares(records, [npmPackage], day, day).map(row => row.count)).toEqual([4]);
  expect(npmVersionShares(records).map(row => [row.label, row.count])).toEqual([["1.2.0", 8], ["2.0", 0]]);
});
test("bilingual C and C++ overview cards distinguish the pending core from the last verified installer", () => {
  const pendingVersion = "0.17.4";
  const historicalVersion = "0.17.3";
  const channels: NativeDistributionLane[] = ["c", "cpp"].map((id) => ({
    id,
    registry: "native-archive",
    availability: "pending-native-distribution",
    version: pendingVersion,
    componentTag: `core/v${pendingVersion}`,
    componentCommit: "a".repeat(40),
    previousPublication: {
      version: historicalVersion,
      componentTag: `core/v${historicalVersion}`,
      componentCommit: "b".repeat(40),
      target: "linux-x64-glibc",
      sha256: "c".repeat(64),
      installation: {
        url: `https://github.com/CartagoGit/yampdf/releases/tag/core/v${historicalVersion}`,
        command: "cmake -S . -B build",
      },
    },
  }));
  const locales = [
    { locale: "en", prefix: "/yampdf/", core: "Core version", pending: "Public installation pending", previous: "Last verified installer" },
    { locale: "es", prefix: "/yampdf/es/", core: "Versión del núcleo", pending: "Instalación pública pendiente", previous: "Último instalador verificado" },
  ] as const;
  for (const { locale, prefix, core, pending, previous } of locales) {
    const overview = render(h(DownloadsView, { locale, prefix, snapshot: null, catalog: [], nativeChannels: channels }));
    const cards = overview.match(/<article\b[^>]*>[\s\S]*?<\/article>/gu) ?? [];
    for (const { id } of channels) {
      const card = cards.find((article) => article.includes(`href="${prefix}downloads/${id}/"`));
      expect(card).toBeDefined();
      expect(card).toContain(`</h3><p class="downloads__package-registry">${locale === 'en' ? 'Native SDK' : 'SDK nativo'}</p>`);
      expect(card).toContain(`${core} <strong>${pendingVersion}</strong>`);
      expect(card).toContain(pending);
      expect(card).toContain(`${previous} <strong>${historicalVersion}</strong>`);
    }
  }
});

test("package cards share daily totals with the chart, order the largest stack first and keep missing days distinct", () => {
  const python = testCatalog.find(({ componentId }) => componentId === "python")!;
  const pyDay = observation({ componentId: "python", packageName: python.packageName, registry: "pypi", downloads: 28 });
  const snapshot: DownloadSnapshot = {
    schemaVersion: 1, generatedAt, requestedWindow: { start: "2026-12-01", end: day },
    packages: testCatalog.map(statisticsIdentity),
    observations: [observation({ downloads: 0, status: "reportable-zero" }),
      observation({ start: "2026-12-09", end: "2026-12-09", downloads: 100, status: "stale" })],
    registryActivity: [pyDay, { ...pyDay, downloads: 14, observedAt: "2026-12-10T23:59:00Z" }],
  };
  const page = render(h(DownloadsView, { locale: "en", prefix: "/yampdf/", catalog: testCatalog, snapshot }));
  const all = render(h(DownloadsView, {
    locale: "es", prefix: "/es/", catalog: testCatalog, snapshot, nativeChannels,
    archiveCounters: [{ languages: ["c", "cpp"], version: "0.19.8", downloads: 6, observedAt: generatedAt,
      releaseUrl: "https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.8" }],
  }));
  expect(all).toContain('data-sdk="c"');
  expect(all).toContain('data-sdk="cpp"');
  expect(all).toContain("Sin contador público para este paquete");
  expect(all.match(/data-archive-count="6"/gu)).toHaveLength(1);
  expect(all.indexOf('data-archive-count="6"')).toBeLessThan(all.indexOf('data-downloads-daily-total="28"'));
  expect(all).not.toContain('data-package-count="go"');
  expect(all).not.toContain('data-package-count="java"');
  expect(page).toContain('data-downloads-daily-total="28"');
  expect(page).toContain('data-package-count="python">28</strong>');
  expect(page).toContain('data-package-count="ts">0</strong>');
  expect(page).not.toContain('data-package-count="java"');
  expect(page).toContain('Days with data: 1/10');
  expect(page).toContain('data-series-total="python">28</strong>');
  expect(page.indexOf('data-series-total="python"')).toBeLessThan(page.indexOf('data-series-total="ts"'));
  expect(page).toContain('data-series="python" data-series-color="1"');
});

test("registry totals have their own denominator and stay available without daily samples", () => {
  const totals = ["ruby", "dotnet"].map((id, i) => {
    const item = testCatalog.find(entry => entry.componentId === id)!;
    return observation({ componentId: id, registry: i ? "nuget.org" : "rubygems", packageName: item.packageName,
      interval: "cumulative", downloads: i ? 331 : 416, start: null, end: null, completeThrough: null, confirmedCompleteDays: [] });
  });
  const snapshot: DownloadSnapshot = {
    schemaVersion: 1, generatedAt, requestedWindow: { start: "2026-12-01", end: day },
    packages: testCatalog.map(statisticsIdentity), observations: [observation({})],
    registryCounters: [...totals, { ...totals[0]!, downloads: 200, observedAt: "2026-12-01T04:00:00Z" }],
  };
  for (const locale of ["en", "es", "fr", "pt"] as const) {
    const page = (packageId?: string) => render(h(DownloadsView, { locale, prefix: "/", catalog: testCatalog, snapshot, packageId }));
    const overview = page();
    expect(overview).toContain('data-downloads-daily-total="17"');
    expect(overview).toContain('data-share-mode="period"');
    expect(overview).toContain('data-share-option="cumulative"');
    for (const item of totals) {
      expect(overview).toContain(`data-package-count="${item.componentId}">${item.downloads}</strong>`);
      const detail = page(item.componentId);
      expect(detail).not.toContain('data-downloads-daily-total');
      expect(detail).toContain('data-share-mode="cumulative"');
      expect(detail).toContain(`data-share-total="${item.downloads}"`);
    }
  }
});

test("localized package routes consume the CLI snapshot and preserve evidence states", async () => {
  const temp = await mkdtemp(join(tmpdir(), "yampdf-docs-downloads-"));
  const file = join(temp, "snapshot.json");
  const php = testCatalog.find(({ componentId }) => componentId === "php")!;
  const ruby = testCatalog.find(({ componentId }) => componentId === "ruby")!;
  const packagistSource = registryCounterUrl("packagist", php.packageName!, php.currentVersion!)!;
  const rubySource = registryCounterUrl("rubygems", ruby.packageName!, ruby.currentVersion!)!;
  const packagist = observation({ componentId: "php", packageName: php.packageName, registry: "packagist",
    interval: "cumulative", downloads: 25, status: "counter-reset", counterReset: { previous: 44, current: 25 },
    start: null, end: null, completeThrough: null, confirmedCompleteDays: [],
    provenance: { source: "packagist", url: packagistSource, responseSha256: "d".repeat(64), retrievedAt: generatedAt } });
  const rubygems = observation({ ...packagist, componentId: "ruby", packageName: ruby.packageName, registry: "rubygems",
    downloads: 33, status: "measured", counterReset: undefined,
    provenance: { source: "rubygems", url: rubySource, responseSha256: "e".repeat(64), retrievedAt: generatedAt } });
  const secondSeries: PackageIdentity = {
    ...npmPackage,
    componentId: "test-daily",
    title: "Test SDK",
    packageName: "test-daily-package",
    publicEvidence: undefined,
  };
  const snapshot: DownloadSnapshot = {
    schemaVersion: 1, generatedAt, requestedWindow: { start: "2026-12-01", end: day },
    packages: [...testCatalog, secondSeries].map(statisticsIdentity),
    registryCounters: [packagist, rubygems, {
      ...rubygems, level: "version", version: ruby.currentVersion, downloads: 12,
      status: "counter-reset", counterReset: { previous: 23, current: 12 },
    }],
    observations: [
      observation({ interval: "seven-day-version", level: "version", version: "0.12.3", observedAt: "2026-12-09T01:00:00Z", start: null, end: null,
        completeThrough: null, confirmedCompleteDays: [], downloads: 4, status: "partial" }),
      observation({ componentId: secondSeries.componentId, packageName: secondSeries.packageName, downloads: 5,
        start: "2026-12-08", end: "2026-12-08", observedAt: "2026-12-09T01:00:00Z" }),
      observation({ start: "2026-12-08", end: "2026-12-08", observedAt: "2026-12-09T01:00:00Z",
        provenance: { source: "npm", url: "https://api.npmjs.org/downloads/point/2026-12-08:2026-12-08/yampdf", responseSha256: "b".repeat(64), retrievedAt: generatedAt } }),
      observation({ status: "reportable-zero", downloads: 0, observedAt: "2026-12-09T01:00:00Z" }),
      observation({ start: "2026-12-09", end: "2026-12-09", status: "stale", downloads: 11, observedAt: "2026-12-02T01:00:00Z" }),
      observation({ start: "2026-12-07", end: "2026-12-07", status: "partial", downloads: 13, observedAt: "2026-12-10T01:00:00Z" }),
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
    expect(english).toContain('data-package-count="ruby">33</strong>');
    expect(english).toContain('data-package-count="php">25</strong>');
    expect(english).not.toContain('data-package-count="ruby">12</strong>');
    expect(spanishOverview).toContain('data-package-count="ts">17</strong>');
    expect(spanishOverview).toContain('Días con datos: 2/10');
    expect(english).toContain("Reported zero");
    expect(english).toContain("Older measurement");
    expect(english).toContain("Cumulative registry counter");
    const spanishPhp = await readFile(join(output, "es", "downloads", "php", "index.html"), "utf8");
    expect(spanishPhp).toContain("Contador acumulado del registro");
    expect(spanishPhp).toContain(packagistSource);
    const englishRuby = await readFile(join(output, "downloads", "ruby", "index.html"), "utf8");
    expect(englishRuby).toContain(rubySource);
    expect(englishRuby).toContain('data-downloads-observation="version"');
    expect(english).toContain("Unavailable");
    expect(english).toContain("Project release files");
    expect(english).toContain("Cumulative release counter");
    expect(english).toContain("Response SHA-256");
    expect(english).toContain("Package activity");
    expect(english).toContain('data-day="2026-12-08" data-count="22"');
    expect(english).toContain('data-series="ts" data-series-color="0" data-series-count="17"');
    expect(english).toContain('data-series="test-daily" data-series-color="9" data-series-count="5"');
    expect(english).toContain('/yampdf/downloads/ts/');
    expect(english).toContain('data-downloads-source="/yampdf/assets/downloads-data.json"');
    expect(spanish).toContain('lang="es"');
    expect(spanish).toContain('href="/yampdf/downloads/ts/"');
    expect(spanish).toContain("Cero confirmado");
    expect(spanishOverview).toContain("Actividad de paquetes");
    expect(english).toContain('href="/yampdf/downloads/c/"');
    expect(spanishOverview).toContain('href="/yampdf/es/downloads/cpp/"');
    const coreVersion = catalog.find(({ componentId }) => componentId === "core")?.releasedVersion;
    expect(coreVersion).toBeTruthy();
    for (const [locale, directory, headings, pending, lastInstaller] of [
      ["en", ["downloads"], ["C · Native SDK", "C++ · Native SDK"], "A verified public installer for this SDK is pending.", "Last verified installer"],
      ["es", ["es", "downloads"], ["C · SDK nativo", "C++ · SDK nativo"], "La instalación pública verificada de este SDK está pendiente.", "Último instalador verificado"],
    ] as const) {
      for (const [lane, heading] of [["c", headings[0]], ["cpp", headings[1]]] as const) {
        const native = await readFile(join(output, ...directory, lane, "index.html"), "utf8");
        expect(native).toContain(`lang="${locale}"`);
        expect(native).toContain(`data-native-sdk="${lane}"`);
        expect(native).toContain(heading);
        const channel = nativeChannels.find(({ id }) => id === lane);
        expect(channel).toBeDefined();
        const installer = channel?.availability === "verified-publication" ? channel : channel?.previousPublication;
        if (installer) {
          expect(native).toContain(installer.installation.url);
          expect(native).toContain(installer.sha256);
          expect(native).toContain(`-DYAMPDF_CONSUMER_LANGUAGE=${lane === "cpp" ? "CXX" : "C"}`);
        }
        if (channel?.availability === "verified-publication") {
          expect(native).not.toContain(pending);
          expect(native).not.toContain(lastInstaller);
        } else {
          expect(native).toContain(pending);
          if (installer) expect(native).toContain(`${lastInstaller} <strong>${installer.version}</strong>`);
        }
        expect(native).toContain(`/releases/tag/core%2Fv${coreVersion}`);
        expect(native).not.toContain('data-downloads-table="assets"');
        expect(native).not.toContain("yampdf-worker-linux-x64-glibc");
        expect(native).toContain("downloads.ui.js");
        expect(native).toContain(`data-package="${lane}"`);
      }
    }
    expect(spanish).toContain("Archivos del release del proyecto");
    expect(spanish).toContain(`href="${npmPackageUrl}"`);
    expect(spanish).toContain("yampdf-worker-linux-x64-glibc");
    expect(spanish).toContain('data-downloads-table="assets"');
    expect(spanish).toContain('<span>20</span><span>10</span><span>0</span>');
    expect(spanish).toContain('data-day="2026-12-08" data-count="17"');
    expect(spanish).toContain('data-day="2026-12-09" data-count="missing"');
    expect(spanish).toContain('data-day="2026-12-10" data-count="0"');
    expect(spanish).toContain('aria-label="10 dic 2026 · 0"');
    expect(spanish).not.toContain('data-downloads-combined-total');
    expect(await Bun.file(join(output, "assets", "downloads.ui.js")).exists()).toBe(true);
    const embedded = await Bun.file(join(output, "assets", "downloads-data.json")).json() as { snapshot: DownloadSnapshot };
    expect(embedded.snapshot).toEqual(snapshot);
    const filters = { packages: ["ts"], days: 2, version: null, registry: "npm" as const };
    const displayed = selectPackageDownloads(embedded.snapshot, filters, new Date(generatedAt));
    expect(displayed.observations.map(({ interval, downloads }) => [interval, downloads])).toEqual([["seven-day-version", 4], ["daily", 0], ["daily", 11]]);

    const overviewView = render(h(DownloadsView, { locale: "en", prefix: "/yampdf/", snapshot, catalog: testCatalog }));
    const englishView = render(h(DownloadsView, { locale: "en", prefix: "/yampdf/", snapshot, catalog: testCatalog, packageId: "ts" }));
    const spanishView = render(h(DownloadsView, { locale: "es", prefix: "/yampdf/", snapshot, catalog: testCatalog, packageId: "ts" }));
    expect(overviewView).toContain("Registry packages and native SDK status.");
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
    expect(englishView).toContain("2 measured, 1 stale, 2 partial");
    expect(englishView).toContain('datetime="2026-12-09T01:00:00Z"');
    expect(spanishView).toContain("Intervalo seleccionado: 30 días (10 disponibles en esta captura)");
    expect(spanishView).toContain("Cobertura: 2/10 días del registro medidos (4 observados)");
    expect(spanishView).toContain(`Los contadores siguientes pertenecen al release del proyecto ${projectReleaseTag}.`);
    expect(spanishView).toContain("Detalles de evidencia");
    expect(spanishView).toContain("2 medidos, 1 anteriores, 2 parciales");
    expect(spanishView).toContain('datetime="2026-12-09T01:00:00Z"');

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
      const enginePath = browserPath();
      for (const [width, route, locale] of [[1440, "downloads/", "en"], [1024, "es/downloads/", "es"], [320, "es/downloads/", "es"], [390, "es/downloads/", "es"], [390, "es/downloads/ts/", "es"], [1440, "downloads/ts/", "en"]] as const) {
        const browser = await openOwnedPreviewBrowser({
          root, enginePath, url: new URL(`/yampdf/${route}`, server.url).href, profilePrefix: "docs-downloads-",
          width, height: 920, noSandbox: process.platform === "linux", defaultEvaluateTimeoutMs: 5_000,
          evaluateTimeoutMessage: (_expression, milliseconds) => `Downloads evaluation timed out after ${milliseconds} ms`,
          startupStderr: "capture",
          startupError: (error, w, h, diagnostics) => `Downloads failed at ${w}x${h}: ${error}\n${diagnostics}`,
          readyExpression: 'Boolean(document.querySelector(".downloads__filters select:not(:disabled)"))',
        });
        try {
          const overview = route.endsWith("downloads/");
          expect(await browser.client.evaluate(`(async () => {
            const download = document.querySelector('.downloads');
            const initiallyOpen = [...download.querySelectorAll('details.downloads__disclosure[open]')]
              .map(section => section.classList.contains('downloads__package-overview'));
            for (const section of download.querySelectorAll('details[data-downloads-section]:not([open])')) section.querySelector('summary').click();
            await new Promise(resolve => setTimeout(resolve, 300));
            const total = document.querySelector('[data-downloads-daily-total]');
            const box = total?.getBoundingClientRect();
            const images = [...document.querySelectorAll('.downloads__chart img')];
            const pills = [...document.querySelectorAll('.downloads__languages button[data-sdk] img')];
            await Promise.all([...images, ...pills].map(image => image.decode()));
            const artwork = [...images, ...pills].every(image => {
              const style = getComputedStyle(image);
              return new URL(image.src).origin === location.origin && image.naturalWidth > 0
                && style.filter === 'none' && style.maskImage === 'none' && style.opacity === '1'
                && style.backgroundColor === 'rgb(248, 250, 252)'
                && parseFloat(style.height) - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) >= 24
                && parseFloat(style.width) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) >= 24;
            });
            return { locale:document.documentElement.lang, total:total?.dataset.downloadsDailyTotal, initiallyOpen,
              withinViewport:!!box && box.top >= 0 && box.bottom <= innerHeight,
              fits:document.documentElement.scrollWidth <= document.documentElement.clientWidth,
              localIcons:images.length === 1 && artwork,
              hasPills:pills.length > 0,
              detailsOpen:document.querySelector('.downloads__coverage').open,
              registrySection:!!document.querySelector('[data-downloads-section="registry"]'),
              assetSection:!!document.querySelector('[data-downloads-section="assets"]'),
              assetRows:document.querySelectorAll('[data-downloads-table="assets"] tbody tr').length,
              sourceLinks:document.querySelectorAll('[data-downloads-table="assets"] .downloads__source-link').length,
              packageCard:!!document.querySelector('.downloads__package-card') };
          })()`)).toEqual({ locale, total: overview ? "22" : "17", initiallyOpen: overview ? [true] : [],
            withinViewport: true, fits: true, localIcons: true, hasPills: overview, detailsOpen: false,
            registrySection: true, assetSection: true, assetRows: 2, sourceLinks: 1, packageCard: overview });
          if (overview && (width === 1440 || width === 390)) {
            const switchShares = (mode: string) => browser.client.evaluate(`(async () => {
              document.querySelector('[data-share-option="${mode}"]').click();
              await new Promise(resolve => requestAnimationFrame(resolve));
              const share = document.querySelector('.downloads__share');
              return [share.dataset.shareMode, share.dataset.shareTotal,
                document.querySelector('[data-downloads-daily-total]').dataset.downloadsDailyTotal,
                [...share.querySelectorAll('button strong')].map(node => node.textContent)];
            })()`);
            expect(await switchShares("cumulative")).toEqual(["cumulative", "58", "22", ["33", "25"]]);
            expect(await switchShares("period")).toEqual(["period", "22", "22", ["17", "5"]]);
            const geometry = await browser.client.evaluate(`(() => {
              const bars = document.querySelector('.downloads__chart').getBoundingClientRect();
              const share = document.querySelector('.downloads__share').getBoundingClientRect();
              const option = document.querySelectorAll('.downloads__share-list button')[1];
              option.focus();
              return [bars.top, bars.right, share.top, share.left, share.bottom, innerHeight, option.textContent];
            })()`) as [number, number, number, number, number, number, string];
            if (width === 1440) {
              expect(Math.abs(geometry[0] - geometry[2])).toBeLessThan(2);
              expect(geometry[3]).toBeGreaterThan(geometry[1]);
            }
            expect(geometry[4]).toBeLessThanOrEqual(geometry[5]);
            expect(geometry[6]).toContain("5");
            expect(await browser.client.evaluate(`document.getElementById('downloads-share-name').textContent`)).toContain("test-daily-package");
            expect(await browser.client.evaluate(`document.querySelector('.downloads__chart input[type=range]')`)).toBeNull();
            expect(await browser.client.evaluate(`document.querySelector('.downloads__ring-value strong').textContent`)).toMatch(/22[,.]7/);
            const firstChoice = await browser.client.evaluate(`(() => {
              const button = document.querySelector('.downloads__share-list button');
              const box = button.getBoundingClientRect();
              return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
            })()`) as { x: number; y: number };
            await browser.client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [firstChoice] });
            await browser.client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
            expect(await browser.client.evaluate(`document.querySelector('.downloads__share-list button').getAttribute('aria-pressed')`)).toBe("true");
            const point = (day: string) => browser.client.evaluate(`(() => {
              const bar = document.querySelector('[data-day="${day}"]');
              bar.scrollIntoView({ block: 'center' });
              const { x, y, width, height } = bar.getBoundingClientRect();
              return { x: x + width / 2, y: y + height / 2 };
            })()`) as Promise<{ x: number; y: number }>;
            const details = () => browser.client.evaluate(`(async () => {
              await new Promise(requestAnimationFrame);
              const tooltip = document.querySelector('.downloads__chart [role=tooltip]');
              return {
                visible: !tooltip.hidden,
                day: tooltip.querySelector('time').dateTime,
                rows: [...tooltip.querySelectorAll('li')].map(row => [...row.querySelectorAll('span:not([aria-hidden]), strong')].map(node => node.textContent)),
              };
            })()`);
            const measured = { visible: true, day: "2026-12-08", rows: [
              ["TypeScript/JavaScript · yampdf", "17"], ["Test · test-daily-package", "5"],
            ] };
            await browser.client.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...await point("2026-12-08") });
            expect(await details()).toEqual(measured);
            expect(await browser.client.evaluate(`document.getElementById('downloads-share-name').hidden`)).toBe(true);
            expect(await browser.client.evaluate(`(() => {
              const chart = document.querySelector('.downloads__chart');
              const bars = [...chart.querySelector('[data-day="2026-12-08"]').children].map(node => node.getBoundingClientRect());
              const dayButton = chart.querySelector('[data-day="2026-12-08"]');
              dayButton.focus({ preventScroll: true });
              return bars.length === 2 && bars[0].height > bars[1].height && Math.abs(bars[0].top - bars[1].bottom) < 1;
            })()`)).toBe(true);
            expect(await details()).toEqual(measured);
            const press = async (key: string, windowsVirtualKeyCode: number) => {
              for (const type of ["keyDown", "keyUp"]) {
                await browser.client.send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode });
              }
            };
            await press("ArrowRight", 39);
            const missing = locale === "es" ? "Sin medición reciente" : "No fresh measurement";
            const missingRows = [["TypeScript/JavaScript · yampdf", missing], ["Test · test-daily-package", missing]];
            expect(await details()).toEqual({ visible: true, day: "2026-12-09", rows: missingRows });
            expect(await browser.client.evaluate(`document.activeElement.getAttribute('aria-describedby') === 'downloads-day-details'`)).toBe(true);
            await press("Escape", 27);
            expect(await details()).toMatchObject({ visible: false });
            await browser.client.evaluate(`document.activeElement.blur()`);
            const touchPoint = await point("2026-12-10");
            await browser.client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [touchPoint] });
            await browser.client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
            expect(await details()).toEqual({ visible: true, day: "2026-12-10", rows: [
              ["TypeScript/JavaScript · yampdf", "0"], ["Test · test-daily-package", missing],
            ] });
            expect(await browser.client.evaluate(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`)).toBe(true);
            await browser.client.evaluate(`document.querySelector('.downloads__share-list button').click()`);
            expect(await details()).toMatchObject({ visible: false });
            expect(await browser.client.evaluate(`document.getElementById('downloads-share-name').hidden`)).toBe(false);
            await browser.client.evaluate(`window.scrollTo(0, 0)`);
          }
          expect(await browser.client.evaluate(`(() => {
            const tables = [...document.querySelectorAll('[data-downloads-table]')];
            const rows = tables.flatMap(table => [...table.tBodies[0].rows]);
            const fits = node => node.scrollWidth <= node.clientWidth + 1;
            const unbroken = node => {
              const range = document.createRange();
              range.selectNodeContents(node);
              const rects = [...range.getClientRects()];
              return rects.length > 0 && rects.every(rect => rect.top === rects[0].top);
            };
            const times = rows.map(row => row.cells[5].querySelector('time small'));
            const counts = rows.map(row => row.cells[3].querySelector('strong'));
            const evidence = document.querySelector('.downloads__table details');
            const narrow = matchMedia('(max-width: 60rem)').matches;
            const aligned = rows.every(row => {
              const cells = [...row.cells].map(cell => cell.getBoundingClientRect());
              return cells[2].top === cells[3].top && cells[2].right <= cells[3].left
                && (narrow ? cells[2].top > cells[0].top : cells[2].top === cells[0].top);
            });
            evidence.open = true;
            const source = evidence.closest('td');
            const result = {
              aligned,
              semantics: tables.every(table => table.role === 'table' && table.tHead.role === 'rowgroup'
                && table.tBodies[0].role === 'rowgroup' && table.tHead.rows[0].role === 'row'
                && [...table.tHead.rows[0].cells].every(cell => cell.role === 'columnheader' && cell.scope === 'col'))
                && rows.every(row => row.role === 'row' && row.cells[0].role === 'rowheader' && row.cells[0].scope === 'row'
                  && [...row.cells].slice(1).every(cell => cell.role === 'cell')),
              expanded: !narrow || source.clientWidth > source.closest('tr').clientWidth * 0.8,
              fits: tables.every(table => fits(table.parentElement)) && rows.every(row => [...row.cells].every(fits)),
              times: times.every(time => time && time.textContent.endsWith(' UTC') && unbroken(time)),
              counts: counts.every(count => count && unbroken(count)),
              measuredFirst: tables.every(table => {
                const values = [...table.tBodies[0].rows].map(row => row.cells[3].textContent);
                const missing = values.indexOf('—');
                return missing < 0 || values.slice(missing).every(value => value === '—');
              })
            };
            evidence.open = false;
            return result;
          })()`)).toEqual({ aligned: true, semantics: true, expanded: true, fits: true, times: true, counts: true, measuredFirst: true });
          if (route.endsWith("ts/")) {
            const exported = await browser.client.evaluate(`(async () => {
              let blob;
              const create = URL.createObjectURL;
              const click = HTMLAnchorElement.prototype.click;
              try {
                URL.createObjectURL = value => { blob = value; return "blob:test"; };
                HTMLAnchorElement.prototype.click = () => {};
                document.querySelector('.downloads__filters button').click();
                const data = JSON.parse(await blob.text());
                const table = document.querySelector('[data-downloads-table="registry"]');
                return {
                  displayed: [...table.querySelectorAll('tbody strong')].map(node => node.textContent),
                  exported: data.observations.filter(item => item.registry === 'npm').map(item => item.downloads)
                };
              } finally {
                URL.createObjectURL = create;
                HTMLAnchorElement.prototype.click = click;
              }
            })()`);
            expect(exported).toEqual({ displayed: ["0", "11", "17", "13", "4"], exported: [4, 17, 0, 11, 13] });
            const results = await browser.client.evaluate(`(async () => {
              const panel = document.querySelector('[data-secondary-channels="ts"]');
              panel.querySelector('summary').click();
              const selector = document.querySelector('select#theme');
              const checks = [];
              for (const option of selector.options) {
                selector.value = option.value;
                selector.dispatchEvent(new Event('change', { bubbles: true }));
                await new Promise(requestAnimationFrame);
                checks.push({ theme:document.documentElement.dataset.theme, expanded:panel.open,
                  fits:document.documentElement.scrollWidth <= document.documentElement.clientWidth,
                  channels:[...panel.querySelectorAll('dt')].map(item => item.textContent),
                  links:panel.querySelectorAll('a').length });
              }
              return checks;
            })()`);
            expect(results).toEqual(PREVIEW_LINK_THEMES.map(theme => ({
              theme, expanded: true, fits: true, channels: ["JSR", "GitHub Packages"], links: 0,
            })));
          }
          if (route.endsWith("downloads/")) {
            expect(await browser.client.evaluate(`(async () => {
              const toggle = async id => {
                document.querySelector('[data-sdk="' + id + '"]').click();
                await new Promise(requestAnimationFrame);
              };
              await toggle('c');
              if (document.querySelector('.downloads__chart') || document.querySelectorAll('.downloads__package-card').length !== 1) {
                throw Error('C filter must isolate its native SDK without showing unrelated registry totals');
              }
              await toggle('cpp');
              if (document.querySelectorAll('.downloads__package-card').length !== 2) throw Error('Native multi-selection lost a package');
              await toggle('cpp');
              await toggle('c');
              const provider = [...document.querySelectorAll('.downloads__filters select')].find(el =>
                [...el.options].some(option => option.value === 'npm'));
              for (const value of ['npm', '']) {
                provider.value = value;
                provider.dispatchEvent(new Event('change', { bubbles: true }));
                await new Promise(requestAnimationFrame);
                if (value && (document.querySelectorAll('.downloads__package-card').length !== 1 ||
                  !document.querySelector('[data-package-count="ts"]'))) throw Error('Source must filter cards and counts together');
              }
              const totals = document.querySelector('.downloads__totals');
              totals.closest('details').querySelector('summary').click();
              const counts = () => [...totals.querySelectorAll('[data-registry-total]')].map(el => el.textContent).sort();
              const labels = () => [...totals.querySelectorAll('.downloads__result span')].map(el => el.textContent.trim());
              const initial = counts();
              const initialLabels = labels();
              await toggle('php');
              const php = counts();
              await toggle('ruby');
              const both = counts();
              const select = [...document.querySelectorAll('.downloads__filters select')].find(el =>
                [...el.options].some(option => option.value === '${ruby.currentVersion}'));
              select.value = '${ruby.currentVersion}';
              select.dispatchEvent(new Event('change', { bubbles: true }));
              await new Promise(requestAnimationFrame);
              const version = counts();
              const versionLabels = labels();
              const rubyCard = document.querySelector('[data-package-count="ruby"]')?.textContent;
              const filteredPhp = !!document.querySelector('[data-package-count="php"]');
              await toggle('ruby');
              const reset = counts();
              await toggle('php');
              const npmFilter = [...document.querySelectorAll('.downloads__filters select')].find(el =>
                [...el.options].some(option => option.value === "0.12.3"));
              const showVersion = async value => {
                npmFilter.value = value;
                npmFilter.dispatchEvent(new Event('change', { bubbles: true }));
                await new Promise(requestAnimationFrame);
              };
              await showVersion("0.12.3");
              const npmCount = document.querySelector('[data-package-count="ts"]');
              const npmCard = [npmCount?.textContent, npmCount?.parentElement.textContent.includes("0.12.3"),
                !!document.querySelector('[data-downloads-daily-total]')];
              await showVersion("");
              return { initial, initialLabels, php, both, version, versionLabels, reset, rubyCard, filteredPhp, npmCard };
            })()`)).toEqual({
              rubyCard: "12", filteredPhp: false, npmCard: ["4", true, false],
              initial: ["25", "33"], php: ["25"], both: ["25", "33"], version: ["12"], reset: ["25"],
              initialLabels: locale === "es"
                ? ["Contador acumulado del registro · Contador reiniciado", "Contador acumulado del registro"]
                : ["Cumulative registry counter · Counter reset", "Cumulative registry counter"],
              versionLabels: [locale === "es"
                ? "Contador acumulado del registro · Contador reiniciado" : "Cumulative registry counter · Counter reset"],
            });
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
          expect(await changeProvider("npm")).toEqual({ dailyTotal: overview ? "22" : "17", assetRows: 0 });
        } finally { await browser.close(); }
      }
      const nativeBrowser = await openOwnedPreviewBrowser({
        root, enginePath, url: new URL("/yampdf/es/downloads/cpp/", server.url).href, profilePrefix: "docs-native-sdk-",
        width: 390, height: 920, noSandbox: process.platform === "linux", defaultEvaluateTimeoutMs: 5_000,
        evaluateTimeoutMessage: (_expression, milliseconds) => `Native SDK evaluation timed out after ${milliseconds} ms`,
        startupStderr: "capture",
        startupError: (error, w, h, diagnostics) => `Native SDK page failed at ${w}x${h}: ${error}\n${diagnostics}`,
        readyExpression: 'Boolean(document.querySelector("[data-native-sdk=cpp]"))',
      });
      try {
        expect(await nativeBrowser.client.evaluate(`(() => ({
          heading:document.querySelector('[data-native-sdk] h1')?.textContent,
          fits:document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          back:document.querySelector('[data-native-sdk] .downloads__back')?.getAttribute('href'),
          hasDownloadCounts:!!document.querySelector('[data-downloads-table]')
        }))()`)).toEqual({ heading: "C++ · SDK nativo", fits: true, back: "/yampdf/es/downloads/", hasDownloadCounts: false });
      } finally { await nativeBrowser.close(); }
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
    expect(html).toContain(`href="${npmPackageUrl}"`);
    expect(html).not.toContain("Cero confirmado");
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});


test("package cards and details distinguish Git releases from verified public versions", () => {
  const versions: PackageIdentity = { ...npmPackage, published: true, currentVersion: "0.91.0", releasedVersion: "0.92.0" };
  for (const [locale, published, released, pending] of [
    ["en", "Published version", "Latest Git release", "Pending publication"],
    ["es", "Versión publicada", "Último release en Git", "Pendiente de publicar"],
  ] as const) {
    for (const packageId of [undefined, "ts"]) {
      const props = { locale, packageId, prefix: "/yampdf/", snapshot: null };
      const summarize = (item: typeof versions) => render(h(DownloadsView, { ...props, catalog: [item] }));
      const distinct = summarize(versions);
      expect(distinct).toContain(`${published} <strong>0.91.0</strong>`);
      expect(distinct).toContain(`${released} <strong>0.92.0</strong>`);

      const aligned = summarize({ ...versions, releasedVersion: versions.currentVersion });
      expect(aligned).toContain(`${published} <strong>0.91.0</strong>`);
      expect(aligned).not.toContain(released);

      const unpublished = summarize({ ...versions, published: false, currentVersion: null });
      expect(unpublished).toContain(pending);
      expect(unpublished).toContain(`${released} <strong>0.92.0</strong>`);
      expect(unpublished).not.toContain(published);
    }
  }
});

test("consumer evidence and exact publication link remain separate in both locales", () => {
  const base = { locale: "en" as const, prefix: "/yampdf/", snapshot: null, packageId: "ts" };
  const confirmed = { ...npmPackage, published: true, currentVersion: "0.99.0", publicEvidence: {
    version: "0.99.0", installUrl: "https://www.npmjs.com/package/yampdf/v/0.99.0",
    componentReleaseUrl: "https://github.com/CartagoGit/yampdf/releases/tag/ts%2Fv0.99.0",
    consumer: { sha256: "b".repeat(64), workflowUrl: "https://github.com/CartagoGit/yampdf/actions/runs/99" },
  } };
  for (const locale of ["en", "es"] as const) {
    const html = render(h(DownloadsView, { ...base, locale, catalog: [confirmed] }));
    expect(html).toContain(confirmed.publicEvidence.installUrl);
    expect(html).toContain(confirmed.publicEvidence.componentReleaseUrl);
    expect(html).toContain(confirmed.publicEvidence.consumer.workflowUrl);
    expect(html).toContain(confirmed.publicEvidence.consumer.sha256);
    expect(html).toContain(locale === "en" ? "Public installation verified" : "Instalación pública verificada");
  }
  const pending = { ...confirmed, publicEvidence: { ...confirmed.publicEvidence, consumer: null } };
  const html = render(h(DownloadsView, { ...base, catalog: [pending] }));
  expect(html).toContain(pending.publicEvidence.installUrl);
  expect(html).toContain("Public installation proof pending");
  expect(html).not.toContain("Public installation verified");
  for (const invalid of [{ ...confirmed, published: false }, { ...confirmed, currentVersion: "0.99.1" }]) {
    const invalidHtml = render(h(DownloadsView, { ...base, catalog: [invalid] }));
    expect(invalidHtml).toContain("Public installation proof pending");
    expect(invalidHtml).not.toContain(confirmed.publicEvidence.consumer.sha256);
    expect(invalidHtml).not.toContain(confirmed.publicEvidence.installUrl);
  }
});

test("secondary channel details are localized and expose only verified links", () => {
  const statuses: SecondaryChannel['status'][] = ["planned", "deferred", "absent", "unknown", "verified", "stale"];
  const channels: SecondaryChannel[] = statuses.map((status, index) => ({
    id: (["jsr", "conda-forge", "github-packages", "symfony", "laravel", "jsr"] as const)[index]!,
    title: `Fixture ${status}`,
    retrievedAt: status === "stale" ? "2026-03-01T10:20:00.000Z" : undefined,
    status,
    version: status === "verified" ? "0.99.0" : null,
    targetVersion: status === "planned" ? "0.100.0" : null,
    url: "https://example.test/channel",
    docsUrl: "https://example.test/docs",
    metric: { status: "unsupported", downloads: null },
  }));
  const phpPackage = catalog.find(({ componentId }) => componentId === "php")!;
  const packageDetails = [
    { item: { ...npmPackage, secondaryChannels: channels.slice(0, 5) }, packageId: "ts" },
    { item: { ...phpPackage, secondaryChannels: [channels[5]!] }, packageId: "php" },
  ];
  for (const [locale, heading, publishedLabel, labels] of [
    ["en", "Other distribution channels", "Published version", ["Planned", "Deferred", "Not available", "Status unknown", "Verified public channel", "Verification is out of date"]],
    ["es", "Otros canales de distribución", "Versión publicada", ["Previsto", "Aplazado", "No disponible", "Estado desconocido", "Canal público verificado", "Verificación desactualizada"]],
  ] as const) {
    const html = packageDetails.map(({ item, packageId }) => render(h(DownloadsView, { locale, prefix: "/yampdf/", snapshot: null, catalog: [item], packageId }))).join("");
    expect(html).toContain(heading);
    labels.forEach((label) => expect(html).toContain(label));
    expect(html).toContain("0.99.0");
    expect(html).toContain("0.100.0");
    expect(html).toContain("2026-03-01T10:20:00.000Z");
    expect(html).toContain(locale === "en" ? "evidence is incomplete" : "están incompletas");
    expect(html.match(/href="https:\/\/example\.test\/channel"/gu)).toHaveLength(1);
    expect(html.match(/href="https:\/\/example\.test\/docs"/gu)).toHaveLength(1);
    expect(html).toContain(publishedLabel);
    expect(html).not.toContain("npm install");
  }
});

test("native detail and overview count the shared C and C++ archive once outside all package totals", () => {
  const count = { languages: ["c", "cpp"], version: "0.19.7", downloads: 159,
    observedAt: generatedAt, releaseUrl: "https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.7" };
  for (const packageId of [undefined, "c", "cpp"]) {
    const html = render(h(DownloadsView, {
      locale: "es", prefix: "/es/", snapshot: null, catalog, nativeChannels, archiveCounters: [count], packageId,
    }));
    expect(html.match(/data-archive-count="159"/g)).toHaveLength(1);
    expect(html).toContain("C / C++");
    expect(html).not.toContain('data-downloads-daily-total="159"');
  }
});
