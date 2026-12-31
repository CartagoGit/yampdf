type InspectionAdapter = WebAssembly.Exports & {
  memory: WebAssembly.Memory;
  yampdf_wasm_alloc(length: number): number;
  yampdf_wasm_inspect_pages(pointer: number, length: number): number;
  yampdf_wasm_dealloc(pointer: number, length: number): void;
  yampdf_wasm_merge(pointers: number, lengths: number, count: number): number;
  yampdf_wasm_repeat(pointer: number, length: number, copies: number): number;
  yampdf_wasm_result_is_ok(result: number): number;
  yampdf_wasm_result_bytes_pointer(result: number): number;
  yampdf_wasm_result_bytes_length(result: number): number;
  yampdf_wasm_result_code_pointer(result: number): number;
  yampdf_wasm_result_code_length(result: number): number;
  yampdf_wasm_result_message_pointer(result: number): number;
  yampdf_wasm_result_message_length(result: number): number;
  yampdf_wasm_result_release(result: number): void;
};

type PdfOperationRequest = {
  id: number;
  operation: "merge" | "repeat";
  inputs?: ArrayBuffer[];
  input?: ArrayBuffer;
  copies?: number;
};

type PdfOperationResponse =
  | { id: number; ok: true; bytes: ArrayBuffer }
  | { id: number; ok: false; code: string; message: string };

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

let adapterPromise: Promise<InspectionAdapter> | undefined;
function adapter(): Promise<InspectionAdapter> {
  return adapterPromise ??= loadAdapter();
}

function readUtf8(adapter: InspectionAdapter, pointer: number, length: number): string {
  return new TextDecoder().decode(new Uint8Array(adapter.memory.buffer, pointer, length));
}

function wasmFailure(adapter: InspectionAdapter, result: number): { code: string; message: string } {
  const codePointer = adapter.yampdf_wasm_result_code_pointer(result);
  const codeLength = adapter.yampdf_wasm_result_code_length(result);
  const messagePointer = adapter.yampdf_wasm_result_message_pointer(result);
  const messageLength = adapter.yampdf_wasm_result_message_length(result);
  return {
    code: readUtf8(adapter, codePointer, codeLength) || "PDF_INVALID",
    message: readUtf8(adapter, messagePointer, messageLength) || "The PDF operation failed",
  };
}

async function operate(request: PdfOperationRequest): Promise<PdfOperationResponse> {
  const wasm = await adapter();
  const buffers = request.operation === "merge" ? request.inputs ?? [] : [request.input ?? new ArrayBuffer(0)];
  const pointers: number[] = [];
  let pointerTable = 0;
  let lengthTable = 0;
  let result = 0;
  try {
    for (const buffer of buffers) {
      const pointer = wasm.yampdf_wasm_alloc(buffer.byteLength);
      if (!pointer) throw new Error("Unable to allocate browser PDF input memory");
      pointers.push(pointer);
      new Uint8Array(wasm.memory.buffer, pointer, buffer.byteLength).set(new Uint8Array(buffer));
    }
    if (request.operation === "merge") {
      const ptrBytes = new Uint8Array(pointers.length * 4);
      const lengths = buffers.map(buffer => buffer.byteLength);
      pointerTable = wasm.yampdf_wasm_alloc(ptrBytes.byteLength);
      lengthTable = wasm.yampdf_wasm_alloc(ptrBytes.byteLength);
      if (!pointerTable || !lengthTable) throw new Error("Unable to allocate browser PDF merge tables");
      const view = new DataView(wasm.memory.buffer);
      pointers.forEach((pointer, index) => view.setUint32(pointerTable + index * 4, pointer, true));
      lengths.forEach((length, index) => view.setUint32(lengthTable + index * 4, length, true));
      result = wasm.yampdf_wasm_merge(pointerTable, lengthTable, pointers.length);
    } else {
      result = wasm.yampdf_wasm_repeat(pointers[0] ?? 0, buffers[0]?.byteLength ?? 0, request.copies ?? 0);
    }
    if (!result) throw new Error("Browser PDF adapter returned no result");
    if (!wasm.yampdf_wasm_result_is_ok(result)) {
      const error = wasmFailure(wasm, result);
      return { id: request.id, ok: false, ...error };
    }
    const dataPointer = wasm.yampdf_wasm_result_bytes_pointer(result);
    const dataLength = wasm.yampdf_wasm_result_bytes_length(result);
    const output = new Uint8Array(dataLength);
    output.set(new Uint8Array(wasm.memory.buffer, dataPointer, dataLength));
    return { id: request.id, ok: true, bytes: output.buffer };
  } catch (error) {
    return { id: request.id, ok: false, code: "ENGINE_UNAVAILABLE", message: error instanceof Error ? error.message : "Browser PDF adapter failed" };
  } finally {
    if (result) wasm.yampdf_wasm_result_release(result);
    if (pointerTable) wasm.yampdf_wasm_dealloc(pointerTable, pointers.length * 4);
    if (lengthTable) wasm.yampdf_wasm_dealloc(lengthTable, pointers.length * 4);
    for (let index = 0; index < pointers.length; index += 1) wasm.yampdf_wasm_dealloc(pointers[index]!, buffers[index]!.byteLength);
  }
}

async function inspect(file: File): Promise<number> {
  // Check ABI width before passing the size to Rust, which enforces the document limit.
  if (!file.size || file.size > 0xffff_ffff) return 0;
  const wasm = await adapter();
  const pointer = wasm.yampdf_wasm_alloc(file.size);
  if (!pointer) return 0;
  try {
    const bytes = await file.arrayBuffer();
    new Uint8Array(wasm.memory.buffer, pointer, file.size).set(new Uint8Array(bytes));
    return wasm.yampdf_wasm_inspect_pages(pointer, file.size);
  } finally {
    wasm.yampdf_wasm_dealloc(pointer, file.size);
  }
}

self.onmessage = ({ data }: MessageEvent<File | PdfOperationRequest>) => {
  if (data instanceof File) {
    void inspect(data).then(count => self.postMessage(count), () => self.postMessage(0));
    return;
  }
  void operate(data).then(response => {
    if (response.ok) self.postMessage(response, [response.bytes]);
    else self.postMessage(response);
  }, () => {
    self.postMessage({ id: data.id, ok: false, code: "ENGINE_UNAVAILABLE", message: "Browser PDF adapter failed" } satisfies PdfOperationResponse);
  });
};
