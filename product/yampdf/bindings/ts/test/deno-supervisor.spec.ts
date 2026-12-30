import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import policy from '../../../core/toolchain/worker-environment.json';
import { syntheticPdf } from '../../../../../libs/benchmark-contract/pdf-corpus.service.ts';

// Build the binding and native worker first. Use a disposable package layout so
// neither runtime can resolve a worker, module or config from the host checkout.
test.skipIf(process.env.YAMPDF_TEST_DENO_SUPERVISOR !== '1')('Deno and Node preserve worker frames and reject forged supervisor status exactly once', () => {
	const fixture = mkdtempSync(join(tmpdir(), 'yampdf-stdio-'));
	try {
		const sdk = join(import.meta.dir, '..');
		mkdirSync(join(fixture, 'dist'));
		copyFileSync(join(sdk, 'dist/index.js'), join(fixture, 'dist/index.js'));
		copyFileSync(join(sdk, 'package.json'), join(fixture, 'package.json'));
		copyFileSync(join(sdk, '../../core/target/release/yampdf-worker'), join(fixture, 'yampdf-worker'));
		writeFileSync(join(fixture, 'one.pdf'), syntheticPdf([
			'<< /Type /Catalog /Pages 2 0 R >>',
			'<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
			'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 120] /Resources << >> >>',
		]));
		writeFileSync(join(fixture, 'fail'), `#!/bin/sh
echo attempted >> /tmp/attempts
echo '{"exit":0}' >&2
exit 37
`, { mode: 0o755 });
		writeFileSync(join(fixture, 'consumer.mjs'), `
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { inspect, mergeBytes, save, YamPdfBindingError } from './dist/index.js';
const pdf = readFileSync('/case/one.pdf');
save(mergeBytes([pdf, pdf]), '/tmp/out.pdf');
assert.equal(inspect('/tmp/out.pdf').pages, 2);
process.env.YAMPDF_WORKER = '/case/fail';
assert.throws(() => inspect('/tmp/out.pdf'), error =>
	error instanceof YamPdfBindingError && error.diagnostic.code === 'IO_ERROR' && error.message.includes('exit 37'));
assert.equal(readFileSync('/tmp/attempts', 'utf8').trim(), 'attempted');
rmSync('/tmp/attempts');
`);
		// Deno's process.report reads CPU, interface and host details to
		// resolve libc. The fixture never needs secrets or network access.
		const envKeys = [...policy.platform, ...policy.worker, 'YAMPDF_WORKER', 'NODE_V8_COVERAGE'];
		const result = execFileSync('/usr/bin/docker', [
			'run', '--rm', '--init', '--pull=never', '--network=none', '--read-only',
			'--tmpfs', '/tmp:rw,nosuid,size=64m', '--user', `${process.getuid!()}:${process.getgid!()}`,
			'--mount', `type=bind,src=${fixture},dst=/case,readonly`, '-w', '/case', '-e', 'HOME=/tmp',
			'-e', 'DENO_NO_UPDATE_CHECK=1', process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox',
			'timeout', '25s', 'sh', '-ec', `
				node consumer.mjs
				qpdf --check /tmp/out.pdf
				rm /tmp/out.pdf
				deno run --cached-only --no-prompt --allow-env="${envKeys.join(',')}" --allow-sys=cpus,networkInterfaces,hostname --allow-read=/case,/tmp --allow-write=/tmp --allow-run=/case/yampdf-worker,/case/fail consumer.mjs
				qpdf --check /tmp/out.pdf
				qpdf --show-npages /tmp/out.pdf
			`,
		], { encoding: 'utf8', timeout: 30_000 });
		expect(result.trim().split('\n').at(-1)).toBe('2');
	} finally {
		rmSync(fixture, { recursive: true, force: true });
	}
}, 35_000);
