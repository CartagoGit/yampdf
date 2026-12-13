import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { render } from "preact-render-to-string";
import { h } from "preact";
import { compileString } from "sass";
import { HomePage } from "../components/home-page.component";
import { DistributionPage } from "../components/distribution-page.component";
import { loadDistribution } from "../data/distribution.service";
import { playgroundOutputKey, playgroundWorkerSha256, verifyPlaygroundOutputs } from "../data/playground-output.service";
import type { Locale } from "../i18n/site.constant";
import { compileCapabilityCatalog } from "../../../../libs/capabilities/capability-compiler.service.ts";
import { buildSdkOperationExample } from "../../../../libs/capabilities/sdk-operation-examples.service.ts";
import corpus from "../../../../fixtures/image-corpus/manifest.json";
import { createPreviewLinkQuery } from "../../../../libs/capabilities/preview-link.model.ts";
import { selectSdkExecution } from "../../../../libs/capabilities/sdk-execution.model.ts";
import { PlaygroundPage, type PlaygroundExample, type PlaygroundResult } from "../components/playground-page.component";

const appRoot = resolve(import.meta.dir, "../..");
const output = join(appRoot, "dist");
const distribution = loadDistribution();
const runtimeNames = { bun: "Bun", python: "Python", php: "PHP" };

export async function buildDocs(
  docsBase = process.env.DOCS_BASE ?? "/",
): Promise<void> {
  const configuredBase = docsBase.replace(/^\/?/, "/").replace(/\/+$/, "");
  const base = configuredBase ? `${configuredBase}/` : "/";
  const repositoryRoot = resolve(appRoot, "../..");
  const catalog = await compileCapabilityCatalog(repositoryRoot);
  const playgroundRevision = process.env.DOCS_PLAYGROUND_REVISION;
  const playgroundOutputs = playgroundRevision
    ? await verifyPlaygroundOutputs(
        join(repositoryRoot, ".cache/yampdf/docs-playground-output", playgroundRevision),
        playgroundRevision,
        catalog,
        await playgroundWorkerSha256(repositoryRoot),
      )
    : null;
  const styles = compileString(
    await readFile(join(appRoot, "src/styles/base.scss"), "utf8"),
  ).css;
  await rm(output, { recursive: true, force: true });
  await mkdir(join(output, "assets"), { recursive: true });
  await writeFile(join(output, "assets/site.css"), styles);
  if (playgroundOutputs) {
    const directory = join(output, "assets/playground-output");
    await mkdir(directory);
    await writeFile(join(directory, "NOTICE.txt"), [
      corpus.license,
      ...corpus.sources.map((source) => `${source.creator}: ${source.license} (${source.source})`),
      "",
    ].join("\n"));
    await writeFile(join(directory, "LICENSE"), await readFile(join(repositoryRoot, "LICENSE")));
    for (const { entry, output: result, thumbnail } of playgroundOutputs.values()) {
      await writeFile(join(directory, entry.output.name), result);
      if (entry.thumbnail && thumbnail) await writeFile(join(directory, entry.thumbnail.name), thumbnail);
    }
  }
  const controls = await Bun.build({
    entrypoints: [join(appRoot, "src/client/site-controls.ui.ts")],
    outdir: join(output, "assets"),
    minify: true,
  });
  if (!controls.success) throw new Error("Could not build docs controls");

  const playgroundExamples: PlaygroundExample[] = [];
  for (const operation of catalog.operations) {
    if (operation.available === false) continue;
    const executionTargets = catalog.languages
      .filter(({ id }) => selectSdkExecution(catalog, id, operation.id).ok)
      .map(({ id, title }) => ({ id, title }));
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
        const verified = playgroundOutputs?.get(playgroundOutputKey(language.id, operation.id, example.id));
        let result: PlaygroundResult | undefined;
        if (verified) {
          const { entry } = verified;
          const provenance = { sdkVersion: entry.sdkVersion, runtime: `${runtimeNames[entry.runtime.name]} ${entry.runtime.version}` };
          const assetPath = `${base}assets/playground-output/`;
          result = entry.thumbnail
            ? { ...provenance, kind: "pdf", pdf: assetPath + entry.output.name, thumbnail: assetPath + entry.thumbnail.name }
            : { ...provenance, kind: "json", report: verified.output.toString("utf8").trim() };
        }
        playgroundExamples.push({
          operation: operation.id,
          operationTitle: operation.title,
          language: language.id,
          languageTitle: language.title,
          example: example.id,
          exampleTitle: example.title,
          entrypoint: generated.entrypoint,
          setup: generated.setup,
          source: generated.source,
          previewQuery,
          executionTargets,
          result,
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
