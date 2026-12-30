import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describeSiteApps, readSiteAppVersions, verifyBuiltAppRoutes, type SiteAppVersions } from "../src/data/app-versions.service";

import { PROFILE_LINKS } from "../../../libs/app-shell/owner-profiles.ui";
import { buildDocs } from "../src/server/build.script";

const revision = "a".repeat(40);
const versions = { preview: "0.12.3", docs: "0.1.1", benchmarks: "0.1.7", downloads: "0.1.13" };

test("the built site describes each application at its independent version including browser Preview", () => {
  const manifest = describeSiteApps(revision, "0.45.0", versions);
  expect(manifest).toEqual({
    schemaVersion: 1,
    revision,
    projectVersion: "0.45.0",
    applications: {
      docs: { component: "docs", version: "0.1.1", routes: { en: "", es: "es", fr: "fr", pt: "pt" } },
      distribution: { component: "docs", version: "0.1.1", routes: { en: "distribution", es: "es/distribution", fr: "fr/distribution", pt: "pt/distribution" } },
      preview: { component: "preview", version: "0.12.3", routes: { en: "preview", es: "es/preview", fr: "fr/preview", pt: "pt/preview" } },
      playground: { component: "preview", version: "0.12.3", routes: { en: "playground", es: "es/playground", fr: "fr/playground", pt: "pt/playground" } },
      benchmarks: { component: "benchmarks", version: "0.1.7", routes: { en: "benchmarks", es: "es/benchmarks", fr: "fr/benchmarks", pt: "pt/benchmarks" } },
      downloads: { component: "downloads", version: "0.1.13", routes: { en: "downloads", es: "es/downloads", fr: "fr/downloads", pt: "pt/downloads" } },
    },
  });
});

test("historical builds without a Docs release keep the project version", () => {
  const { benchmarks, downloads } = versions;
  const manifest = describeSiteApps(revision, "0.45.0", { benchmarks, downloads });
  expect(manifest.applications.docs.version).toBe(manifest.projectVersion);
  expect(manifest.applications.playground.version).toBe(manifest.projectVersion);
  expect(manifest.applications.playground.component).toBe("docs");
  expect(manifest.applications.preview.component).toBe("docs");
  expect(manifest.applications.distribution.version).toBe(manifest.projectVersion);
});

test("the manifest rejects invalid versions and a nonmatching source revision", async () => {
  expect(() => describeSiteApps(revision, "0.45.0", { ...versions, preview: "" })).toThrow("version for preview");
  expect(() => describeSiteApps(revision, "dev", versions)).toThrow("version for project");
  expect(() => describeSiteApps(revision, "0.45.0", { ...versions, docs: "" })).toThrow("version for docs");
  expect(() => describeSiteApps(revision, "0.45.0", { ...versions, downloads: "" })).toThrow("version for downloads");
  const root = join(import.meta.dir, "../../..");
  const actual = Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: root }).stdout.toString().trim();
  expect((await readSiteAppVersions(root, actual)).revision).toBe(actual);
  await expect(readSiteAppVersions(root, revision)).rejects.toThrow("requested build revision");
});

test("every advertised route needs a nonempty page in the static artifact", async () => {
  const root = await mkdtemp(join(tmpdir(), "yampdf-site-app-versions-"));
  const manifest = describeSiteApps(revision, "0.45.0", versions);
  const routes = Object.values(manifest.applications).flatMap(({ routes }) => Object.values(routes));
  try {
    await Promise.all(routes.map(async (route) => {
      const directory = join(root, route);
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, "index.html"), route === "es/downloads" ? "" : "YamPdf");
    }));
    await expect(verifyBuiltAppRoutes(root, manifest)).rejects.toThrow("/es/downloads");
    await writeFile(join(root, "es/downloads/index.html"), "YamPdf");
    await verifyBuiltAppRoutes(root, manifest);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("the built site serves the matching manifest and labels in every locale", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-site-app-manifest-"));
  try {
    await buildDocs("/yampdf", output);
    const manifest: SiteAppVersions = await Bun.file(join(output, "app-versions.json")).json();
    expect(manifest).toEqual(await readSiteAppVersions(join(import.meta.dir, "../../..")));
    for (const [key, app] of Object.entries(manifest.applications)) {
      for (const route of Object.values(app.routes)) {
        const pages = key === "downloads" ? [route, route + "/ts"] : [route];
        for (const path of pages) {
          const html = await Bun.file(join(output, path, "index.html")).text();
          const footer = html.slice(html.lastIndexOf("<footer"), html.lastIndexOf("</footer>"));
          const { component } = app;
          expect(footer).toContain(`/releases/tag/${component}/v${app.version}`);
          expect(footer).toContain(` v${app.version}<a`);
          expect(footer).toContain(`YamPdf v${manifest.projectVersion}<a`);
          for (const link of PROFILE_LINKS) expect(footer).toContain(`href="${link.href}"`);
        }
      }
    }
    for (const [locale, label] of [["en", "Site build versions"], ["es", "Versiones del sitio"]] as const) {
      const home = await Bun.file(join(output, manifest.applications.docs.routes[locale], "index.html")).text();
      expect(home).toContain(label);
      expect(home).toContain('href="/yampdf/app-versions.json"');
      expect(home).toContain(`v${manifest.applications.docs.version}`);
      expect(home).toContain(`v${manifest.applications.benchmarks.version}`);
      expect(home).toContain(`v${manifest.applications.downloads.version}`);
    }
  } finally {
    await rm(output, { force: true, recursive: true });
  }
});
