import type { CompiledCapabilityCatalog } from "../../../../libs/capabilities/capability.model.ts";
import { buildCSource } from "../../../../libs/capabilities/sdk-c-source.service.ts";
import { buildSdkOperationExample, type SdkOperationExample } from "../../../../libs/capabilities/sdk-operation-examples.service.ts";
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

function nativeSource(language: NativeLanguage, { job }: Design): string {
  const json = JSON.stringify(job);
  switch (language) {
    case "c":
      return buildCSource(job);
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
    std::ofstream out("output.pdf", std::ios::binary);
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
    save(&pdf, "output.pdf", &SaveOptions { overwrite: false })?;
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
File.binwrite('output.pdf', client.execute(job))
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
  if (!design || operation !== "render" || !catalog.operations.some(op => op.id === operation && op.available !== false)) return null;
  const id = language as NativeLanguage;
  const archive = channels?.find(lane => lane.id === id);
  const installation = (id === "c" || id === "cpp") && archive?.availability === "verified-publication"
    ? { kind: "published" as const, version: archive.version, url: archive.installation.url, command: standaloneCommand(id, archive) }
    : installations?.[id] ?? null;
  return {
    language, operationId: operation, entrypoint: nativeExamples[id].entrypoint, resultKind: "pdf",
    source: nativeSource(id, design),
    setup: {
      installation, needsBrowser: true, needsWorker: id === "ruby",
      prerequisites: [],
    },
  };
}
