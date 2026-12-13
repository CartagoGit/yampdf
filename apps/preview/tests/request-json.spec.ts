import { expect, test } from 'bun:test';
import {
	PREVIEW_JSON_LIMIT,
	PREVIEW_REQUEST_BODY_TIMEOUT_MS,
	readBoundedJson,
} from '../src/server/request-json.service.ts';

function requestWithBody(body: ReadableStream<Uint8Array>): Request {
	return {
		headers: new Headers(),
		body,
		signal: new AbortController().signal,
	} as Request;
}

test('ordinary JSON reads use the finite default body deadline', async () => {
	expect(PREVIEW_REQUEST_BODY_TIMEOUT_MS).toBeGreaterThan(0);
	const expected = { html: '<main>healthy request</main>' };
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new TextEncoder().encode(JSON.stringify(expected)));
			controller.close();
		},
	});

	await expect(readBoundedJson(requestWithBody(body), 'preview', PREVIEW_JSON_LIMIT)).resolves.toEqual(expected);
});

test('body-read timeout cancels the stream and reports the stable timeout diagnostic', async () => {
	let cancelled = false;
	const body = new ReadableStream<Uint8Array>({
		cancel() { cancelled = true; },
	});

	await expect(readBoundedJson(requestWithBody(body), 'preview', PREVIEW_JSON_LIMIT, 5)).rejects.toMatchObject({
		diagnostic: {
			code: 'RENDER_TIMEOUT',
			operation: 'preview',
			message: 'request upload exceeded its deadline',
		},
	});
	expect(cancelled).toBe(true);
});
