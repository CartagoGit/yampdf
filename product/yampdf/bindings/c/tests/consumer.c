#include <stdio.h>
#include <string.h>
#include <yampdf.h>

int main(int argc, char **argv) {
    const char *job = "{\"contractVersion\":0,\"operation\":\"render\","
                      "\"html\":\"<p>YamPdf C consumer</p>\",\"size\":\"A5\",\"network\":false}";
    uint8_t *pdf = NULL;
    size_t length = 0;
    char *diagnostic = NULL;
    if (argc != 2 || !yampdf_version()) return 1;
    int result = yampdf_render_json(job, NULL, &pdf, &length, &diagnostic);
    if (result != YAMPDF_OK || !pdf || length < 5 || memcmp(pdf, "%PDF-", 5) != 0) {
        if (diagnostic) fprintf(stderr, "%s\n", diagnostic);
        yampdf_free((uint8_t *)diagnostic, 0);
        yampdf_free(pdf, length);
        return 2;
    }
    FILE *output = fopen(argv[1], "wb");
    int failed = !output;
    if (output) {
        failed = fwrite(pdf, 1, length, output) != length;
        if (fclose(output) != 0) failed = 1;
    }
    yampdf_free(pdf, length);
    yampdf_free((uint8_t *)diagnostic, 0);
    return failed ? 3 : 0;
}
