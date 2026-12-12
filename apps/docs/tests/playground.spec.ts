import { beforeAll, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compileCapabilityCatalog } from "../../../libs/capabilities/capability-compiler.service.ts";
import { createPreviewLinkQuery, parsePreviewLinkQuery } from "../../../libs/capabilities/preview-link.model.ts";
import { buildSdkOperationExample } from "../../../libs/capabilities/sdk-operation-examples.service.ts";
import { buildDocs } from "../src/server/build.script";

const root = resolve(import.meta.dir, "../../..");
const catalog = await compileCapabilityCatalog(root);
const dist = resolve(import.meta.dir, "../dist");

beforeAll(async () => {
  await buildDocs("/yampdf");
});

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

test("static playground routes carry generated samples and link only to local Preview", () => {
  for (const route of ["playground", "es/playground"]) {
    const html = readFileSync(resolve(dist, route, "index.html"), "utf8");
    expect(html).toContain("data-playground-record");
    expect(html).toContain("http://127.0.0.1:4780/");
    expect(html).toContain("/yampdf/assets/site.css");
    expect(html).not.toContain("fetch(\"http://127.0.0.1");
  }
  const english = readFileSync(resolve(dist, "playground/index.html"), "utf8");
  const spanish = readFileSync(resolve(dist, "es/playground/index.html"), "utf8");
  expect(english).toContain("Explore the SDK examples.");
  expect(spanish).toContain("Explora los ejemplos del SDK.");
  expect(english).toContain("This static page displays generated source");
  expect(spanish).toContain("Esta página estática muestra código generado.");
  expect(english).toContain("/yampdf/playground/");
  expect(spanish).toContain('lang="es"');
});
