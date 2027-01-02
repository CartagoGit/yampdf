/* YamPdf C ABI — universal adapter boundary (ADR-005, roadmap S10).
 * One core compiled once per platform; every language adapter consumes this
 * header + the shared library. Memory: every returned buffer is owned by the
 * caller after return and MUST be released with yampdf_free exactly once.
 * Errors are stable contract-v0 codes delivered as JSON diagnostics. */
#ifndef YAMPDF_H
#define YAMPDF_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define YAMPDF_OK 0
#define YAMPDF_ERR 1

/* Render a neutral contract-v0 job (JSON, UTF-8, NUL-terminated).
 * job_json:       {"contractVersion":0,"operation":"render","html":"…",
 *                  "size":["100mm","50mm"], "styles":[{"type":"css","content":"…"}]}
 * Supported operations: render, renderBatch, repeat (count), and compose.
 * For merge, split, inspect, and save, use the framed worker API.
 * chrome_override: NULL to resolve the pinned provisioned engine, or an
 *                  explicit approved binary path (never a PATH search).
 * Pass three distinct, writable output slots. If any slot pointer is NULL,
 * the call returns YAMPDF_ERR without reading the job or writing ANY slot.
 * No diagnostic or other allocation is returned in that case.
 * With all three slots supplied, the following rules apply.
 * On YAMPDF_OK:  *out_pdf and *out_len describe PDF bytes (free: yampdf_free(p, len)),
 *                *out_json = NULL.
 * On YAMPDF_ERR: *out_json = diagnostic JSON {"ok":false,"code","operation",
 *                "message"} (free: yampdf_free(p, 0)), *out_pdf = NULL, *out_len = 0.
 * Stable codes: INVALID_INPUT, RESOURCE_MISSING, ENGINE_UNAVAILABLE,
 * ENGINE_VERSION_MISMATCH, RENDER_TIMEOUT, IO_ERROR, PDF_INVALID, OVERFLOW,
 * CANCELLED, COMPILE_FAILED, SECURITY_POLICY, UNSUPPORTED_CAPABILITY,
 * UNSUPPORTED_PLATFORM. */
int32_t yampdf_render_json(const char *job_json,
                           const char *chrome_override,
                           uint8_t **out_pdf,
                           size_t *out_len,
                           char **out_json);

/* Free a buffer returned by yampdf_render_json. len = PDF length, or 0 for
 * JSON diagnostic strings. NULL is a no-op. */
void yampdf_free(uint8_t *p, size_t len);

/* Library version (static string — do NOT free). */
const char *yampdf_version(void);

#ifdef __cplusplus
}
#endif
#endif /* YAMPDF_H */