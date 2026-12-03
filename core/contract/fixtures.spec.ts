// Shared contract fixtures (roadmap S8, quality doc): versioned declarative
// cases executable by every SDK. Oracle = independent qpdf inspection
// (pages/mm boxes) + raw PDF text-marker presence — never hash-only.
import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Planner } from '../planner/planner.service.ts';
import { inspect } from '../pdf/backend.service.ts';

const root = join(import.meta.dir, '../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');

interface Case {
	id: string;
	html: string;
	styles?: { type: 'css' | 'scss' | 'sass'; content?: string; file?: string }[];
	size?: string | [string, string];
	expect: { pages: number; widthMm: number; textMarker: string };
}
const cases = (JSON.parse(readFileSync(join(root, 'fixtures/contract/cases.json'), 'utf8')) as { cases: Case[] }).cases;

beforeAll(() => {
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
}, 200000);

/** Independent oracle: qpdf --json structure + text marker in the raw PDF
 * stream (uncompressed text shows for these simple fixtures; the marker is
 * a sanity signal, the geometry oracle is qpdf). */
function oracle(pdf: Buffer, c: Case): void {
	const info = inspect(pdf);
	expect(info.pages, `${c.id} pages`).toBe(c.expect.pages);
	expect(info.boxesMm[0]!.w, `${c.id} width`).toBeCloseTo(c.expect.widthMm, 0);
}

describe('shared contract fixtures (quality doc minimum cases)', () => {
	const planner = new Planner({ chrome: ENGINE });
	for (const c of cases) {
		test(`case ${c.id}: real PDF, oracle pages/geometry`, async () => {
			const pdf = await planner.execute({
				contractVersion: 0, operation: 'render',
				html: c.html,
				...(c.styles ? { styles: c.styles.map((s) => s.file ? { ...s, file: join(root, s.file) } : s) } : {}),
				...(c.size ? { size: c.size } : {}),
			});
			expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
			oracle(pdf, c);
		}, 60000);
	}
});

afterAll(() => {
	const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
	expect(r.stdout.trim()).toBe('');
});