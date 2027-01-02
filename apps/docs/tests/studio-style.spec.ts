import { expect, test } from "bun:test";
import { studioStyleCompiler, type StudioStyleRequest, type StudioStyleResult } from "../../preview/src/browser/studio-style.service.ts";

test("the browser compiler cancels stale edits and reuses only the same syntax and source", () => {
  const instances: Probe[] = [];
  class Probe {
    stopped = false;
    requests: StudioStyleRequest[] = [];
    onmessage!: (event: { data: StudioStyleResult }) => void;
    onerror!: () => void;
    constructor(readonly url: URL, readonly options: WorkerOptions) { instances.push(this); }
    postMessage(request: StudioStyleRequest) { this.requests.push(request); }
    terminate() { this.stopped = true; }
  }

  const original = globalThis.Worker;
  globalThis.Worker = Probe as unknown as typeof Worker;
  const compiler = studioStyleCompiler(new URL("http://localhost/studio-sass.worker.js"));
  const observed: StudioStyleResult[] = [];
  const receive = (result: StudioStyleResult) => observed.push(result);
  try {
    expect(instances).toHaveLength(0);
    const input = { language: "scss", source: "$ink: red;" } as const;
    compiler.compile(input, receive);
    const first = instances[0]!;
    expect(first.options.type).toBe("module");
    expect(first.url.pathname).toBe("/studio-sass.worker.js");
    compiler.compile({ ...input, source: "p {}" }, receive);
    expect(first.stopped).toBe(true);
    first.onmessage({ data: { css: "stale" } });
    first.onerror();
    expect(observed).toEqual([]);
    const current = instances[1]!;
    current.onmessage({ data: { css: "" } });
    compiler.compile({ ...input, source: "p {}" }, receive);
    expect(observed).toEqual([{ css: "" }, { css: "" }]);
    expect(current.requests).toHaveLength(1);
    compiler.compile({ language: "sass", source: "p {}" }, receive);
    expect(current.requests).toHaveLength(2);
    current.onmessage({ data: { error: "compile", line: 1 } });
    compiler.compile(input, receive);
    current.onerror();
    expect(observed.slice(-2)).toEqual([{ error: "compile", line: 1 }, { error: "unavailable" }]);
    expect(current.stopped).toBe(true);
    compiler.compile(input, receive);
    compiler.cancel();
    expect(instances[2]!.stopped).toBe(true);
    compiler.compile({ language: "less", source: "p {}" }, receive);
    const less = instances[3]!;
    expect(less.url.pathname).toBe("/studio-less.worker.js");
    less.onmessage({ data: { css: "p {}" } });
    compiler.compile(input, receive);
    expect(less.stopped).toBe(true);
    expect(instances[4]!.url.pathname).toBe("/studio-sass.worker.js");
  } finally {
    compiler.dispose();
    globalThis.Worker = original;
  }
});
