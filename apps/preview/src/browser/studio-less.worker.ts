import { compileLess } from '../client/less-compiler.ui.ts';
import type { StudioStyleRequest, StudioStyleResult } from './studio-style.service.ts';

self.onmessage = async ({ data }: MessageEvent<StudioStyleRequest>) => {
	let result: StudioStyleResult;
	try {
		const css = await compileLess(data.source);
		result = css.length > 512_000 ? { error: 'limit' } : { css };
	} catch (error) {
		const failure = error as { message?: string; line?: number; column?: number };
		result = {
			error: 'compile',
			message: failure.message?.slice(0, 512),
			line: failure.line,
			column: failure.column === undefined ? undefined : failure.column + 1,
		};
	}
	self.postMessage(result);
};
