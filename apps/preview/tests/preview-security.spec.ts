// The preview's trust boundary — the guard that decides whether a request
// comes from the preview itself.
//
// The preview binds 127.0.0.1 and exposes routes that RENDER a document,
// RUN a projection and WRITE a file. The guard is what keeps a page in the
// user's browser — or a rebound name on the network — from reaching them.
//
// Two flaws are proved here, and both were real:
//
//   * COVERAGE: the origin check used to run on the two projection routes
//     only, while /api/render, /api/preview, /api/session/commit,
//     /api/templates/export and /api/save were unguarded.
//   * THE CHECK ITSELF: it compared the Origin header with `url.origin`,
//     and Bun.serve rebuilds the request URL FROM the Host header — so it
//     compared the caller against ITSELF, and a rebound name passed by
//     construction.
//
// The proofs run against a REAL server on a REAL port: nothing is mocked,
// because a mocked request proves nothing about what a browser can send.
//
// Usage: bun test apps/preview/tests/preview-security.spec.ts
import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';

/** The routes that change state: they render, they run, they write. */
const STATE_CHANGING_ROUTES = [
	'/api/render',
	'/api/preview',
	'/api/session/commit',
	'/api/templates/export',
	'/api/save',
	'/api/projection',
	'/api/projection/validate',
];

let server: PreviewServer;
beforeAll(async () => {
	server = await createPreviewServer({ port: 0 });
});
afterAll(() => {
	server.stop();
});

/** A request the preview's own client would send: its own address. */
function trusted(extra: Record<string, string> = {}): Record<string, string> {
	return { 'content-type': 'application/json', origin: server.url, ...extra };
}

describe('preview security: a state-changing request must come from the preview', () => {
	test('a POST with NO Origin is REFUSED and NO document is produced', async () => {
		const before = await fetch(`${server.url}/api/session`).then((r) => r.json());
		const response = await fetch(`${server.url}/api/render`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ html: '<p>x</p>', size: 'A5' }),
		});
		expect(response.status, 'a request with no origin must be refused').toBe(403);
		const body = await response.json();
		expect(body.code).toBe('INVALID_ORIGIN');
		// The refusal must leave NO document behind: the session is the
		// thing a caller would steal.
		const after = await fetch(`${server.url}/api/session`).then((r) => r.json());
		expect(after.hasPdf, 'the refused render must not produce a document').toBe(false);
		expect(after.revision).toBe(before.revision);
	});

	test('every state-changing route refuses a FOREIGN Origin', async () => {
		for (const route of STATE_CHANGING_ROUTES) {
			const response = await fetch(`${server.url}${route}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', origin: 'http://evil.test' },
				body: JSON.stringify({}),
			});
			expect(response.status, `${route} must refuse a foreign origin`).toBe(403);
			const body = await response.json();
			expect(body.code, `${route} must answer INVALID_ORIGIN`).toBe('INVALID_ORIGIN');
		}
	});

	test('a REBOUND Host is REFUSED — the caller cannot agree with itself', async () => {
		// The old guard compared the Origin with the origin the CALLER
		// named, so 'Host: attacker.test' with a matching Origin passed.
		// The Host header must be the address the server actually bound to.
		const response = await fetch(`${server.url}/api/render`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', host: 'attacker.test', origin: 'http://attacker.test' },
			body: JSON.stringify({ html: '<p>x</p>', size: 'A5' }),
		});
		expect(response.status, 'a rebound host must be refused').toBe(403);
		expect((await response.json()).code).toBe('INVALID_ORIGIN');
	});

	test('a rebound Host is refused on a READ too, not only on a write', async () => {
		// The rendered PDF is the thing worth stealing: a GET must be
		// guarded as well.
		const response = await fetch(`${server.url}/api/pdf`, { headers: { host: 'attacker.test' } });
		expect(response.status, 'a rebound read must be refused').toBe(403);
	});
});

describe('preview security: the preview itself still works', () => {
	test('the preview\'s own render is accepted and produces a real PDF', async () => {
		const response = await fetch(`${server.url}/api/render`, {
			method: 'POST',
			headers: trusted(),
			body: JSON.stringify({ html: '<p>x</p>', size: 'A5' }),
		});
		expect(response.status).toBe(200);
		const pdf = Buffer.from(await response.arrayBuffer());
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
	});

	test('the preview\'s own session read is accepted', async () => {
		const response = await fetch(`${server.url}/api/session`);
		expect(response.status).toBe(200);
		expect((await response.json()).ok).toBe(true);
	});
});
