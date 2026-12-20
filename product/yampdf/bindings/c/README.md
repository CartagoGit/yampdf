# C and C++ packaging candidates

One Rust core provides `yampdf.h` and a shared C ABI library. C and C++ both
link the same exported CMake target. The ABI version follows the core's
`Cargo.toml`. The initial recipes are local candidates for Conan 2 and vcpkg.
Public registry availability and platform qualification require the corresponding
certified distribution tests.

## Build and install the package

From the monorepo root, with CMake, a native compiler and the matching Rust
toolchain available, run:

```console
cmake -S product/yampdf/bindings/c -B .cache/yampdf/c-abi -DCMAKE_BUILD_TYPE=Release
cmake --build .cache/yampdf/c-abi
cmake --install .cache/yampdf/c-abi --prefix .cache/yampdf/c-abi/install
```

A certified release archive assembly can reuse the already built native library
by configuring `YAMPDF_PREBUILT_DIR` and its independently recorded
`YAMPDF_LIBRARY_SHA256` (plus `YAMPDF_IMPORT_SHA256` on Windows). The CMake
configuration checks those digests before installation and does not rebuild Rust
in this mode. These archives provide the first-party binary distribution and
can serve package-manager recipes where their contribution policies permit.

The installed package contains the native shared library, C ABI header,
license, and relocatable `YamPdfConfig.cmake`. The CMake configuration
requires an exact core version if a version is requested.

```cmake
find_package(YamPdf CONFIG REQUIRED)
target_link_libraries(my_app PRIVATE yampdf::yampdf)
```

```c
#include <yampdf.h>
```

The header describes the contract and exactly-once buffer release requirements.
C++ consumers can use RAII owners with `yampdf_free`. The Rust core provisions
its verified headless browser for HTML rendering and accepts the documented
explicit browser override. No separate PDF engine is required.

## Local Conan and vcpkg candidates

The Conan recipe exports the core and its locked dependencies from the same
monorepo source. Running `conan create product/yampdf/bindings/c` creates a
local package candidate. The consumer requests `yampdf/<core version>` and
uses Conan's CMakeDeps and CMakeToolchain generators.

The local overlay port is under `ports/yampdf`. Run
`vcpkg install yampdf --overlay-ports=product/yampdf/bindings/c/ports` with a
supported dynamic triplet. Its manifest version must equal the Cargo core
version. Platform targets are native Linux glibc x64/arm64, macOS x64/arm64,
and Windows MSVC x64; each requires its own empirical qualification.

Conan Center generally builds packages from immutable public sources; its
CI can provide prebuilt packages to consumers. The local recipe must therefore
be adapted to the certified release source and checksum for community
submission. The vcpkg port can consume a certified native archive if accepted
by its maintainers, or build from the same immutable source otherwise. The local overlay intentionally references the monorepo because it
is a candidate for testing before community submission. The public installs
must be run and independently verified after acceptance by the registries.

## Consumer proof

After installation, configure and build the independent C and C++ examples:

```console
cmake -S product/yampdf/bindings/c/tests -B .cache/yampdf/c-consumers -DCMAKE_PREFIX_PATH="$(pwd)/.cache/yampdf/c-abi/install"
cmake --build .cache/yampdf/c-consumers
ctest --test-dir .cache/yampdf/c-consumers --output-on-failure
```

Both consumers create one A5 PDF and release all returned buffers. Package
qualification checks the file format, geometry, semantic text, integrity, and
native runtime cleanup independently for each consumer.
