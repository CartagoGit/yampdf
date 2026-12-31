import { toolboxSandboxMode } from './playground-output.script.ts';
import { buildSdkOperationExample } from '../../../libs/capabilities/sdk-operation-examples.service.ts';
import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  listPlaygroundOutputExamples,
  PLAYGROUND_OUTPUT_MANIFEST,
  verifyPlaygroundOutputs,
  type PlaygroundOutputReceipt,
} from "../../../apps/docs/src/data/playground-output.service";
import { compileCapabilityCatalog } from "../../../libs/capabilities/capability-compiler.service";

const catalog = await compileCapabilityCatalog(resolve(import.meta.dir, "../../.."));
const revision = "a".repeat(40);
const workerSha256 = "b".repeat(64);
const pdf = Buffer.from("%PDF-1.4\n%%EOF\n");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCH0AAAAASUVORK5CYII=", "base64");
const inspect = Buffer.from(JSON.stringify({ pages: 1, boxesMm: [{ w: 215.9, h: 279.4 }], encrypted: false }));
const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

async function makeReceipt() {
  const directory = await mkdtemp(join(tmpdir(), "yampdf-playground-output-"));
  directories.push(directory);
  async function artifact(name: string, bytes: Buffer) {
    await writeFile(join(directory, name), bytes);
    return { name, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
  }
  const entries = await Promise.all(listPlaygroundOutputExamples(catalog).map(async (example) => ({
    language: example.language,
    operation: example.operation,
    example: example.example,
    sdkVersion: example.sdkVersion,
    sourceSha256: example.sourceSha256,
    runtime: { name: example.runtime, version: "1.2.3" },
    output: await artifact(example.outputName, example.format === "pdf" ? pdf : inspect),
    ...(example.secondPartName && { secondPart: await artifact(example.secondPartName, pdf) }),
    ...(example.thumbnailName && { thumbnail: await artifact(example.thumbnailName, png) }),
  })));
  const receipt: PlaygroundOutputReceipt = { schemaVersion: 1, revision, workerSha256, entries };
  const save = async () => writeFile(join(directory, PLAYGROUND_OUTPUT_MANIFEST), JSON.stringify(receipt));
  await save();
  return { directory, receipt, save, artifact };
}

test("verifies the real catalog coordinates across the SDK languages, input-source identities and bounded output bytes", async () => {
  const { directory } = await makeReceipt();
  const verified = await verifyPlaygroundOutputs(directory, revision, catalog, workerSha256);
  const generated = catalog.languages.flatMap(({ id }) => catalog.operations.flatMap(operation =>
    buildSdkOperationExample(catalog, id, operation.id)
      ? operation.examples.map(example => `${id}/${operation.id}/${example.id}`) : []));
  for (const { id } of catalog.languages) {
    if (!buildSdkOperationExample(catalog, id, "render")) continue;
    const variants = ["resume", "proposal", "presentation"].map(design => `${id}/render/render-${design}`);
    generated.push(...variants);
    const hashes = [...variants, `${id}/render/render-label`].map(key => verified.get(key)!.entry.sourceSha256);
    expect(new Set(hashes).size).toBe(hashes.length);
  }
  for (const id of ["core", "ruby", "c", "cpp"] as const) {
    const operations = ["compose", "render", "repeat", "renderBatch"];
    if (id === "core" || id === "ruby") operations.push("merge", "mergeFiles", "inspect", "save", "arrangePages");
    if (id === "core") operations.push("split");
    for (const operation of operations) {
      const match = catalog.operations.find(op => op.id === operation)!;
      for (const example of match.examples) generated.push(`${id}/${operation}/${example.id}`);
    }
    for (const design of ["resume", "proposal", "presentation"]) {
      const key = `${id}/render/render-${design}`;
      generated.push(key);
      expect(verified.get(key)!.entry.runtime.name).toBe(({ core: "rustc", ruby: "ruby", c: "gcc", cpp: "gpp" } as const)[id]);
    }
  }
  expect([...verified.keys()].sort()).toEqual(generated.sort());
  for (const [key, { entry }] of verified) {
    if (key.startsWith("js/")) expect(entry.runtime.name).toBe("node");
    if (key.startsWith("ts/")) expect(entry.runtime.name).toBe("bun");
  }
  expect(verified.get("java/render/render-label")?.output).toEqual(pdf);
  expect(verified.get("go/save/save-output")?.output).toEqual(pdf);
  expect(verified.get("python/split/split-ranges")?.secondPart).toEqual(pdf);
  expect(verified.get("js/compose/compose-sheet")?.entry.sdkVersion).toBe(verified.get("ts/compose/compose-sheet")?.entry.sdkVersion);
  expect(verified.get("python/merge/merge-documents")?.thumbnail).toEqual(png);
  expect(verified.get("php/inspect/inspect-pages")?.output).toEqual(inspect);
});

test("scales the receipt allowance with the trusted catalog and still rejects oversized input", async () => {
  const { directory, receipt } = await makeReceipt();
  const bounded = JSON.stringify(receipt).padEnd(72 * 1024);
  const manifest = join(directory, PLAYGROUND_OUTPUT_MANIFEST);
  await writeFile(manifest, bounded);
  expect((await verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).size).toBe(receipt.entries.length);
  const tooLarge = JSON.stringify({ ...receipt, entries: [...receipt.entries, ...receipt.entries] });
  await writeFile(manifest, tooLarge.padEnd((receipt.entries.length + 1) * 1024 + 1));
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("Invalid Playground output file");
});

test("refuses stale, substituted or repeated provenance", async () => {
  const { directory, receipt, save } = await makeReceipt();
  await expect(verifyPlaygroundOutputs(directory, "c".repeat(40), catalog, workerSha256)).rejects.toThrow("manifest or revision");
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, "a".repeat(64))).rejects.toThrow("worker digest");
  const entry = receipt.entries[0]!;
  const original = { ...entry };
  for (const substitution of [
    { sdkVersion: "0.0.0" },
    { runtime: { name: "php", version: "8.0.0" } },
    { sourceSha256: "a".repeat(64) },
    { example: "foreign-example" },
  ] satisfies Partial<typeof entry>[]) {
    Object.assign(entry, original, substitution);
    await save();
    await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("output provenance");
  }
  Object.assign(entry, original);
  receipt.entries[1] = entry;
  await save();
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("output provenance");
});

test("rejects unexpected names, substituted bytes, symlinks and oversized files", async () => {
  const { directory, receipt, save } = await makeReceipt();
  const output = receipt.entries[0]!.output;
  const expectedName = output.name;
  const expectedPath = join(directory, expectedName);
  output.name = "../" + expectedName;
  await save();
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("file receipt");
  output.name = expectedName;
  await save();
  await writeFile(expectedPath, Buffer.from("%PDF-1.5\n%%EOF\n"));
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("checksum mismatch");
  await writeFile(expectedPath, Buffer.alloc(4 * 1024 * 1024 + 1));
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("output file");
  await rm(expectedPath);
  await symlink(join(directory, receipt.entries[2]!.output.name), expectedPath);
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("output file");
});

test("rejects result-format substitutions even if their byte receipts verify", async () => {
  const { directory, receipt, save, artifact } = await makeReceipt();
  const entry = receipt.entries.find(item => item.operation === "inspect")!;
  entry.output = await artifact(entry.output.name, Buffer.from('{"pages":1,"boxesMm":[],"encrypted":false}'));
  await save();
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("inspect result");
  entry.output = await artifact(entry.output.name, inspect);
  const merge = receipt.entries.find(item => item.operation === "merge")!;
  const oversizedThumbnail = Buffer.from(png);
  oversizedThumbnail.writeUInt32BE(361, 16);
  merge.thumbnail = await artifact(merge.thumbnail!.name, oversizedThumbnail);
  await save();
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("output thumbnail");
});

test("a missing or altered second split file invalidates the whole result", async () => {
  const { directory, receipt } = await makeReceipt();
  const part = receipt.entries.find(entry => entry.operation === "split")!.secondPart!;
  await writeFile(join(directory, part.name), "corrupted");
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow();
});

test("offline gallery keeps the browser sandbox unless a hosted container explicitly rejects it", () => {
  const ok = { status: 0, stdout: "<body>yampdf-docs-sandbox-probe</body>", stderr: "" };
  const rejected = { status: null, stdout: "", stderr: "No usable sandbox!" };
  expect(toolboxSandboxMode(true, ok)).toBe("0");
  expect(toolboxSandboxMode(true, rejected)).toBe("1");
  expect(() => toolboxSandboxMode(false, rejected)).toThrow();
  expect(() => toolboxSandboxMode(true, { ...rejected, stderr: "Missing library" })).toThrow();
  expect(() => toolboxSandboxMode(true, { ...rejected, error: new Error("timeout") })).toThrow();
});
