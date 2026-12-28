import { CANONICAL_RELEASE_REPOSITORY } from '../../../libs/package-downloads/downloads.model.ts';

const repository = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}`;

export function nativeSdkReadme(version: string, abiVersion: number, commit: string): string {
	return `# YamPdf C and C++ SDK ${version}

This SDK targets Linux x86-64 glibc. It exports ABI ${abiVersion} and
uses the shared C ABI from both C99 and C++11.

\`\`\`cmake
find_package(YamPdf CONFIG REQUIRED)
target_link_libraries(my_target PRIVATE YamPdf::YamPdf)
\`\`\`

Pass the extracted SDK directory as \`-DCMAKE_PREFIX_PATH\` when configuring your
project, and include \`<yampdf.h>\`. Run \`sha256sum --check SHA256SUMS\` from the
SDK directory to verify the extracted files.

For HTML rendering, \`./yampdf-engine ensure managed\` prepares the pinned browser
in your user cache. The library uses the verified activation and can reuse it
with \`YAMPDF_OFFLINE=1\`. SCSS/Sass uses the separately managed runtime. The
runtime pin manifests are in \`core/toolchain/\`.

See the [YamPdf distribution guide](https://cartagogit.github.io/yampdf/distribution/)
for current compatibility and the [C API header](${repository}/blob/${commit}/product/yampdf/core/include/yampdf.h)
for the exact API. The [C99 and C++11 CMake examples](${repository}/tree/${commit}/product/yampdf/core/tests/fixtures/native-sdk)
and [packaging guide](${repository}/blob/${commit}/docs/packaging.md) describe the
installation and ownership rules. \`native-sdk.json\` identifies the core
version, target and source. \`native-core.cdx.json\` records the locked native
dependency graph and the library digest.
`;
}
