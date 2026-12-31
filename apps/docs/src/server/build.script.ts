import { cp, copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { render } from "preact-render-to-string";
import { h, type ComponentChildren } from "preact";
import { compile } from "sass";
import { PreviewGuide } from "../components/preview-guide.component";
import { buildPreviewClient } from "../../../preview/src/server/client-build.service.ts";
import { DocsThemeBootstrap, SiteLayout, SiteVersions } from "../components/site-layout.component";
import { BRAND_ASSET_DIRECTORY, BRAND_ASSETS } from "../../../../libs/app-shell/brand-assets.constant.ts";
import { buildBrandLogoVariants } from "../../../../libs/app-shell/brand-variants.service.ts";
import { StudioView } from "../../../benchmarks/src/components/studio-view.component";
import { readStudioNativeCapacity, readStudioSnapshot, studioArtifactPath } from "../../../benchmarks/src/data/studio-evidence.service";
import { readBenchmarkFile } from "../../../../libs/benchmark-contract/artifacts/verify.service.ts";
import { DownloadsView, downloadsPackageId, type DownloadsData } from "../../../downloads/src/components/downloads-view.component.tsx";
import { downloadsCopy } from "../../../downloads/src/components/downloads-copy.constant.ts";
import { readDownloadSnapshot } from "../../../../libs/package-downloads/downloads-cli.service.ts";
import { resolveDownloadCatalog } from "../../../../libs/package-downloads/downloads.registry.ts";
import { HomePage } from "../components/home-page.component";
import { DistributionPage } from "../components/distribution-page.component";
import { resolveDocsDistributionContext, type DocsDistributionContext } from "../data/distribution-ledger.service";
import { type SiteAppVersions, readSiteAppVersions, verifyBuiltAppRoutes } from "../data/app-versions.service";
import { playgroundDesigns } from "../data/playground-designs.service";
import { playgroundInputNames, playgroundInputs, readPlaygroundInputs } from "../data/playground-inputs.service.ts";
import { playgroundOutputKey, playgroundWorkerSha256, verifyPlaygroundOutputs } from "../data/playground-output.service";
import { PREVIEW_LINK_LOCALES } from "../../../../libs/capabilities/preview-link-preferences.constant.ts";
import { copy, type Locale } from "../i18n/site.constant";
import { resolvePackageDistributions } from "../../../../libs/package-downloads/downloads.registry.ts";
import { compileCapabilityCatalog } from "../../../../libs/capabilities/capability-compiler.service.ts";
import { galleryExample, nativeExamples } from "../data/playground-native.service";
import corpus from "../../../../fixtures/image-corpus/manifest.json";
import { createPreviewLinkQuery } from "../../../../libs/capabilities/preview-link.model.ts";
import { selectSdkExecution } from "../../../../libs/capabilities/sdk-execution.model.ts";
import { PlaygroundPage, PreviewPage, type PlaygroundExample, type PlaygroundResult } from "../components/playground-page.component";
import { DOCS_PAGES, docsBasePath, docsHref, docsRoutePath } from "../../../../libs/app-shell/navigation.service.ts";

const appRoot = resolve(import.meta.dir, "../..");
const defaultOutput = join(appRoot, "dist");
const runtimeNames = { gcc: "GCC", gpp: "G++", rustc: "Rust", ruby: "Ruby", bun: "Bun", node: "Node.js", python: "Python", php: "PHP", go: "Go", java: "Java", dotnet: ".NET" };

async function buildThemeBootstrap(): Promise<string> {
  const bundle = await Bun.build({
    entrypoints: [join(appRoot, "src/client/site-theme-bootstrap.ui.ts")],
    format: "iife",
    target: "browser",
    minify: true,
  });
  const [bootstrap] = bundle.outputs;
  if (!bundle.success || !bootstrap || bundle.outputs.length !== 1) throw new Error("Could not build the Docs theme bootstrap");
  return (await bootstrap.text()).replace(/<\/script/giu, "<\\/script");
}

async function writePage(output: string, route: string, page: ComponentChildren, themeBootstrap: string, versions: SiteAppVersions): Promise<void> {
  const html = render(h(SiteVersions.Provider, { value: versions }, h(DocsThemeBootstrap.Provider, { value: themeBootstrap }, page)));
  const directory = join(output, route);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "index.html"), `<!doctype html>${html}`);
}

export async function buildDownloadsPages(
  repositoryRoot: string,
  siteOutput: string,
  base: string,
  snapshotPath = resolve(repositoryRoot, process.env.YAMPDF_DOWNLOADS_SNAPSHOT ?? "data/package-downloads/latest.json"),
  themeBootstrap?: string,
  resolvedCatalog?: ReturnType<typeof resolveDocsDistributionContext>["downloadCatalog"],
  versions?: SiteAppVersions,
): Promise<number> {
  const appVersions = versions ?? await readSiteAppVersions(repositoryRoot);
  const themeScript = themeBootstrap ?? await buildThemeBootstrap();
  const { catalog, nativeChannels } = resolvedCatalog ?? resolveDownloadCatalog(repositoryRoot);
  const snapshot = await readDownloadSnapshot(snapshotPath).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") console.warn("Package downloads snapshot rejected", error.message);
    return null;
  });
  const data: DownloadsData = { catalog, snapshot, nativeChannels };
  const assets = join(siteOutput, "assets");
  await mkdir(assets, { recursive: true });
  await writeFile(join(assets, "downloads-data.json"), JSON.stringify(data));
  const client = await Bun.build({
    entrypoints: [join(repositoryRoot, "apps/downloads/src/client/downloads.ui.tsx")],
    outdir: assets,
    target: "browser",
    minify: true,
  });
  if (!client.success) throw new Error("Could not build package download controls");

  const packageIds = catalog.filter((item) => item.registry && downloadsPackageId(item.componentId)).map(({ componentId }) => componentId);
  let routes = 0;
  for (const locale of PREVIEW_LINK_LOCALES) {
    const prefix = docsHref(base, locale);
    const route = docsRoutePath(locale, DOCS_PAGES.downloads);
    for (const packageId of [undefined, ...packageIds, ...nativeChannels.map(({ id }) => id)]) {
      const routePath = packageId ? `${route}/${packageId}` : route;
      const native = nativeChannels.find(({ id }) => id === packageId);
      const title = native ? downloadsCopy[locale].nativeLanguageNames[native.id] ?? native.id
        : packageId ? catalog.find(({ componentId }) => componentId === packageId)?.title : downloadsCopy[locale].title;
      const view = h(DownloadsView, { locale, prefix, ...data, ...(packageId && { packageId }) });
      const page = h(SiteLayout, {
        locale, base, routePath, title: `YamPdf · ${title}`,
        children: [
          h("div", {
            "data-downloads-source": `${base}assets/downloads-data.json`,
            "data-locale-prefix": prefix,
            "data-package": packageId,
          }, view),
          h("script", { src: `${base}assets/downloads.ui.js`, type: "module" }),
        ],
      });
      await writePage(siteOutput, routePath, page, themeScript, appVersions);
      routes += 1;
    }
  }
  return routes;
}

export async function buildBenchmarksPages(
  repositoryRoot: string,
  output: string,
  base: string,
  themeBootstrap?: string,
  releasedProject?: DocsDistributionContext["releasedProject"],
  versions?: SiteAppVersions,
): Promise<number> {
  const appVersions = versions ?? await readSiteAppVersions(repositoryRoot);
  const themeScript = themeBootstrap ?? await buildThemeBootstrap();
  const [snapshot, native] = await Promise.all([
    readStudioSnapshot(studioArtifactPath(repositoryRoot)), readStudioNativeCapacity(repositoryRoot, releasedProject),
  ]);
  const data = { ...snapshot.data, nativeCapacity: native?.data };
  const assets = join(output, "assets/benchmarks");
  const assetUrl = `${base}assets/benchmarks/`;
  const proofOutput = join(assets, "evidence");
  await mkdir(proofOutput, { recursive: true });
  await writeFile(join(assets, "data.json"), JSON.stringify(data));

  if (native) {
    const nativeOutput = join(proofOutput, "native");
    await mkdir(nativeOutput, { recursive: true });
    for (const { receipt } of native.data.records) {
      await writeFile(join(nativeOutput, receipt.path), await readBenchmarkFile(native.root, receipt));
    }
  }

  if (snapshot.evidence) {
    await writeFile(join(proofOutput, "manifest.json"), JSON.stringify(snapshot.evidence));
    for (const { files } of snapshot.evidence.records) {
      for (const receipt of files) {
        const bytes = await readBenchmarkFile(snapshot.root, receipt);
        if (!receipt.path.endsWith(".json") && !(receipt.path.endsWith(".png")
          && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))) {
          throw new Error(`The static site cannot serve benchmark evidence type ${receipt.path}.`);
        }
        const target = join(proofOutput, receipt.path);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, bytes);
      }
    }
  }

  const client = await Bun.build({
    entrypoints: [join(repositoryRoot, "apps/benchmarks/src/client/studio.ui.tsx")],
    outdir: assets,
    target: "browser",
    minify: true,
  });
  if (!client.success) throw new Error("Could not build benchmark controls");
  for (const locale of PREVIEW_LINK_LOCALES) {
    const routePath = docsRoutePath(locale, DOCS_PAGES.benchmarks);
    const page = h(SiteLayout, {
      locale, base, routePath, title: `YamPdf · ${copy[locale].navBenchmarks}`,
      children: [
        h("div", {
          id: "benchmark-studio",
          "data-source": `${assetUrl}data.json`,
          "data-asset-base": `${assetUrl}evidence/`,
        }, h(StudioView, { locale, assetBase: `${assetUrl}evidence/`, data })),
        h("script", { src: `${assetUrl}studio.ui.js`, type: "module" }),
      ],
    });
    await writePage(output, routePath, page, themeScript, appVersions);
  }
  return PREVIEW_LINK_LOCALES.length;
}

async function buildStudio(root: string, output: string, nativeGallery: boolean): Promise<void> {
  const preview = join(root, "apps/preview");
  const directory = join(output, "assets/studio");
  const { bundle, style } = await buildPreviewClient(join(preview, "src/client"));
  await mkdir(join(directory, "preview-chunks"), { recursive: true });
  await Promise.all(bundle.outputs.map(async asset => {
    await writeFile(join(directory, asset.path), new Uint8Array(await asset.arrayBuffer()));
  }));
  // Load only the selected preprocessor, on demand.
  // Bun 1.4.3 omits a CommonJS interop helper in the IIFE output for Dart Sass.
  const worker = await Bun.build({
    entrypoints: ["sass", "less"].map(name => join(preview, `src/browser/studio-${name}.worker.ts`)),
    outdir: directory,
    target: "browser",
    format: "esm",
    minify: true,
  });
  if (!worker.success) throw new Error("Could not build the studio stylesheet compilers");
  const css = style.css.replace(/url\((["']?)(?:\.|)\/branding\/cartago-current\.svg\1\)/g, 'url("../branding/cartago-current.svg")');
  await writeFile(join(directory, "style.css"), css);
  if (nativeGallery) {
    const { buildStudioPdfs } = await import("./studio-pdf.service.ts");
    await buildStudioPdfs(directory);
  } else {
    await writeFile(join(directory, "gallery.json"), "{}");
  }
}

async function buildReader(repositoryRoot: string, assets: string): Promise<void> {
  const preview = join(repositoryRoot, "apps/preview");
  const pdfjs = join(preview, "node_modules/pdfjs-dist");
  const adapter = process.env.YAMPDF_BROWSER_WASM;
  if (adapter) {
    const bytes = await readFile(adapter);
    if (!WebAssembly.validate(bytes)) throw new Error("Invalid YamPdf browser adapter");
    await writeFile(join(assets, "yampdf.wasm"), bytes);
  }
  const bundle = await Bun.build({
    entrypoints: [join(appRoot, "src/client/reader.ui.ts"), join(preview, "src/client/pdfview.ui.ts"),
      ...(adapter ? [join(preview, "src/browser/inspect.worker.ts")] : [])],
    naming: "[name].[ext]",
    outdir: assets,
    target: "browser",
    minify: true,
  });
  if (!bundle.success) throw new Error("Could not bundle the shared PDF reader");
  await mkdir(join(assets, "pdfjs"), { recursive: true });
  await Promise.all([
    copyFile(join(pdfjs, "build/pdf.worker.min.mjs"), join(assets, "pdf.worker.js")),
    copyFile(join(pdfjs, "LICENSE"), join(assets, "pdfjs/LICENSE")),
    ...["cmaps", "standard_fonts", "iccs", "wasm"].map((directory) =>
      cp(join(pdfjs, directory), join(assets, "pdfjs", directory), { recursive: true })),
  ]);
}

export async function buildDocs(
  docsBase = process.env.DOCS_BASE ?? "/",
  output = defaultOutput,
  { localStudio = false, nativeGallery = Boolean(process.env.DOCS_PLAYGROUND_REVISION) }: { localStudio?: boolean; nativeGallery?: boolean } = {},
): Promise<void> {
  const base = docsBasePath(docsBase);
  const repositoryRoot = resolve(appRoot, "../..");
  const distributionLedgerRevision = process.env.DOCS_DISTRIBUTION_LEDGER_SHA || undefined;
  const appVersions = await readSiteAppVersions(repositoryRoot, process.env.DOCS_SOURCE_REVISION, distributionLedgerRevision);
  const distributionContext = resolveDocsDistributionContext(
    repositoryRoot,
    appVersions.revision,
    distributionLedgerRevision,
  );
  const installations = Object.fromEntries(
    distributionContext.packageDistributions.map(({ identity, installation }) => [identity.componentId, installation]),
  );
  const catalog = await compileCapabilityCatalog(repositoryRoot, { installations });
  const playgroundRevision = process.env.DOCS_PLAYGROUND_REVISION;
  const playgroundOutputs = playgroundRevision
    ? await verifyPlaygroundOutputs(
        join(repositoryRoot, ".cache/yampdf/docs-playground-output", playgroundRevision),
        playgroundRevision,
        catalog,
        await playgroundWorkerSha256(repositoryRoot),
      )
    : null;
  const styles = compile(join(appRoot, "src/styles/base.scss")).css;
  const logoVariants = await buildBrandLogoVariants(repositoryRoot);
  await rm(output, { recursive: true, force: true });
  const brandingOutput = join(output, BRAND_ASSET_DIRECTORY);
  await mkdir(brandingOutput, { recursive: true });
  await Promise.all(Object.values(BRAND_ASSETS).map(({ filename }) =>
    copyFile(join(repositoryRoot, BRAND_ASSET_DIRECTORY, filename), join(brandingOutput, filename))));
  await Promise.all(logoVariants.map(({ filename, bytes }) => writeFile(join(brandingOutput, filename), bytes)));
  await cp(join(repositoryRoot, "assets/languages"), join(output, "assets/languages"), { recursive: true });
  const flagOutput = join(output, "assets/preview/flags");
  await mkdir(flagOutput, { recursive: true });
  for (const locale of PREVIEW_LINK_LOCALES) {
    await copyFile(join(repositoryRoot, "assets/preview/flags", `${locale}.svg`), join(flagOutput, `${locale}.svg`));
  }
  const downloadsStyles = compile(join(repositoryRoot, "apps/downloads/src/styles/downloads.scss")).css;
  const studioStyles = compile(join(repositoryRoot, "apps/benchmarks/src/styles/studio.scss")).css;
  await writeFile(join(output, "assets/site.css"), `${styles}
${downloadsStyles}
${studioStyles}`);
  const assetPath = `${base}assets/playground-output/`;
  if (playgroundOutputs) {
    const directory = join(output, "assets/playground-output");
    await mkdir(directory);
    const inputs = await readPlaygroundInputs(repositoryRoot);
    for (const key of ["first", "second"] as const) await writeFile(join(directory, playgroundInputNames[key]), inputs[key]);
    await writeFile(join(directory, "NOTICE.txt"), [
      corpus.license,
      ...corpus.sources.map((source) => `${source.creator}: ${source.license} (${source.source})`),
      "",
    ].join("\n"));
    await writeFile(join(directory, "LICENSE"), await readFile(join(repositoryRoot, "LICENSE")));
    for (const { entry, output: result, thumbnail, secondPart } of playgroundOutputs.values()) {
      await writeFile(join(directory, entry.output.name), result);
      if (entry.secondPart && secondPart) await writeFile(join(directory, entry.secondPart.name), secondPart);
      if (entry.thumbnail && thumbnail) await writeFile(join(directory, entry.thumbnail.name), thumbnail);
    }
  }
  await buildReader(repositoryRoot, join(output, "assets"));
  await buildStudio(repositoryRoot, output, nativeGallery);
  await writeFile(join(output, "assets/studio/capabilities.json"), JSON.stringify(catalog));
  const controls = await Bun.build({
    entrypoints: [join(appRoot, "src/client/site-controls.ui.ts")],
    splitting: true,
    format: "esm",
    outdir: join(output, "assets"),
    minify: true,
  });
  if (!controls.success) throw new Error("Could not build docs controls");
  const themeScript = await buildThemeBootstrap();

  const languages = new Map(catalog.languages.map(({ id, title }) => [id, title]));
  for (const [id, { title }] of Object.entries(nativeExamples)) languages.set(id, title);
  const playgroundExamples: PlaygroundExample[] = [];
  for (const operation of catalog.operations) {
    if (operation.available === false) continue;
    const executionTargets = catalog.languages
      .filter(({ id }) => selectSdkExecution(catalog, id, operation.id).ok)
      .map(({ id, title }) => ({ id, title }));
    const variants: Array<typeof operation.examples[number] | typeof playgroundDesigns[number]> = [...operation.examples];
    if (operation.id === "render") variants.push(...playgroundDesigns);
    for (const [id, title] of languages) {
      const language = { id, title };
      for (const example of variants) {
        const design = "job" in example ? example : undefined;
        const generated = galleryExample(catalog, language.id, operation.id, design, installations, distributionContext.downloadCatalog.nativeChannels);
        if (!generated) continue;
        const previewQuery = design ? `?template=${design.template.id}` : createPreviewLinkQuery({
          locale: "en",
          operation: operation.id,
          language: language.id,
          theme: "brand",
          example: example.id,
        }, catalog);
        if (!previewQuery && !Object.hasOwn(nativeExamples, id)) continue;
        const verified = playgroundOutputs?.get(playgroundOutputKey(language.id, operation.id, example.id));
        let result: PlaygroundResult | undefined;
        if (verified) {
          const { entry } = verified;
          const provenance = { sdkVersion: entry.sdkVersion, runtime: `${runtimeNames[entry.runtime.name]} ${entry.runtime.version}` };
          result = entry.thumbnail
            ? { ...provenance, kind: "pdf", pdf: assetPath + entry.output.name, ...(entry.secondPart && { secondPart: assetPath + entry.secondPart.name }), thumbnail: assetPath + entry.thumbnail.name }
            : { ...provenance, kind: "json", report: verified.output.toString("utf8").trim() };
        }
        const repeated = operation.id === "split" ? playgroundOutputs?.get(playgroundOutputKey(language.id, "repeat", "repeat-count")) : undefined;
        playgroundExamples.push({
          inputs: verified ? playgroundInputs<string>(operation.id, playgroundInputNames, repeated?.entry.output.name)
            .map(({ name, file }) => ({ name, file: assetPath + file })) : [],
          operation: operation.id,
          operationTitle: operation.title,
          language: language.id,
          languageTitle: language.title,
          example: example.id,
          exampleTitle: example.title,
          design: design?.template,
          entrypoint: generated.entrypoint,
          setup: generated.setup,
          source: generated.source,
          previewQuery: previewQuery ?? "",
          executionTargets,
          result,
        });
      }
    }
  }

  // Lead with a reproducible PDF when one exists. Never substitute output for another SDK.
  playgroundExamples.sort((a, b) => Number(b.result?.kind === "pdf") - Number(a.result?.kind === "pdf"));
  const routes: Array<{ locale: Locale; path: string; page: string }> = [
    ...PREVIEW_LINK_LOCALES.flatMap((locale) =>
      (["home", "distribution", "playground", "preview", "previewGuide"] as const).map((page) => ({
        locale, path: docsRoutePath(locale, DOCS_PAGES[page]), page,
      })),
    ),
  ];
  for (const route of routes) {
    const page =
      route.page === "home"
        ? h(HomePage, { locale: route.locale, base, routePath: route.path, appVersions, examples: playgroundExamples })
        : route.page === "previewGuide"
          ? h(PreviewGuide, { locale: route.locale, base, routePath: route.path })
        : route.page === "distribution"
          ? h(DistributionPage, {
              locale: route.locale,
              base,
              routePath: route.path,
              distribution: distributionContext.distribution,
            })
          : route.page === "preview"
            ? h(PreviewPage, { locale: route.locale, base, routePath: route.path })
            : h(PlaygroundPage, {
            locale: route.locale,
            base,
            routePath: route.path,
            examples: playgroundExamples,
            localStudio,
          });
    await writePage(output, route.path, page, themeScript, appVersions);
  }
  const downloadsRoutes = await buildDownloadsPages(repositoryRoot, output, base, undefined, themeScript, distributionContext.downloadCatalog, appVersions);
  const benchmarkRoutes = await buildBenchmarksPages(
    repositoryRoot, output, base, themeScript, distributionContext.releasedProject, appVersions,
  );
  await verifyBuiltAppRoutes(output, appVersions);
  await writeFile(join(output, "app-versions.json"), `${JSON.stringify(appVersions, null, 2)}\n`);
  console.log(`Built ${routes.length + downloadsRoutes + benchmarkRoutes} static routes at ${output} with base ${base}`);
}

if (import.meta.main) await buildDocs();
