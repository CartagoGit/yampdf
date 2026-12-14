import { expect, test } from "bun:test";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildDownloadsPages } from "../src/server/build.script.ts";
import { resolvePackageIdentities } from "../../../libs/package-downloads/downloads.registry.ts";
import { selectPackageDownloads } from "../../../libs/package-downloads/downloads-query.service.ts";
import type { DownloadObservation, DownloadSnapshot } from "../../../libs/package-downloads/downloads.model.ts";
import { DownloadsView } from "../../downloads/src/components/downloads-view.component.tsx";

const root = resolve(import.meta.dir, "../../..");
const catalog = resolvePackageIdentities(root);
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

test("localized package routes consume the CLI snapshot and preserve evidence states", async () => {
  const temp = await mkdtemp(join(tmpdir(), "yampdf-docs-downloads-"));
  const file = join(temp, "snapshot.json");
  const snapshot: DownloadSnapshot = {
    schemaVersion: 1, generatedAt, requestedWindow: { start: "2026-12-01", end: day },
    packages: catalog,
    observations: [
      observation({ start: "2026-12-08", end: "2026-12-08", observedAt: "2026-12-09T01:00:00Z" }),
      observation({ status: "reportable-zero", downloads: 0, observedAt: "2026-12-09T01:00:00Z" }),
      observation({ start: "2026-12-09", end: "2026-12-09", status: "stale", downloads: 11, observedAt: "2026-12-02T01:00:00Z" }),
      observation({ start: "2026-12-07", end: "2026-12-07", status: "partial", downloads: 13, observedAt: "2026-12-10T01:00:00Z" }),
      observation({ componentId: "php", packageName: "yampdf/yampdf", registry: null,
        status: "not-yet-published", downloads: null, interval: null, start: null, end: null }),
      observation({ componentId: "project", packageName: null, registry: "github",
        level: "native-asset", assetName: "yampdf-worker-linux-x64-glibc", interval: "cumulative",
        status: "unavailable", downloads: null, start: null, end: null }),
    ],
  };
  try {
    await writeFile(file, JSON.stringify(snapshot));
    const output = join(temp, "site");
    expect(await buildDownloadsPages(root, output, "/yampdf/", file)).toBeGreaterThan(2);
    const english = await readFile(join(output, "downloads", "index.html"), "utf8");
    const spanish = await readFile(join(output, "es", "downloads", "ts", "index.html"), "utf8");
    expect(english).toContain("Reported zero");
    expect(english).toContain("Older measurement");
    expect(english).toContain("Pending publication");
    expect(english).toContain("Unavailable");
    expect(english).toContain('/yampdf/downloads/ts/');
    expect(english).toContain('data-downloads-source="/yampdf/assets/downloads-data.json"');
    expect(spanish).toContain('lang="es"');
    expect(spanish).toContain('href="/yampdf/downloads/ts/"');
    expect(spanish).toContain("Cero confirmado");
    expect(spanish).toContain('href="https://www.npmjs.com/package/yampdf"');
    expect(spanish).not.toContain("yampdf-worker-linux-x64-glibc");
    expect(await Bun.file(join(output, "assets", "downloads.ui.js")).exists()).toBe(true);
    const embedded = await Bun.file(join(output, "assets", "downloads-data.json")).json() as { snapshot: DownloadSnapshot };
    expect(embedded.snapshot).toEqual(snapshot);
    const filters = { packages: ["ts"], days: 2, version: null, registry: "npm" as const };
    const displayed = selectPackageDownloads(embedded.snapshot, filters, new Date(generatedAt));
    expect(displayed.observations.map(({ downloads }) => downloads)).toEqual([0, 11]);

    const englishView = render(h(DownloadsView, { locale: "en", prefix: "/yampdf/", snapshot, catalog, packageId: "ts" }));
    const spanishView = render(h(DownloadsView, { locale: "es", prefix: "/yampdf/", snapshot, catalog, packageId: "ts" }));
    expect(englishView).toContain("Selected window: 30 days (10 available in this snapshot)");
    expect(englishView).toContain("Coverage: 2/10 measured daily days (4 observed)");
    expect(englishView).toContain("2 measured, 1 stale, 1 partial");
    expect(englishView).toContain('datetime="2026-12-09T01:00:00Z"');
    expect(spanishView).toContain("Intervalo seleccionado: 30 días (10 disponibles en esta captura)");
    expect(spanishView).toContain("Cobertura: 2/10 días diarios medidos (4 observados)");
    expect(spanishView).toContain("2 medidos, 1 anteriores, 1 parciales");
    expect(spanishView).toContain('datetime="2026-12-09T01:00:00Z"');
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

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
