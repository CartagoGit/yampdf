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
    ...(example.thumbnailName && { thumbnail: await artifact(example.thumbnailName, png) }),
  })));
  const receipt: PlaygroundOutputReceipt = { schemaVersion: 1, revision, workerSha256, entries };
  const save = async () => writeFile(join(directory, PLAYGROUND_OUTPUT_MANIFEST), JSON.stringify(receipt));
  await save();
  return { directory, receipt, save, artifact };
}

test("verifies the real catalog coordinates across seven SDK languages, input-source identities and bounded output bytes", async () => {
  const { directory } = await makeReceipt();
  const verified = await verifyPlaygroundOutputs(directory, revision, catalog, workerSha256);
  const common = ["merge/merge-documents", "inspect/inspect-pages"];
  const extended = [...common, "arrangePages/arrange-pages", "compose/compose-sheet"];
  expect([...verified.keys()]).toEqual([
    ...["ts", "js", "python", "php"].flatMap(language => extended.map(key => `${language}/${key}`)),
    ...["go", "java", "dotnet"].flatMap(language => common.map(key => `${language}/${key}`)),
  ]);
  expect(verified.get("js/compose/compose-sheet")?.entry.sdkVersion).toBe(verified.get("ts/compose/compose-sheet")?.entry.sdkVersion);
  expect(verified.get("python/merge/merge-documents")?.thumbnail).toEqual(png);
  expect(verified.get("php/inspect/inspect-pages")?.output).toEqual(inspect);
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
  const entry = receipt.entries[1]!;
  entry.output = await artifact(entry.output.name, Buffer.from('{"pages":1,"boxesMm":[],"encrypted":false}'));
  await save();
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("inspect result");
  entry.output = await artifact(entry.output.name, inspect);
  const merge = receipt.entries[0]!;
  const oversizedThumbnail = Buffer.from(png);
  oversizedThumbnail.writeUInt32BE(361, 16);
  merge.thumbnail = await artifact(merge.thumbnail!.name, oversizedThumbnail);
  await save();
  await expect(verifyPlaygroundOutputs(directory, revision, catalog, workerSha256)).rejects.toThrow("output thumbnail");
});
