import { createHash } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import { lstat, open } from "node:fs/promises";
import { join } from "node:path";
import type { CompiledCapabilityCatalog } from "../../../../libs/capabilities/capability.model";
import { galleryExample, nativeExamples } from "./playground-native.service";
import { playgroundDesigns } from "./playground-designs.service";
import compatibility from "../../../../releases/compatibility.json";

export const PLAYGROUND_OUTPUT_MANIFEST = "manifest.json";
export const PLAYGROUND_NATIVE_WORKER = "product/yampdf/core/target/release/yampdf-worker";

export async function playgroundWorkerSha256(root: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(join(root, PLAYGROUND_NATIVE_WORKER))) hash.update(chunk);
  return hash.digest("hex");
}

const runtimes = {
  core: nativeExamples.core.runtime, ruby: nativeExamples.ruby.runtime, c: nativeExamples.c.runtime, cpp: nativeExamples.cpp.runtime,
  ts: "bun", js: "node", python: "python", php: "php", go: "go", java: "java", dotnet: "dotnet" } as const;
// Keep repeat before split so each SDK supplies its own three-page input.
const artifacts = [
  ["merge", "merge-documents", "pdf", "merged.pdf"],
  ["inspect", "inspect-pages", "json", null],
  ["arrangePages", "arrange-pages", "pdf", "arranged.pdf"],
  ["compose", "compose-sheet", "pdf", "composed.pdf"],
  ["mergeFiles", "merge-files", "json", "merged.pdf"],
  ["save", "save-output", "json", "saved.pdf"],
  ["render", "render-label", "pdf", "output.pdf"],
  ...playgroundDesigns.map(design => ["render", design.id, "pdf", "output.pdf", design] as const),
  ["repeat", "repeat-count", "pdf", "output.pdf"],
  ["renderBatch", "batch-documents", "pdf", "output.pdf"],
  ["split", "split-ranges", "pdf-list", "part-1.pdf"],
] as const;
const fileLimits = { pdf: 4 * 1024 * 1024, json: 128 * 1024, png: 512 * 1024 };
const sha256Pattern = /^[a-f0-9]{64}$/;
const revisionPattern = /^[a-f0-9]{40}$/;
const runtimeVersionPattern = /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:\.\d{1,4})?(?:[-+][\da-z.-]{1,30})?$/i;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

type Language = keyof typeof runtimes;
type Runtime = (typeof runtimes)[Language];

export interface PlaygroundOutputFile {
  name: string;
  bytes: number;
  sha256: string;
}

export interface PlaygroundOutputEntry {
  language: Language;
  operation: string;
  example: string;
  sdkVersion: string;
  sourceSha256: string;
  runtime: { name: Runtime; version: string };
  output: PlaygroundOutputFile;
  thumbnail?: PlaygroundOutputFile;
  secondPart?: PlaygroundOutputFile;
}

export interface PlaygroundOutputReceipt {
  schemaVersion: 1;
  revision: string;
  workerSha256: string;
  entries: PlaygroundOutputEntry[];
}

export interface VerifiedPlaygroundOutput {
  entry: PlaygroundOutputEntry;
  output: Buffer;
  thumbnail?: Buffer;
  secondPart?: Buffer;
}

export function playgroundOutputKey(language: string, operation: string, example: string): string {
  return `${language}/${operation}/${example}`;
}

function digest(bytes: string | Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function listPlaygroundOutputExamples(catalog: CompiledCapabilityCatalog) {
  return (Object.keys(runtimes) as Language[]).flatMap((language) =>
    artifacts.flatMap(([operation, example, resultKind, producedFile, design]) => {
      const available = catalog.operations.find((candidate) => candidate.id === operation);
      const generated = galleryExample(catalog, language, operation, design);
      if (!generated) return [];
      const format = producedFile ? "pdf" as const : "json" as const;
      if (generated.resultKind !== resultKind || (!design && !available?.examples.some(({ id }) => id === example))) {
        throw new Error(`Missing Playground output catalog example: ${playgroundOutputKey(language, operation, example)}`);
      }
      const basename = `${language}-${operation}-${example}`;
      return {
        language, operation, example, format, producedFile,
        secondPartName: operation === "split" ? `${basename}-part-2.pdf` : undefined,
        sdkVersion: compatibility.components[language === "js" ? "ts" : language === "c" || language === "cpp" ? "core" : language].version,
        runtime: runtimes[language],
        source: generated.source,
        sourceSha256: digest(generated.source),
        outputName: `${basename}.${format}`,
        thumbnailName: format === "pdf" ? `${basename}.png` : undefined,
      };
    }),
  );
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid Playground output record");
  return value as Record<string, unknown>;
}

async function readBounded(path: string, maxBytes: number): Promise<Buffer> {
  const entry = await lstat(path);
  if (!entry.isFile() || entry.size < 1 || entry.size > maxBytes) throw new Error(`Invalid Playground output file: ${path}`);
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await file.stat();
    if (!info.isFile() || info.dev !== entry.dev || info.ino !== entry.ino || info.size !== entry.size) {
      throw new Error(`Playground output file changed before reading: ${path}`);
    }
    const contents = Buffer.alloc(info.size + 1);
    let offset = 0;
    while (offset < contents.length) {
      const { bytesRead } = await file.read(contents, offset, contents.length - offset, offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset !== info.size) throw new Error(`Playground output file changed while reading: ${path}`);
    return contents.subarray(0, offset);
  } finally {
    await file.close();
  }
}

function verifyFormat(content: Buffer, format: keyof typeof fileLimits): void {
  if (format === "pdf") {
    if (!content.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error("Invalid Playground output PDF");
    return;
  }
  if (format === "png") {
    const isPng = content.length >= 33 && content.subarray(0, 8).equals(pngSignature)
      && content.readUInt32BE(8) === 13 && content.toString("ascii", 12, 16) === "IHDR";
    if (!isPng || [content.readUInt32BE(16), content.readUInt32BE(20)].some((side) => side < 1 || side > 360)) {
      throw new Error("Invalid Playground output thumbnail");
    }
    return;
  }
  const inspect = record(JSON.parse(content.toString("utf8")));
  if (typeof inspect.encrypted !== "boolean" || !Array.isArray(inspect.boxesMm)
    || inspect.boxesMm.length < 1 || inspect.pages !== inspect.boxesMm.length
    || inspect.boxesMm.some((box: unknown) => {
      const { w, h } = record(box);
      return [w, h].some((side) => typeof side !== "number" || !Number.isFinite(side) || side <= 0);
    })) {
    throw new Error("Invalid Playground inspect result");
  }
}

async function verifyFile(directory: string, name: string, format: keyof typeof fileLimits, input: unknown) {
  const file = record(input);
  if (file.name !== name || typeof file.bytes !== "number" || !Number.isSafeInteger(file.bytes)
    || typeof file.sha256 !== "string" || !sha256Pattern.test(file.sha256)) {
    throw new Error(`Invalid Playground output file receipt: ${name}`);
  }
  const content = await readBounded(join(directory, name), fileLimits[format]);
  if (file.bytes !== content.length || file.sha256 !== digest(content)) {
    throw new Error(`Playground output checksum mismatch: ${name}`);
  }
  verifyFormat(content, format);
  return { receipt: { name, bytes: file.bytes, sha256: file.sha256 }, content };
}

export async function verifyPlaygroundOutputs(directory: string, revision: string, catalog: CompiledCapabilityCatalog, workerSha256: string) {
  if (!revisionPattern.test(revision) || !(await lstat(directory)).isDirectory()) {
    throw new Error("Invalid Playground output directory or expected revision");
  }
  const examples = listPlaygroundOutputExamples(catalog);
  // Size the allowance from the trusted catalog, never from the receipt being read.
  const manifestLimit = (1 + examples.length) * 1024;
  const manifest = record(JSON.parse((await readBounded(join(directory, PLAYGROUND_OUTPUT_MANIFEST), manifestLimit)).toString("utf8")));
  if (manifest.schemaVersion !== 1 || manifest.revision !== revision
    || !sha256Pattern.test(workerSha256) || manifest.workerSha256 !== workerSha256
    || !Array.isArray(manifest.entries) || manifest.entries.length !== examples.length) {
    throw new Error("Invalid Playground output manifest or revision or worker digest");
  }
  const expected = new Map(examples.map((example) => [playgroundOutputKey(example.language, example.operation, example.example), example]));
  const verified = new Map<string, VerifiedPlaygroundOutput>();
  for (const raw of manifest.entries) {
    const entry = record(raw);
    const { language, operation, example } = entry;
    if (typeof language !== "string" || typeof operation !== "string" || typeof example !== "string") {
      throw new Error("Invalid Playground output coordinates");
    }
    const key = playgroundOutputKey(language, operation, example);
    const match = expected.get(key);
    const runtime = record(entry.runtime);
    if (!match || verified.has(key) || entry.sdkVersion !== match.sdkVersion || entry.sourceSha256 !== match.sourceSha256
      || runtime.name !== match.runtime || typeof runtime.version !== "string" || !runtimeVersionPattern.test(runtime.version)) {
      throw new Error(`Invalid Playground output provenance: ${key}`);
    }
    const output = await verifyFile(directory, match.outputName, match.format, entry.output);
    const secondPart = match.secondPartName
      ? await verifyFile(directory, match.secondPartName, "pdf", entry.secondPart) : undefined;
    if (!secondPart && entry.secondPart !== undefined) throw new Error(`Unexpected Playground split part: ${key}`);
    const provenance = {
      ...(secondPart && { secondPart: secondPart.receipt }),
      language: match.language, operation, example, sdkVersion: match.sdkVersion, sourceSha256: match.sourceSha256,
      runtime: { name: match.runtime, version: runtime.version }, output: output.receipt,
    };
    if (match.thumbnailName) {
      const thumbnail = await verifyFile(directory, match.thumbnailName, "png", entry.thumbnail);
      verified.set(key, { entry: { ...provenance, thumbnail: thumbnail.receipt }, output: output.content, thumbnail: thumbnail.content, ...(secondPart && { secondPart: secondPart.content }) });
    } else {
      if (entry.thumbnail !== undefined) throw new Error(`Unexpected Playground output thumbnail: ${key}`);
      verified.set(key, { entry: provenance, output: output.content });
    }
  }
  return verified;
}
