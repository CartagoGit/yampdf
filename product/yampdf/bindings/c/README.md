# Local C and C++ package candidates

The [native SDK](../../../../docs/packaging.md) supplies one header, shared
library and CMake package for C99 and C++11 on Linux x86-64 glibc. The local
Conan 2 recipe and vcpkg overlay both consume this archive. Neither candidate
is a public registry release.

## Stage from an existing release

Obtain the SDK from the matching core release and follow the
[distribution guide](https://cartagogit.github.io/yampdf/distribution/) to
verify its provenance. From the repository root, set `SDK_ARCHIVE` to the
archive path, retaining its original filename. Use a fresh private directory.

```console
mkdir -p .cache/yampdf
stage=$(mktemp -d "$PWD/.cache/yampdf/candidates.XXXXXXXX")
bun tools/scripts/package/native-sdk-candidates.script.ts "$SDK_ARCHIVE" "$stage/yampdf"
```

Staging requires a verified release ledger entry for both languages at the
released core version and commit. It checks the archive name, length and
SHA-256 before writing any package inputs. A pending core release with no
matching SDK blocks staging. Both local recipes check the version and
SHA-256 again at installation. Keep these generated files out of Git.

With CMake 3.19 or newer, try the Conan recipe in a private Conan home with a
Linux x86-64 profile, or use the overlay with a dynamic Linux x64 triplet.

```console
conan create "$stage/yampdf" --no-remote
vcpkg install yampdf --overlay-ports="$stage" --triplet=x64-linux-dynamic
```

Use the package manager's CMake toolchain for discovery. The local recipes
forward to the SDK's original CMake config and preserve its license, notices,
SBOM, engine helper and runtime pins under `share/yampdf`.

```cmake
find_package(YamPdf CONFIG REQUIRED)
target_link_libraries(my_target PRIVATE YamPdf::YamPdf)
```

Include `<yampdf.h>`. The [standalone C99 and C++11 examples](../../core/tests/fixtures/native-sdk)
show explicit buffer release and C++ ownership using `std::unique_ptr`. Both
exercise invalid input, one-page rendering and two-page repetition.

## Local verification scope

The initial check used the ledger-verified core 0.19.0 archive, CMake 3.25.1
and GCC 12.2 in the disconnected Linux x86-64 toolbox. Both examples linked
after relocating the install. The SDK consumer check verified A5 page counts,
text, PDF integrity, cold and cached browser execution, and cleanup. The loader
reported a weak GLIBC_2.39 version warning on this image. Both invocations
succeeded in each language.

The installed archive, portfile logic and Python recipe syntax were checked.
The toolbox lacked Conan and vcpkg, so their full local install commands remain
unverified. Registry acceptance and public installs require separate evidence.
