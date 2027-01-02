import { beforeAll, expect, test } from "bun:test";
import { PREVIEW_LINK_LOCALES } from "../../../libs/capabilities/preview-link-preferences.constant.ts";
import { destinationPages } from "../../../libs/app-shell/app-header.component.tsx";
import { docsRoutePath, docsHref } from "../../../libs/app-shell/navigation.service.ts";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BRAND_ASSET_DIRECTORY, BRAND_ASSETS, BRAND_LOGO_MAX_BYTES, brandLogoSrcSet } from "../../../libs/app-shell/brand-assets.constant.ts";
import { buildBrandLogoVariants } from "../../../libs/app-shell/brand-variants.service.ts";
import { buildDocs } from "../src/server/build.script";
import { distribution } from "../src/data/distribution.service";
import { copy } from "../src/i18n/site.constant";
import support from "../../../docs/planning/support-matrix.json";
import catalog from "../../../releases/distribution.json";
import components from "../../../releases/components.json";
import ledger from "../../../releases/state.json";

const dist = join(import.meta.dir, "../dist");

beforeAll(async () => {
  await buildDocs("/");
  await buildDocs("/yampdf");
});

test("static docs output contains all configured locales and every route", () => {
  for (const locale of PREVIEW_LINK_LOCALES) {
    const home = readFileSync(join(dist, docsRoutePath(locale, ""), "index.html"), "utf8");
    expect(home).toContain(`lang="${locale}"`);
    const cards = home.match(/<a [^>]*class="app-panel dashboard__destination"[^>]*>[\s\S]*?<\/a>/gu) ?? [];
    expect(cards).toHaveLength(destinationPages.length);
    for (const [index, [route, component]] of ([
      ["distribution", "docs"], ["playground", "preview"], ["preview", "preview"],
      ["downloads", "downloads"], ["benchmarks", "benchmarks"],
    ] as const).entries()) {
      const card = cards[index]!;
      expect(card).toContain(docsHref("/yampdf", locale, route));
      expect(card).toContain(`>v${ledger.versions[component]}<`);
    }
    expect(cards[2]).toContain(copy[locale].previewNote);
    expect(home).toContain(copy[locale].coverLead);
    expect(home).toContain(copy[locale].coverFocus);
    expect(home).toContain('class="app-shell__banner-image"');
    expect(home).toContain("data-reader-open");
    expect(home).not.toContain("127.0.0.1:4780");
    expect(existsSync(join(dist, "assets/preview/flags", locale + ".svg"))).toBe(true);
    for (const page of ["", ...destinationPages, "downloads/ruby"]) {
      const html = readFileSync(join(dist, docsRoutePath(locale, page), "index.html"), "utf8");
      const navigation = html.split('class="app-shell__navigation"')[1]!.split("</nav>")[0]!;
      expect(navigation.match(/app-shell__destination-icon/g)).toHaveLength(destinationPages.length);
      if (page === "preview") {
        expect(html).toContain("assets/studio/app.js");
        expect(html.split("assets/studio/style.css")[0]).toContain(
          '<style media="(prefers-reduced-motion: no-preference)">@view-transition { navigation: auto; }</style>',
        );
        expect(html).toContain('id="preview-content"');
        expect(html).toContain('id="appFooter"');
        expect(html).not.toContain("<iframe");
        expect(html).not.toContain("data-playground-record");
        expect(html).not.toContain("127.0.0.1:4780");
      }
      expect(navigation.match(/aria-current=/g) ?? []).toHaveLength(page ? 1 : 0);
      for (const other of PREVIEW_LINK_LOCALES.filter((target) => target !== locale)) {
        const href = docsHref("/yampdf", other, page);
        expect(html).toContain(`hreflang="${other}" href="${href}"`);
        expect(html).toContain(`data-href="${href}"`);
      }
    }
  }
  expect(existsSync(join(dist, "assets/site-controls.ui.js"))).toBe(true);
  const spanish = readFileSync(join(dist, "es/index.html"), "utf8");
  expect(spanish).toContain('lang="es"');
  expect(spanish).toContain("Documentación y herramientas");
});

test("base-path build keeps links and matrix facts inside the configured path", () => {
  const home = readFileSync(join(dist, "index.html"), "utf8");
  const matrix = readFileSync(join(dist, "distribution/index.html"), "utf8");
  expect(home).toContain("/yampdf/assets/site-controls.ui.js");
  expect(home).toContain("/yampdf/distribution/");
  expect(home).toContain("/yampdf/es/");
  expect(home).toContain('value="light"');
  expect(home).toContain('value="dark"');
  expect(home).toContain('data-theme="brand"');
  expect(home).toContain('class="app-panel dashboard__destination"');
  expect(home).toContain('/preview/');
  const controls = readFileSync(join(dist, "assets/site-controls.ui.js"), "utf8");
  expect(controls).not.toContain("data:image/webp;base64,");
  expect(readFileSync(join(dist, "assets/site.css"), "utf8")).not.toContain("counter(chapter");
  expect(matrix).toContain("linux-x64-gnu");
  expect(matrix).toContain('class="app-panel runtime-matrix__component"');
  expect(matrix).toContain("/yampdf/es/distribution/");
  expect(matrix).not.toContain("<style>");
});

test("public Docs CLI builds the shared Preact header with its configured base path", async () => {
  const repositoryRoot = join(import.meta.dir, "../../..");
  const result = spawnSync("bun", ["run", "docs:build"], {
    cwd: repositoryRoot,
    encoding: "utf8",
    env: { ...process.env, DOCS_BASE: "/yampdf/" },
    timeout: 30_000,
  });
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(0);
  expect(`${result.stdout}\n${result.stderr}`).not.toContain("ReferenceError");

  const home = readFileSync(join(dist, "index.html"), "utf8");
  expect(home).toContain('<header class="topbar app-bar app-shell__bar app-shell__bar--sticky site-header app-shell__bar--with-navigation">');
  expect(home).toContain('class="app-shell__navigation"');
  expect(home).toContain('class="app-footer app-shell__footer site-footer"');
  for (const { filename } of Object.values(BRAND_ASSETS)) {
    const source = readFileSync(join(repositoryRoot, BRAND_ASSET_DIRECTORY, filename));
    const published = readFileSync(join(dist, BRAND_ASSET_DIRECTORY, filename));
    expect(published.equals(source), filename).toBe(true);
  }
  for (const { filename, bytes } of await buildBrandLogoVariants(repositoryRoot)) {
    const published = readFileSync(join(dist, BRAND_ASSET_DIRECTORY, filename));
    expect(published.equals(bytes), filename).toBe(true);
    expect(published.byteLength, filename).toBeLessThan(BRAND_LOGO_MAX_BYTES);
  }
  for (const locale of PREVIEW_LINK_LOCALES) {
    const localePath = docsRoutePath(locale, "");
    for (const route of ["", ...destinationPages, "downloads/ts"]) {
      const page = readFileSync(join(dist, localePath, route, "index.html"), "utf8");
      const bootstrap = /<script>([\s\S]+?)<\/script>/u.exec(page);
      expect(bootstrap?.[1]).toContain("yampdf-theme");
      expect(Buffer.byteLength(bootstrap?.[1] ?? "")).toBeLessThanOrEqual(2_048);
      const [style, client] = route === "preview" ? ["studio/style.css", "studio/app.js"] : ["site.css", "site-controls.ui.js"];
      expect(page.indexOf(`href="/yampdf/assets/${style}"`)).toBeGreaterThan(bootstrap?.index ?? page.length);
      expect(page).toContain(`<script type="module" src="/yampdf/assets/${client}"></script>`);
      expect(page).toContain('href="/yampdf/assets/branding/favicon.svg"');
      expect(page).toContain('src="/yampdf/assets/branding/logo.png"');
      expect(page).toContain(`srcset="${brandLogoSrcSet("/yampdf/")}"`);
      expect(page).toContain('src="/yampdf/assets/branding/banner.png"');
    }
  }
  expect(home).toContain('class="dashboard__intro"');
  expect(home).toContain("/yampdf/assets/site.css");
});

test.each(PREVIEW_LINK_LOCALES)("shows catalog runtime and configured or planned registry evidence in %s", (locale) => {
  const languageRoot = docsRoutePath(locale, "");
  const matrix = readFileSync(join(dist, languageRoot, "distribution/index.html"), "utf8");
  expect(matrix).toContain(copy[locale].compatibility);
  const ruby = matrix.split("<tr>").find((fragment) => fragment.startsWith(`<th scope="row">${components.components.ruby.title}</th>`))?.split("</tr>")[0];
  const rubyEntry = distribution.rows.find((entry) => entry.id === "ruby");
  const rubyInstallation = rubyEntry?.installation;
  const rubyPublishedVersion = rubyEntry?.publishedVersion;
  expect(rubyInstallation).toBeDefined();
  expect(rubyPublishedVersion).toBe(ledger.publicationReceipts.ruby?.version ?? null);
  if (rubyPublishedVersion) {
    expect(ruby).toContain(`<small>${rubyPublishedVersion}</small>`);
    expect(ruby).toContain(`<span class="badge published">${copy[locale].published}</span>`);
  }
  if (rubyInstallation?.kind === "published") {
    expect(ruby).toContain(`<a href="${rubyInstallation.url}">${catalog.stagedPublishers.ruby.registry}</a>`);
    expect(ruby).toContain(`<small><code>${rubyInstallation.command}</code></small>`);
    expect(ruby).not.toContain(`<small>${copy[locale].plannedRegistry}</small>`);
  } else if (rubyInstallation?.kind === "source") {
    if (!rubyEntry?.releasedVersion) throw new Error("Source installation requires a Git-released Ruby version");
    expect(rubyInstallation.version).toBe(rubyEntry.releasedVersion);
    expect(rubyInstallation.url).toBe(`https://github.com/CartagoGit/yampdf/releases/tag/${encodeURIComponent(`ruby/v${rubyInstallation.version}`)}`);
    expect(ruby).toContain(`<td>${catalog.stagedPublishers.ruby.registry}</td>`);
    expect(ruby).not.toContain(`href="${rubyInstallation.url}"`);
    expect(ruby).not.toContain("gem install");
  } else {
    expect(ruby).toContain(`<td>${catalog.stagedPublishers.ruby.registry}</td>`);
    expect(ruby).not.toContain("gem install");
  }
  for (const id of ["go", "dotnet", "java"] as const) {
    const profile = support.runtimeVersions[id];
    const { minimum, tested } = profile;
    const floor = "legacyMinimum" in profile && profile.legacyMinimum
      ? copy[locale].runtimeLegacyMinimum
      : copy[locale].runtimeMinimum;
    expect(matrix).toContain(`<dt>${floor}</dt><dd>${minimum}</dd>`);
    for (const version of tested) expect(matrix).toContain(version);
    const component = components.components[id];
    const row = matrix.split("<tr>").find((fragment) => fragment.startsWith(`<th scope="row">${component.title}</th>`))?.split("</tr>")[0];
    expect(row).toBeDefined();
    const registry = component.registry ?? catalog.candidateFormats[id].plannedRegistry;
    const installation = distribution.rows.find((entry) => entry.id === id)?.installation;
    expect(installation).toBeDefined();
    if (installation?.kind === "published") {
      expect(row).toContain(`<a href="${installation.url}">${registry}</a>`);
      expect(row).toContain(`<small><code>${installation.command}</code></small>`);
      expect(row).not.toContain(`<small>${copy[locale].plannedRegistry}</small>`);
    } else if (component.registry) {
      expect(row).toContain(`<td>${registry}</td>`);
      expect(row).not.toContain(`<small>${copy[locale].plannedRegistry}</small>`);
    } else {
      expect(row).toContain(`<td>${registry}<small>${copy[locale].plannedRegistry}</small></td>`);
    }
  }
});
