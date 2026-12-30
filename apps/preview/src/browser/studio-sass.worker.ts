import { compileString, Logger } from 'sass';
import type { StudioStyleRequest, StudioStyleResult } from './studio-style.service.ts';

// No filesystem URL, load paths or custom importers. CSS resources remain
// subject to the restrictive policy of the browser draft iframe.
self.onmessage = ({ data }: MessageEvent<StudioStyleRequest>) => {
	let result: StudioStyleResult;
	try {
		const { css } = compileString(data.source, {
			syntax: data.language === 'sass' ? 'indented' : 'scss',
			logger: Logger.silent,
			charset: false,
		});
		result = css.length > 512_000 ? { error: 'limit' } : { css };
	} catch (error) {
		const failure = error as { sassMessage?: string; span?: { start: { line: number; column: number } } };
		const start = failure.span?.start;
		result = {
			error: 'compile',
			message: failure.sassMessage?.slice(0, 512),
			line: start && start.line + 1,
			column: start && start.column + 1,
		};
	}
	self.postMessage(result);
};
