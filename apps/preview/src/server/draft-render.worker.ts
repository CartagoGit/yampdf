import { parentPort } from 'node:worker_threads';
import { nativeExecute, NativeError } from '../../../../tools/scripts/rust/native.helper.ts';
import { inspectPreviewPdf } from './preview-pdf.service.ts';
import type { DraftRenderReply } from './draft-render.service.ts';

if (!parentPort) throw new Error('Draft rendering requires a worker thread');
const port = parentPort;
port.on('message', (job: Record<string, unknown>) => {
	let reply: DraftRenderReply;
	try {
		const pdf = nativeExecute(job);
		reply = { ok: true, pdf: new Uint8Array(pdf), pages: inspectPreviewPdf(pdf).pages };
	} catch (error) {
		reply = error instanceof NativeError
			? { ok: false, diagnostic: error.diagnostic }
			: { ok: false, diagnostic: { ok: false, code: 'IO_ERROR', operation: 'preview', message: String((error as Error).message ?? error) } };
	}
	if (reply.ok) port.postMessage(reply, [reply.pdf.buffer]);
	else port.postMessage(reply);
});
