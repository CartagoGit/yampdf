import type { CompiledCapabilityCatalog } from "../../../../libs/capabilities/capability.model.ts";
import { buildCSource } from "../../../../libs/capabilities/sdk-c-source.service.ts";
import { buildSdkOperationExample, pageSelection, sdkRenderExampleJob, selectionOrder, type SdkOperationExample } from "../../../../libs/capabilities/sdk-operation-examples.service.ts";
import type { PackageInstallation } from "../../../../libs/package-downloads/downloads.model.ts";
import type { NativeDistributionLane } from "../../../../libs/package-downloads/native-distribution.service.ts";
import type { playgroundDesigns } from "./playground-designs.service.ts";

type Design = typeof playgroundDesigns[number];
export const nativeExamples = {
  core: { title: "Rust", entrypoint: "main.rs", runtime: "rustc" },
  ruby: { title: "Ruby", entrypoint: "example.rb", runtime: "ruby" },
  c: { title: "C", entrypoint: "main.c", runtime: "gcc" },
  cpp: { title: "C++", entrypoint: "main.cpp", runtime: "gpp" },
} as const;
type NativeLanguage = keyof typeof nativeExamples;

function rustProgram(body: string): string {
  return `fn main() -> Result<(), Box<dyn std::error::Error>> {
    ${body}
    Ok(())
}
`;
}

function rustFileSource(operation: string): string | null {
  const limits = `let mib = 1024 * 1024;
    let limits = BulkMergeLimits::conservative(
        2, 8 * mib, 16 * mib, 100_000, 500, 32 * mib,
        4 << 20, 32 << 20, 128 << 20,
    );`;
  switch (operation) {
    case "merge":
      return rustProgram(`let files = [std::fs::read("first.pdf")?, std::fs::read("second.pdf")?];
    let pdf = yampdf::pdf_service::merge_bytes(&files, "merge")?;
    std::fs::write("merged.pdf", pdf)?;`);
    case "mergeFiles":
      return rustProgram(`use yampdf::pdf_service::{merge_files_to_path, BulkMergeLimits};
    ${limits}
    merge_files_to_path(
        &["first.pdf", "second.pdf"], std::path::Path::new("merged.pdf"),
        false, limits, &std::sync::atomic::AtomicBool::new(false),
    )?;`);
    case "arrangePages":
      return rustProgram(`use yampdf::pdf_service::{arrange_pages_in_order, BulkMergeLimits, PageParity, PageSelection};
    ${limits}
    let files = [std::fs::read("first.pdf")?, std::fs::read("second.pdf")?];
    let first = PageSelection {
        source_index: 0, from: 1, to: None, parity: PageParity::All,
        reverse: false, rotation_degrees: 0,
    };
    let second = PageSelection { source_index: 1, reverse: true, rotation_degrees: 90, ..first };
    let pdf = arrange_pages_in_order(&files, &[first, second], limits, false, true, "arrangePages")?;
    std::fs::write("arranged.pdf", pdf)?;`);
    case "save":
      return rustProgram(`use yampdf::save_service::{save, SaveOptions};
    let pdf = std::fs::read("source.pdf")?;
    save(&pdf, "saved.pdf", &SaveOptions { overwrite: false })?;`);
    case "inspect":
      return rustProgram(`let info = yampdf::pdf_service::inspect(&std::fs::read("source.pdf")?, "inspect")?;
    let boxes = info.boxes_mm.iter()
        .map(|(w, h)| format!(r#"{{"w":{w},"h":{h}}}"#))
        .collect::<Vec<_>>().join(",");
    println!(r#"{{"pages":{},"boxesMm":[{}],"encrypted":{}}}"#, info.pages, boxes, info.encrypted);`);
    case "split":
      return rustProgram(`let pdf = std::fs::read("source.pdf")?;
    let parts = yampdf::pdf_service::split(&pdf, &["1-2".into(), "3".into()], "split")?;
    for (index, bytes) in parts.iter().enumerate() {
        std::fs::write(format!("part-{}.pdf", index + 1), bytes)?;
    }`);
    default: return null;
  }
}

function rubyFileSource(operation: string): string | null {
  const actions: Record<string, string> = {
    merge: "File.binwrite('merged.pdf', client.merge(['first.pdf', 'second.pdf']))",
    inspect: "puts JSON.pretty_generate(client.inspect_pdf('source.pdf'))",
    mergeFiles: `client.execute(contractVersion: 0, operation: 'mergeFiles',
               filePaths: ['first.pdf', 'second.pdf'], outputPath: 'merged.pdf')`,
    arrangePages: `selections = JSON.parse('${JSON.stringify(pageSelection)}')
pdf = client.execute(contractVersion: 0, operation: 'arrangePages',
                     inputs: ['first.pdf', 'second.pdf'], selections: selections,
                     selectionOrder: '${selectionOrder}')
File.binwrite('arranged.pdf', pdf)`,
    save: `require 'base64'
bytes = Base64.strict_encode64(File.binread('source.pdf'))
client.execute(contractVersion: 0, operation: 'save', path: 'saved.pdf', bytesBase64: bytes)`,
  };
  if (!Object.hasOwn(actions, operation)) return null;
  return `require 'json'
require 'yampdf'

client = YamPdf::Client.new
${actions[operation]}
`;
}

function nativeSource(language: NativeLanguage, operation: string, design?: Design): string | null {
  const job = design?.job ?? sdkRenderExampleJob(operation)
    ?? (operation === "compose" ? { contractVersion: 0, operation, inputs: ["source.pdf"], sheet: "A4" } : null);
  if (!job) {
    if (language === "core") return rustFileSource(operation);
    if (language === "ruby") return rubyFileSource(operation);
    return null;
  }
  const output = operation === "compose" ? "composed.pdf" : "output.pdf";
  const json = JSON.stringify(job);
  switch (language) {
    case "c":
      return buildCSource(job, [], output);
    case "cpp":
      return `#include <fstream>
#include <iostream>
#include "yampdf.h"

int main() {
    const char* job = ${JSON.stringify(json)};
    uint8_t* pdf = nullptr;
    size_t size = 0;
    char* error = nullptr;
    if (yampdf_render_json(job, nullptr, &pdf, &size, &error) != YAMPDF_OK) {
        if (error) std::cerr << error << '\\n';
        yampdf_free(reinterpret_cast<uint8_t*>(error), 0);
        return 1;
    }
    std::ofstream out("${output}", std::ios::binary);
    out.write(reinterpret_cast<const char*>(pdf), size);
    out.close();
    yampdf_free(pdf, size);
    return out ? 0 : 1;
}
`;
    case "core":
      return `use yampdf::save_service::{save, SaveOptions};

fn main() -> Result<(), yampdf::YamPdfError> {
    let job = ${JSON.stringify(json)};
    let pdf = yampdf::render_json(job, None)?;
    save(&pdf, "${output}", &SaveOptions { overwrite: false })?;
    Ok(())
}
`;
    case "ruby":
      return `require 'json'
require 'yampdf'

job = JSON.parse(<<~'DOCUMENT')
${JSON.stringify(job, null, 2)}
DOCUMENT
client = YamPdf::Client.new
File.binwrite('${output}', client.execute(job))
`;
  }
}

// The SDK archive contains the header and library. A pasted program does not need a CMake project.
function standaloneCommand(id: 'c' | 'cpp', archive: Extract<NativeDistributionLane, { availability: 'verified-publication' }>): string {
  const compiler = id === 'cpp' ? 'g++ -std=c++11' : 'gcc -std=c99';
  const commands = [
    'sdk="$(mktemp -d)"',
    `trap 'rm -rf -- "$sdk"' EXIT`,
    `curl --fail --location '${archive.installation.url}' -o "$sdk/package.tar.gz"`,
    `printf '%s  %s\\n' '${archive.sha256}' "$sdk/package.tar.gz" | sha256sum --check`,
    'tar -xzf "$sdk/package.tar.gz" -C "$sdk" --strip-components=1',
    `${compiler} ${nativeExamples[id].entrypoint} -I"$sdk/include" -L"$sdk" -Wl,-rpath,"$sdk" -lyampdf -o "$sdk/example"`,
    '"$sdk/example"',
  ];
  return `(\n  ${commands.join(' &&\n  ')}\n)`;
}

/** Additional compiled examples do not register new live authoring runtimes. */
export function galleryExample(
  catalog: CompiledCapabilityCatalog, language: string, operation: string, design?: Design,
  installations?: Record<string, PackageInstallation>, channels?: readonly NativeDistributionLane[],
): SdkOperationExample | null {
  if (!Object.hasOwn(nativeExamples, language)) return buildSdkOperationExample(catalog, language, operation, design?.job);
  const capability = catalog.operations.find(op => op.id === operation && op.available !== false);
  if (!capability || (design && operation !== "render")) return null;
  const id = language as NativeLanguage;
  const source = nativeSource(id, operation, design);
  if (!source) return null;
  const archive = channels?.find(lane => lane.id === id);
  const installation = (id === "c" || id === "cpp") && archive?.availability === "verified-publication"
    ? { kind: "published" as const, version: archive.version, url: archive.installation.url, command: standaloneCommand(id, archive) }
    : installations?.[id] ?? null;
  return {
    language, operationId: operation, entrypoint: nativeExamples[id].entrypoint, resultKind: capability.resultKind,
    source,
    setup: {
      installation, needsBrowser: Boolean(sdkRenderExampleJob(operation)), needsWorker: id === "ruby",
      prerequisites: [],
    },
  };
}
