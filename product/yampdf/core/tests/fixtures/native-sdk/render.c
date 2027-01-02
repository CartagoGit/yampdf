#include <stdio.h>
#include <string.h>
#include <yampdf.h>

static int render(const char *job, const char *engine, const char *output) {
    uint8_t *pdf = NULL;
    size_t length = 0;
    char *diagnostic = NULL;
    const int32_t result = yampdf_render_json(job, engine, &pdf, &length, &diagnostic);
    if (result != YAMPDF_OK || diagnostic || !pdf || length < 5 || memcmp(pdf, "%PDF-", 5) != 0) {
        fprintf(stderr, "render failed: %s\n", diagnostic ? diagnostic : "invalid PDF result");
        yampdf_free((uint8_t *)diagnostic, 0);
        yampdf_free(pdf, length);
        return 0;
    }
    FILE *file = fopen(output, "wb");
    const int written = file && fwrite(pdf, 1, length, file) == length;
    const int closed = file && fclose(file) == 0;
    yampdf_free(pdf, length);
    return written && closed;
}

int main(int argc, char **argv) {
    if ((argc != 2 && argc != 3) || strcmp(yampdf_version(), argv[1]) != 0) {
        fprintf(stderr, "unexpected YamPdf ABI version: %s\n", yampdf_version());
        return 1;
    }

    uint8_t *pdf = NULL;
    size_t length = 0;
    char *diagnostic = NULL;
    const char *engine = argc == 3 ? argv[2] : NULL;
    const int32_t invalid = yampdf_render_json("{}", engine, &pdf, &length, &diagnostic);
    const int rejected = invalid == YAMPDF_ERR && !pdf && length == 0 && diagnostic
        && strstr(diagnostic, "\"code\":\"INVALID_INPUT\"") != NULL;
    yampdf_free((uint8_t *)diagnostic, 0);
    yampdf_free(pdf, length);
    if (!rejected) {
        fprintf(stderr, "invalid job did not return the expected ABI diagnostic\n");
        return 1;
    }

    const char *document = "{\"contractVersion\":0,\"operation\":\"render\","
        "\"html\":\"<p>YamPdf native SDK consumer</p>\",\"size\":\"A5\"}";
    const char *repeat = "{\"contractVersion\":0,\"operation\":\"repeat\","
        "\"html\":\"<p>YamPdf native SDK consumer</p>\",\"size\":\"A5\",\"repeat\":{\"count\":2}}";
    return render(document, engine, "render.pdf") && render(repeat, engine, "repeat.pdf") ? 0 : 1;
}
