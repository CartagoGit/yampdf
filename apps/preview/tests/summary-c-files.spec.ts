import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { buildSdkSourceSet, type NeutralJob } from '../../../libs/capabilities/sdk-source.registry.ts';

const header = resolve(import.meta.dir, '../../../product/yampdf/core/include');
const CAPTURE_SOURCE = `#include <stdio.h>
#include <stdlib.h>
#include "yampdf.h"

int32_t yampdf_render_json(const char *job, const char *engine, uint8_t **pdf,
                         size_t *length, char **diagnostic) {
  (void)engine;
  if (puts(job) < 0) return 1;
  *pdf = malloc(1);
  if (!*pdf) return 1;
  **pdf = 42;
  *length = 1;
  *diagnostic = NULL;
  return YAMPDF_OK;
}

void yampdf_free(uint8_t *bytes, size_t length) {
  (void)length;
  free(bytes);
}
`;

function runCSource(job: NeutralJob, mode: 'inline' | 'files'): unknown {
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-c-summary-'));
	try {
		const source = buildSdkSourceSet('c', mode, job);
		expect(source.files.map(({ path }) => path)).not.toContain('job.json');
		for (const { path, content } of source.files) {
			const destination = join(directory, path);
			mkdirSync(dirname(destination), { recursive: true });
			writeFileSync(destination, content);
		}
		writeFileSync(join(directory, 'capture.c'), CAPTURE_SOURCE);
		const compile = Bun.spawnSync([
			'cc', '-std=c17', '-Wall', '-Wextra', '-Werror', '-I', header,
			source.entrypoint, 'capture.c', '-o', 'summary',
		], { cwd: directory });
		expect(compile.stderr.toString()).toBe('');
		expect(compile.exitCode).toBe(0);
		const executed = Bun.spawnSync([join(directory, 'summary')], { cwd: directory });
		expect(executed.stderr.toString()).toBe('');
		expect(executed.exitCode).toBe(0);
		return JSON.parse(executed.stdout.toString());
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

test('C Summary dispatches the same interleaved neutral job in both source modes', () => {
	const job = {
		contractVersion: 0,
		operation: 'renderBatch',
		repeatOrder: 'interleaved',
		documents: [
			{ operation: 'render', html: '<main>niño & "quoted"\\path\r\n\u0000</main>', size: 'A4', styles: [{ type: 'scss', content: '$x: "azul";' }] },
			{ operation: 'render', html: '<main>Page 2</main>', size: ['10mm', '20mm'], network: false, styles: [{ type: 'css', content: 'main { color: red }' }] },
		],
	} satisfies NeutralJob;
	expect(runCSource(job, 'inline')).toEqual(job);
	expect(runCSource(job, 'files')).toEqual(job);
});

test('C Summary reads data.json when the neutral job has data and no source text slots', () => {
	const job = { contractVersion: 0, operation: 'repeat', repeat: { data: [1, { id: '東京' }] } } satisfies NeutralJob;
	expect(runCSource(job, 'files')).toEqual(job);
});
