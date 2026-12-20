#include <cstring>
#include <fstream>
#include <iostream>
#include <memory>
#include <yampdf.h>

int main(int argc, char **argv) {
    if (argc != 2 || !yampdf_version()) return 1;
    const char *job = R"({"contractVersion":0,"operation":"render","html":"<p>YamPdf C++ consumer</p>","size":"A5","network":false})";
    uint8_t *raw_pdf = nullptr;
    std::size_t length = 0;
    char *raw_error = nullptr;
    const auto result = yampdf_render_json(job, nullptr, &raw_pdf, &length, &raw_error);
    const auto release_pdf = [length](uint8_t *p) { yampdf_free(p, length); };
    const auto release_error = [](char *p) { yampdf_free(reinterpret_cast<uint8_t *>(p), 0); };
    const std::unique_ptr<uint8_t, decltype(release_pdf)> pdf(raw_pdf, release_pdf);
    const std::unique_ptr<char, decltype(release_error)> diagnostic(raw_error, release_error);
    if (result != YAMPDF_OK || !pdf || length < 5 || std::memcmp(pdf.get(), "%PDF-", 5) != 0) {
        if (diagnostic) std::cerr << diagnostic.get() << '\n';
        return 2;
    }
    std::ofstream output(argv[1], std::ios::binary);
    output.write(reinterpret_cast<const char *>(pdf.get()), static_cast<std::streamsize>(length));
    output.close();
    return output ? 0 : 3;
}
