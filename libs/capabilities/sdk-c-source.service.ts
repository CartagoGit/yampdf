import jobSchema from '../../product/yampdf/core/contract/job.schema.json';

export interface CSourceFileSlot {
	readonly path: string;
	readonly jobPath: readonly (string | number)[];
	readonly format: 'text' | 'json';
}

function sourceParts(job: unknown, slots: readonly CSourceFileSlot[]): (string | CSourceFileSlot)[] {
	const slotsByPath = new Map(slots.map((slot) => [JSON.stringify(slot.jobPath), slot]));
	const parts: (string | CSourceFileSlot)[] = [];
	let literal: string[] = [];
	const flush = () => {
		if (literal.length) parts.push(literal.join(''));
		literal = [];
	};
	const write = (value: unknown, path: CSourceFileSlot['jobPath']): void => {
		const slot = slotsByPath.get(JSON.stringify(path));
		if (slot) {
			flush();
			parts.push(slot);
		} else if (Array.isArray(value)) {
			literal.push('[');
			value.forEach((item, index) => {
				if (index) literal.push(',');
				write(item, [...path, index]);
			});
			literal.push(']');
		} else if (value !== null && typeof value === 'object') {
			literal.push('{');
			Object.entries(value).forEach(([key, item], index) => {
				if (index) literal.push(',');
				literal.push(JSON.stringify(key), ':');
				write(item, [...path, key]);
			});
			literal.push('}');
		} else {
			literal.push(JSON.stringify(value));
		}
	};
	write(job, []);
	flush();
	return parts;
}

function renderJobSource(output: 'output.pdf' | 'composed.pdf'): string {
	return `static int render_job(const char *job) {
  uint8_t *pdf = NULL;
  size_t pdf_len = 0;
  char *diagnostic = NULL;
  int32_t result = yampdf_render_json(job, NULL, &pdf, &pdf_len, &diagnostic);
  if (result != YAMPDF_OK) {
    fprintf(stderr, "%s\\n", diagnostic ? diagnostic : "YamPdf rendering failed");
    yampdf_free((uint8_t *)diagnostic, 0);
    return 1;
  }
  FILE *out = fopen("${output}", "wb");
  int saved = 0;
  if (out) {
    saved = fwrite(pdf, 1, pdf_len, out) == pdf_len;
    if (fclose(out) != 0) saved = 0;
  }
  yampdf_free(pdf, pdf_len);
  if (!saved) fputs("Could not save ${output}\\n", stderr);
  return saved ? 0 : 1;
}`;
}

function fileReaders(): string {
	const requestBytes = jobSchema['x-yampdf-inline-pdf-limits'].requestBytes;
	return `enum { JOB_LIMIT = ${requestBytes} };
enum PartKind { LITERAL, TEXT_FILE, JSON_FILE };
struct Part { enum PartKind kind; const char *value; };
struct Job { char *bytes; size_t length; size_t capacity; };

static int append(struct Job *job, const char *value, size_t count) {
  if (count > JOB_LIMIT - job->length) return 0;
  const size_t required = job->length + count + 1;
  if (required > job->capacity) {
    size_t capacity = job->capacity ? job->capacity : 4096;
    while (capacity < required) {
      capacity = capacity <= (JOB_LIMIT + 1) / 2 ? capacity * 2 : JOB_LIMIT + 1;
    }
    char *bytes = realloc(job->bytes, capacity);
    if (!bytes) return 0;
    job->bytes = bytes;
    job->capacity = capacity;
  }
  memcpy(job->bytes + job->length, value, count);
  job->length += count;
  job->bytes[job->length] = '\\0';
  return 1;
}

static int append_json_character(struct Job *job, unsigned char byte) {
  if (byte == '"' || byte == '\\\\') {
    const char escape[] = { '\\\\', (char)byte };
    return append(job, escape, sizeof escape);
  }
  if (byte < 32) {
    static const char hex[] = "0123456789abcdef";
    const char escape[] = { '\\\\', 'u', '0', '0', hex[byte >> 4], hex[byte & 15] };
    return append(job, escape, sizeof escape);
  }
  const char character = (char)byte;
  return append(job, &character, 1);
}

static int append_file(struct Job *job, const struct Part *part) {
  FILE *file = fopen(part->value, "rb");
  if (!file) return 0;
  const int quote = part->kind == TEXT_FILE;
  int ok = !quote || append(job, "\\"", 1);
  unsigned char buffer[4096];
  size_t count;
  while (ok && (count = fread(buffer, 1, sizeof buffer, file)) > 0) {
    if (quote) {
      for (size_t offset = 0; offset < count && ok; ++offset) {
        ok = append_json_character(job, buffer[offset]);
      }
    } else {
      ok = !memchr(buffer, '\\0', count) && append(job, (const char *)buffer, count);
    }
  }
  if (ferror(file)) ok = 0;
  if (fclose(file) != 0) ok = 0;
  return ok && (!quote || append(job, "\\"", 1));
}`;
}

export function buildCSource(job: unknown, slots: readonly CSourceFileSlot[] = [], output: "output.pdf" | "composed.pdf" = "output.pdf"): string {
	const runtime = '#include <stdio.h>\n#include "yampdf.h"';
	if (slots.length === 0) {
		return `${runtime}\n\n${renderJobSource(output)}\n\nint main(void) {
  return render_job(${JSON.stringify(JSON.stringify(job))});
}
`;
	}
	const parts = sourceParts(job, slots).map((part) => typeof part === 'string'
		? `  { LITERAL, ${JSON.stringify(part)} }`
		: `  { ${part.format === 'text' ? 'TEXT_FILE' : 'JSON_FILE'}, ${JSON.stringify(part.path)} }`);
	return `${runtime}\n#include <stdlib.h>\n#include <string.h>\n\n${fileReaders()}\n\n${renderJobSource(output)}\n
int main(void) {
  const struct Part parts[] = {
${parts.join(',\n')}
  };
  struct Job job = { NULL, 0, 0 };
  for (size_t index = 0; index < sizeof parts / sizeof parts[0]; ++index) {
    const struct Part *part = &parts[index];
    const int ok = part->kind == LITERAL
      ? append(&job, part->value, strlen(part->value))
      : append_file(&job, part);
    if (!ok) {
      fprintf(stderr, "Could not read the generated job at part %zu\\n", index + 1);
      free(job.bytes);
      return 1;
    }
  }
  const int result = render_job(job.bytes);
  free(job.bytes);
  return result;
}
`;
}
