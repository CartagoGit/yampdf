import { beforeAll } from "bun:test";
import { ensureTestChrome } from "../../../libs/native/chrome-toolchain.helper.ts";

// A fresh checkout can require a native build and a pinned browser download.
// Keep that work outside the individual keyboard, layout and navigation deadlines.
export function docsBrowser(root: string, required = true): () => string {
  let executable: string | undefined;
  beforeAll(() => {
    if (required) executable = ensureTestChrome(root);
  }, 330_000);
  return () => {
    if (!executable) throw new Error("Docs browser was requested without a prepared fixture.");
    return executable;
  };
}
