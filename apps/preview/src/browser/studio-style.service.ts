export interface StudioStyleRequest {
	language: 'sass' | 'scss' | 'less';
	source: string;
}

export type StudioStyleResult = { css: string } | {
	error: 'compile' | 'limit' | 'unavailable';
	message?: string;
	line?: number;
	column?: number;
};

const COMPILE_TIMEOUT_MS = 8_000;
const IDLE_TIMEOUT_MS = 30_000;

/** Keep one warm compiler across edits. Terminate stale compilation
 * instead of queueing another compilation behind it. CSS never starts a worker. */
export function studioStyleCompiler(workerUrl: URL) {
	let worker: Worker | undefined;
	let activeUrl: URL | undefined;
	const lessUrl = new URL('studio-less.worker.js', workerUrl);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let busy = false;
	let last: (StudioStyleRequest & { css: string }) | undefined;

	function dispose() {
		clearTimeout(timer);
		worker?.terminate();
		worker = undefined;
		busy = false;
	}
	function cancel() {
		if (busy) dispose();
	}
	function compile(request: StudioStyleRequest, apply: (result: StudioStyleResult) => void) {
		cancel();
		if (last && last.language === request.language && last.source === request.source) {
			apply({ css: last.css });
			return;
		}
		clearTimeout(timer);
		try {
			const url = request.language === 'less' ? lessUrl : workerUrl;
			if (activeUrl !== url) dispose();
			activeUrl = url;
			const instance = worker ??= new Worker(url, { type: 'module' });
			busy = true;
			const finish = (result: StudioStyleResult) => {
				if (instance !== worker || !busy) return;
				busy = false;
				clearTimeout(timer);
				if ('css' in result) last = { ...request, css: result.css };
				if ('error' in result && result.error !== 'compile') dispose();
				else timer = setTimeout(dispose, IDLE_TIMEOUT_MS);
				apply(result);
			};
			timer = setTimeout(() => finish({ error: 'limit' }), COMPILE_TIMEOUT_MS);
			instance.onmessage = ({ data }: MessageEvent<StudioStyleResult>) => finish(data);
			instance.onerror = instance.onmessageerror = () => finish({ error: 'unavailable' });
			instance.postMessage(request);
		} catch {
			dispose();
			apply({ error: 'unavailable' });
		}
	}
	return { compile, cancel, dispose };
}
