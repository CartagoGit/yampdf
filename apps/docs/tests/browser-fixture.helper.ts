import type { PreviewCdpClient } from "../../preview/tests/devtools-browser.helper.ts";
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

// Keep native builds outside the interaction deadline and before the test allocates a site.
export function docsPdfBrowser(root: string, operation: "render" | "inspect", required = true): () => string {
  const executable = docsBrowser(root, required);
  if (required) {
    beforeAll(async () => {
      const { prepareNativeRenderer, prepareNativeWorker } = await import("../../../libs/native/native.helper.ts");
      if (operation === "render") prepareNativeRenderer();
      else prepareNativeWorker();
    }, 330_000);
  }
  return executable;
}

// Navigation can attach to a new document before the deferred module restores its selections.
export async function readReadyControls(client: PreviewCdpClient, url: string, expression: string): Promise<unknown> {
  const deadline = Date.now() + 15_000;
  for (let remaining = deadline - Date.now(); remaining > 0; remaining = deadline - Date.now()) {
    if (!client.navigation.isAttached) throw new Error(`Docs shell target detached at ${url}`);
    const shell = await client.evaluateAtCurrentReadyDocument(expression, Math.min(remaining, 5_000));
    if (shell !== null) return shell;
    await Bun.sleep(25);
  }
  throw new Error(`Docs shell controls did not initialize at ${url}`);
}
