#include <cstring>
#include <fstream>
#include <iostream>
#include <memory>
#include <yampdf.h>

static bool run(const char *job, const char *engine, const char *output) {
    uint8_t *raw_pdf = nullptr;
    std::size_t length = 0;
    char *raw_error = nullptr;
    const auto result = yampdf_render_json(job, engine, &raw_pdf, &length, &raw_error);
    const auto release_pdf = [length](uint8_t *p) { yampdf_free(p, length); };
    const auto release_error = [](char *p) { yampdf_free(reinterpret_cast<uint8_t *>(p), 0); };
    const std::unique_ptr<uint8_t, decltype(release_pdf)> pdf(raw_pdf, release_pdf);
    const std::unique_ptr<char, decltype(release_error)> diagnostic(raw_error, release_error);

    if (!output) {
        return result == YAMPDF_ERR && !pdf && length == 0 && diagnostic
            && std::strstr(diagnostic.get(), "\"code\":\"INVALID_INPUT\"");
    }
    if (result != YAMPDF_OK || diagnostic || !pdf || length < 5 || std::memcmp(pdf.get(), "%PDF-", 5)) {
        if (diagnostic) std::cerr << diagnostic.get() << '\n';
        return false;
    }
    std::ofstream file(output, std::ios::binary);
    file.write(reinterpret_cast<const char *>(pdf.get()), static_cast<std::streamsize>(length));
    file.close();
    return file.good();
}

int main(int argc, char **argv) {
    if ((argc != 2 && argc != 3) || std::strcmp(yampdf_version(), argv[1])) return 1;
    const char *engine = argc == 3 ? argv[2] : nullptr;
    const char *document = R"({"contractVersion":0,"operation":"render","html":"<p>YamPdf native SDK consumer</p>","size":"A5"})";
    const char *repeat = R"({"contractVersion":0,"operation":"repeat","html":"<p>YamPdf native SDK consumer</p>","size":"A5","repeat":{"count":2}})";
    return run("{}", engine, nullptr) && run(document, engine, "render.pdf")
        && run(repeat, engine, "repeat.pdf") ? 0 : 1;
}
