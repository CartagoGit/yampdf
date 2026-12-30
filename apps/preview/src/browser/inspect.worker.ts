type InspectionAdapter = WebAssembly.Exports & {
  memory: WebAssembly.Memory;
  yampdf_wasm_alloc(length: number): number;
  yampdf_wasm_inspect_pages(pointer: number, length: number): number;
  yampdf_wasm_dealloc(pointer: number, length: number): void;
};

async function loadAdapter(): Promise<InspectionAdapter> {
  const response = await fetch("./yampdf.wasm", { mode: "same-origin", redirect: "error" });
  if (!response.ok) throw new Error("Missing browser inspection adapter");
  const module = await WebAssembly.compile(await response.arrayBuffer());
  let adapter: InspectionAdapter;
  const imports: WebAssembly.Imports = {};
  for (const { module: namespace, name, kind } of WebAssembly.Module.imports(module)) {
    if (kind !== "function") throw new Error("Unsupported adapter import");
    imports[namespace] ??= {};
    imports[namespace]![name] = name.startsWith("__wbg_getRandomValues_")
      ? (pointer: number, length: number) => crypto.getRandomValues(new Uint8Array(adapter.memory.buffer, pointer, length))
      : () => { throw new Error("Unexpected adapter call"); };
  }
  adapter = (await WebAssembly.instantiate(module, imports)).exports as InspectionAdapter;
  return adapter;
}

async function inspect(file: File): Promise<number> {
  // Check ABI width before passing the size to Rust, which enforces the document limit.
  if (!file.size || file.size > 0xffff_ffff) return 0;
  const adapter = await loadAdapter();
  const pointer = adapter.yampdf_wasm_alloc(file.size);
  if (!pointer) return 0;
  try {
    const bytes = await file.arrayBuffer();
    new Uint8Array(adapter.memory.buffer, pointer, file.size).set(new Uint8Array(bytes));
    return adapter.yampdf_wasm_inspect_pages(pointer, file.size);
  } finally {
    adapter.yampdf_wasm_dealloc(pointer, file.size);
  }
}

self.onmessage = ({ data }: MessageEvent<File>) => {
  void inspect(data).then(count => self.postMessage(count), () => self.postMessage(0));
};
