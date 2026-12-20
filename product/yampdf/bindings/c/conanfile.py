"""Local Conan 2 candidate recipe; public recipes use immutable release sources."""

from pathlib import Path
import re

from conan import ConanFile
from conan.errors import ConanInvalidConfiguration
from conan.tools.cmake import CMake, CMakeToolchain, cmake_layout
from conan.tools.files import copy


class YamPdfConan(ConanFile):
    name = "yampdf"
    package_type = "shared-library"
    license = "BSD-3-Clause"
    homepage = "https://github.com/CartagoGit/yampdf"
    description = "Rust-native PDF generation C ABI for C and C++"
    settings = "os", "arch", "compiler", "build_type"

    def set_version(self):
        if self.version is None:
            core = Path(self.recipe_folder) / "../../core/Cargo.toml"
            match = re.search(r'^version = "(\d+\.\d+\.\d+)"$', core.read_text(), re.MULTILINE)
            if not match:
                raise ConanInvalidConfiguration("Cannot resolve the YamPdf core version")
            self.version = match.group(1)

    def validate(self):
        if self.settings.os not in ("Linux", "Macos", "Windows"):
            raise ConanInvalidConfiguration("Unsupported YamPdf operating system")
        if self.settings.arch not in ("x86_64", "armv8"):
            raise ConanInvalidConfiguration("Unsupported YamPdf CPU")
        if self.settings.os == "Windows" and (self.settings.arch != "x86_64" or self.settings.compiler != "msvc"):
            raise ConanInvalidConfiguration("YamPdf requires Windows x64 MSVC")

    def export_sources(self):
        recipe = Path(self.recipe_folder)
        core = (recipe / "../../core").resolve()
        for entry in ("Cargo.toml", "Cargo.lock", "build.rs"):
            copy(self, entry, src=str(core), dst=str(Path(self.export_sources_folder) / "core"))
        for entry in ("src", "include", "contract", "toolchain"):
            copy(self, "*", src=str(core / entry), dst=str(Path(self.export_sources_folder) / "core" / entry))
        copy(self, "CMakeLists.txt", src=str(recipe), dst=self.export_sources_folder)
        copy(self, "*", src=str(recipe / "cmake"), dst=str(Path(self.export_sources_folder) / "cmake"))
        copy(self, "LICENSE", src=str((recipe / "../../../..").resolve()), dst=self.export_sources_folder)

    def layout(self):
        cmake_layout(self)

    def generate(self):
        toolchain = CMakeToolchain(self)
        toolchain.variables["YAMPDF_CORE_DIR"] = str(Path(self.source_folder) / "core")
        toolchain.variables["YAMPDF_LICENSE_FILE"] = str(Path(self.source_folder) / "LICENSE")
        toolchain.variables["YAMPDF_EXPECTED_VERSION"] = str(self.version)
        toolchain.generate()

    def build(self):
        cmake = CMake(self)
        cmake.configure()
        cmake.build()

    def package(self):
        CMake(self).install()
        copy(self, "LICENSE", src=self.source_folder, dst=str(Path(self.package_folder) / "licenses"))

    def package_info(self):
        self.cpp_info.set_property("cmake_file_name", "YamPdf")
        self.cpp_info.set_property("cmake_target_name", "yampdf::yampdf")
        self.cpp_info.libs = ["yampdf"]
