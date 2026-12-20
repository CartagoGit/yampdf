cmake_minimum_required(VERSION 3.21)
project(YamPdf LANGUAGES C)

include(GNUInstallDirs)
include(CMakePackageConfigHelpers)

set(YAMPDF_CORE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../../core" CACHE PATH "YamPdf Rust core source")
set(YAMPDF_LICENSE_FILE "${CMAKE_CURRENT_SOURCE_DIR}/../../../../LICENSE" CACHE FILEPATH "YamPdf license")
set(YAMPDF_EXPECTED_VERSION "" CACHE STRING "Registry package version, when specified")
set(YAMPDF_RUST_TARGET "" CACHE STRING "Explicit supported Rust target triple")
set(YAMPDF_CARGO_TARGET_DIR "${CMAKE_CURRENT_BINARY_DIR}/cargo" CACHE PATH "Cargo target directory for this package build")
set(YAMPDF_PREBUILT_DIR "" CACHE PATH "Certified native build directory for archive assembly")
set(YAMPDF_LIBRARY_SHA256 "" CACHE STRING "Certified native shared-library digest")
set(YAMPDF_IMPORT_SHA256 "" CACHE STRING "Certified Windows import-library digest")

file(STRINGS "${YAMPDF_CORE_DIR}/Cargo.toml" _version_line REGEX "^version = \"[0-9]+\\.[0-9]+\\.[0-9]+\"$")
string(REGEX MATCH "[0-9]+\\.[0-9]+\\.[0-9]+" YAMPDF_VERSION "${_version_line}")
if(NOT YAMPDF_VERSION OR (YAMPDF_EXPECTED_VERSION AND NOT YAMPDF_VERSION STREQUAL YAMPDF_EXPECTED_VERSION))
    message(FATAL_ERROR "Registry package version must match the YamPdf core version")
endif()
if(NOT EXISTS "${YAMPDF_LICENSE_FILE}" OR NOT EXISTS "${YAMPDF_CORE_DIR}/include/yampdf.h")
    message(FATAL_ERROR "YamPdf license and C ABI header are required")
endif()

string(TOLOWER "${CMAKE_SYSTEM_PROCESSOR}" _processor)
if(_processor MATCHES "^(amd64|x86_64|x64)$")
    set(_rust_arch x86_64)
elseif(_processor MATCHES "^(aarch64|arm64)$")
    set(_rust_arch aarch64)
else()
    message(FATAL_ERROR "Unsupported YamPdf processor: ${CMAKE_SYSTEM_PROCESSOR}")
endif()
if(CMAKE_SYSTEM_NAME STREQUAL "Linux")
    include(CheckCSourceCompiles)
    check_c_source_compiles("#include <features.h>
#ifndef __GLIBC__
#error glibc is required
#endif
int main(void) { return 0; }" YAMPDF_TARGET_GLIBC)
    if(NOT YAMPDF_TARGET_GLIBC)
        message(FATAL_ERROR "The YamPdf C ABI package currently requires Linux glibc")
    endif()
    set(_native_target "${_rust_arch}-unknown-linux-gnu")
    set(_library "libyampdf.so")
elseif(CMAKE_SYSTEM_NAME STREQUAL "Darwin")
    set(_native_target "${_rust_arch}-apple-darwin")
    set(_library "libyampdf.dylib")
elseif(CMAKE_SYSTEM_NAME STREQUAL "Windows" AND MSVC AND _rust_arch STREQUAL "x86_64")
    set(_native_target "x86_64-pc-windows-msvc")
    set(_library "yampdf.dll")
else()
    message(FATAL_ERROR "Unsupported YamPdf C ABI platform")
endif()
if(YAMPDF_RUST_TARGET AND NOT YAMPDF_RUST_TARGET STREQUAL _native_target)
    message(FATAL_ERROR "Rust target ${YAMPDF_RUST_TARGET} does not match ${_native_target}")
endif()
set(YAMPDF_RUST_TARGET "${_native_target}")

if(YAMPDF_PREBUILT_DIR)
    # The certified build supplies bytes and independently recorded digests.
    # Verify both at configuration and immediately before installation.
    set(_artifact_dir "${YAMPDF_PREBUILT_DIR}")
    set(_verify_script "${CMAKE_CURRENT_SOURCE_DIR}/cmake/VerifyNative.cmake")
    include("${_verify_script}")
    yampdf_verify_native("${_artifact_dir}/${_library}" "${YAMPDF_LIBRARY_SHA256}")
    install(CODE "include(\"${_verify_script}\")
yampdf_verify_native(\"${_artifact_dir}/${_library}\" \"${YAMPDF_LIBRARY_SHA256}\")")
    if(WIN32)
        yampdf_verify_native("${_artifact_dir}/yampdf.dll.lib" "${YAMPDF_IMPORT_SHA256}")
        install(CODE "yampdf_verify_native(\"${_artifact_dir}/yampdf.dll.lib\" \"${YAMPDF_IMPORT_SHA256}\")")
    endif()
else()
    if(YAMPDF_LIBRARY_SHA256 OR YAMPDF_IMPORT_SHA256)
        message(FATAL_ERROR "Certified digests require YAMPDF_PREBUILT_DIR")
    endif()
    find_program(CARGO_EXECUTABLE cargo REQUIRED)
    # Use this package's Cargo directory and one release profile for every C/C++
    # consumer configuration. The C ABI carries no debug-dependent C++ layout.
    get_filename_component(_cargo_dir "${YAMPDF_CARGO_TARGET_DIR}" ABSOLUTE)
    set(_artifact_dir "${_cargo_dir}/${YAMPDF_RUST_TARGET}/release")
    add_custom_target(yampdf_core ALL
        COMMAND "${CARGO_EXECUTABLE}" build --manifest-path "${YAMPDF_CORE_DIR}/Cargo.toml"
            --locked --release --lib --target "${YAMPDF_RUST_TARGET}" --target-dir "${_cargo_dir}"
        BYPRODUCTS "${_artifact_dir}/${_library}"
        COMMENT "Build the YamPdf Rust C ABI (${YAMPDF_RUST_TARGET})"
        VERBATIM)
endif()

if(WIN32)
    set(YAMPDF_RUNTIME_FILE "${CMAKE_INSTALL_BINDIR}/${_library}")
    set(YAMPDF_IMPORT_FILE "${CMAKE_INSTALL_LIBDIR}/yampdf.lib")
    install(FILES "${_artifact_dir}/${_library}" DESTINATION "${CMAKE_INSTALL_BINDIR}")
    install(FILES "${_artifact_dir}/yampdf.dll.lib" DESTINATION "${CMAKE_INSTALL_LIBDIR}" RENAME yampdf.lib)
else()
    set(YAMPDF_RUNTIME_FILE "${CMAKE_INSTALL_LIBDIR}/${_library}")
    set(YAMPDF_IMPORT_FILE "")
    install(FILES "${_artifact_dir}/${_library}" DESTINATION "${CMAKE_INSTALL_LIBDIR}")
endif()
set(YAMPDF_HEADER_DIR "${CMAKE_INSTALL_INCLUDEDIR}")
install(FILES "${YAMPDF_CORE_DIR}/include/yampdf.h" DESTINATION "${YAMPDF_HEADER_DIR}")
install(FILES "${YAMPDF_LICENSE_FILE}" DESTINATION "${CMAKE_INSTALL_DATADIR}/yampdf" RENAME copyright)

set(_package_dir "${CMAKE_INSTALL_LIBDIR}/cmake/YamPdf")
configure_package_config_file(cmake/YamPdfConfig.cmake.in "${CMAKE_CURRENT_BINARY_DIR}/YamPdfConfig.cmake"
    INSTALL_DESTINATION "${_package_dir}"
    PATH_VARS YAMPDF_RUNTIME_FILE YAMPDF_IMPORT_FILE YAMPDF_HEADER_DIR)
write_basic_package_version_file("${CMAKE_CURRENT_BINARY_DIR}/YamPdfConfigVersion.cmake"
    VERSION "${YAMPDF_VERSION}" COMPATIBILITY ExactVersion)
install(FILES "${CMAKE_CURRENT_BINARY_DIR}/YamPdfConfig.cmake"
    "${CMAKE_CURRENT_BINARY_DIR}/YamPdfConfigVersion.cmake" DESTINATION "${_package_dir}")
