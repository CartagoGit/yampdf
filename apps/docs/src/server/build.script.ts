import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { render } from "preact-render-to-string";
import { h } from "preact";
import { compileString } from "sass";
import { HomePage } from "../components/home-page.component";
import { DistributionPage } from "../components/distribution-page.component";
import { loadDistribution } from "../data/distribution.service";
import type { Locale } from "../i18n/site.constant";
import { compileCapabilityCatalog } from "../../../../libs/capabilities/capability-compiler.service.ts";
import { buildSdkOperationExample } from "../../../../libs/capabilities/sdk-operation-examples.service.ts";
import { createPreviewLinkQuery } from "../../../../libs/capabilities/preview-link.model.ts";
import { PlaygroundPage, type PlaygroundExample } from "../components/playground-page.component";

const appRoot = resolve(import.meta.dir, "../..");
const output = join(appRoot, "dist");
const distribution = loadDistribution();

export async function buildDocs(
  docsBase = process.env.DOCS_BASE ?? "/",
): Promise<void> {
  const configuredBase = docsBase.replace(/^\/?/, "/").replace(/\/+$/, "");
  const base = configuredBase ? `${configuredBase}/` : "/";
  const styles = compileString(
    await readFile(join(appRoot, "src/styles/base.scss"), "utf8"),
  ).css;
  await rm(output, { recursive: true, force: true });
  await mkdir(join(output, "assets"), { recursive: true });
  await writeFile(join(output, "assets/site.css"), styles);
  const controls = await Bun.build({
    entrypoints: [join(appRoot, "src/client/site-controls.ui.ts")],
    outdir: join(output, "assets"),
    minify: true,
  });
  if (!controls.success) throw new Error("Could not build docs controls");

  const repositoryRoot = resolve(appRoot, "../..");
  const catalog = await compileCapabilityCatalog(repositoryRoot);
  const playgroundExamples: PlaygroundExample[] = [];
  for (const operation of catalog.operations) {
    if (operation.available === false) continue;
    for (const language of catalog.languages) {
      const generated = buildSdkOperationExample(catalog, language.id, operation.id);
      if (!generated) continue;
      for (const example of operation.examples) {
        const previewQuery = createPreviewLinkQuery({
          locale: "en",
          operation: operation.id,
          language: language.id,
          theme: "brand",
          example: example.id,
        }, catalog);
        if (!previewQuery) continue;
        playgroundExamples.push({
          operation: operation.id,
          operationTitle: operation.title,
          language: language.id,
          languageTitle: language.title,
          example: example.id,
          entrypoint: generated.entrypoint,
          setup: generated.setup,
          source: generated.source,
          previewQuery,
        });
      }
    }
  }

  const routes: Array<{ locale: Locale; path: string; page: string }> = [
    { locale: "en", path: "", page: "home" },
    { locale: "en", path: "distribution", page: "distribution" },
    { locale: "en", path: "playground", page: "playground" },
    { locale: "es", path: "es", page: "home" },
    { locale: "es", path: "es/distribution", page: "distribution" },
    { locale: "es", path: "es/playground", page: "playground" },
  ];
  for (const route of routes) {
    const html =
      route.page === "home"
        ? render(
            h(HomePage, { locale: route.locale, base, routePath: route.path }),
          )
        : route.page === "distribution"
          ? render(
            h(DistributionPage, {
              locale: route.locale,
              base,
              routePath: route.path,
              distribution,
            }),
          )
          : render(h(PlaygroundPage, {
            locale: route.locale,
            base,
            routePath: route.path,
            examples: playgroundExamples,
          }));
    const directory = join(output, route.path);
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, "index.html"), `<!doctype html>${html}`);
  }
  console.log(
    `Built ${routes.length} static docs routes at ${output} with base ${base}`,
  );
}

if (import.meta.main) await buildDocs();
