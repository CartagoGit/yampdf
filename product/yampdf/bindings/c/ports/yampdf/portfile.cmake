# Local monorepo overlay candidate. A community port must replace this source
# path with vcpkg_from_github using the certified release commit and SHA512.
vcpkg_check_linkage(ONLY_DYNAMIC_LIBRARY)
get_filename_component(YAMPDF_BINDING_DIR "${CURRENT_PORT_DIR}/../.." REALPATH)
get_filename_component(YAMPDF_CORE_DIR "${YAMPDF_BINDING_DIR}/../../core" REALPATH)
get_filename_component(YAMPDF_LICENSE_FILE "${YAMPDF_BINDING_DIR}/../../../../LICENSE" REALPATH)
if(NOT EXISTS "${YAMPDF_CORE_DIR}/Cargo.toml")
    message(FATAL_ERROR "The local YamPdf overlay must remain in the monorepo")
endif()

vcpkg_cmake_configure(SOURCE_PATH "${YAMPDF_BINDING_DIR}"
    OPTIONS
        "-DYAMPDF_CORE_DIR=${YAMPDF_CORE_DIR}"
        "-DYAMPDF_LICENSE_FILE=${YAMPDF_LICENSE_FILE}"
        "-DYAMPDF_EXPECTED_VERSION=${VERSION}"
        "-DYAMPDF_CARGO_TARGET_DIR=${CURRENT_BUILDTREES_DIR}/cargo-${TARGET_TRIPLET}")
vcpkg_cmake_install()
vcpkg_cmake_config_fixup(PACKAGE_NAME yampdf CONFIG_PATH lib/cmake/YamPdf)
file(REMOVE_RECURSE "${CURRENT_PACKAGES_DIR}/debug/include" "${CURRENT_PACKAGES_DIR}/debug/share")
vcpkg_copy_pdbs()
vcpkg_install_copyright(FILE_LIST "${YAMPDF_LICENSE_FILE}")
