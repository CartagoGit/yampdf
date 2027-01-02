import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import corpus from "../../../../fixtures/image-corpus/manifest.json";

const sources = {
  first: "pdf-v1.4-flate-masks-colors.pdf",
  second: "pdf-v1.7-dct-icc.pdf",
} as const;

export const playgroundInputNames = { first: "first.pdf", second: "second.pdf" } as const;

export async function readPlaygroundInputs(root: string) {
  async function verified(name: keyof typeof sources) {
    const file = sources[name];
    const bytes = await readFile(join(root, ".cache/yampdf/image-corpus/v1", file));
    if (createHash("sha256").update(bytes).digest("hex") !== corpus.files.find(record => record.file === file)?.sha256) {
      throw new Error("Playground input checksum mismatch for " + file);
    }
    return bytes;
  }
  return { first: await verified("first"), second: await verified("second") };
}

// The runner supplies PDF bytes and the site supplies links to those same files.
export function playgroundInputs<T>(operation: string, inputs: { first: T; second: T }, repeated?: T) {
  switch (operation) {
    case "merge":
    case "mergeFiles":
    case "arrangePages":
      return [{ name: playgroundInputNames.first, file: inputs.first }, { name: playgroundInputNames.second, file: inputs.second }];
    case "split":
      if (!repeated) throw new Error("Missing the selected SDK's three-page repeat result");
      return [{ name: "source.pdf", file: repeated }];
    case "compose":
      // Preserve source scale by using the narrower of the two documents.
      return [{ name: "source.pdf", file: inputs.second }];
    case "save":
    case "inspect":
      return [{ name: "source.pdf", file: inputs.first }];
    default:
      return [];
  }
}
