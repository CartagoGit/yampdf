// Qualifies the Linux x64 glibc ABI from a privately staged SDK directory.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { qpdfInspect } from '../../../libs/native/qpdf.helper.ts';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';

const { values } = parseArgs({
	options: { package: { type: 'string' }, engine: { type: 'string' }, output: { type: 'string' } },
});
if (!values.package || !values.engine || !values.output || nativeTargetForCurrentRuntime()?.id !== 'linux-x64-glibc') {
	throw new Error('Usage on Linux x64 glibc: native-sdk-consumer.script.ts --package=DIR --engine=FILE --output=JSON');
}
const packageRoot = realpathSync(values.package);
const engine = realpathSync(values.engine);
const output = resolve(values.output);
const compatibility = JSON.parse(readFileSync(join(packageRoot, 'core/contract/compatibility.json'), 'utf8'));
const version = compatibility.components?.core?.version;
if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u.test(version)) {
	throw new Error('Missing valid core version in the SDK compatibility manifest');
}

async function sha256(path: string): Promise<string> {
	const hash = createHash('sha256');
	for await (const chunk of createReadStream(path)) hash.update(chunk);
	return hash.digest('hex');
}
const source = resolve(import.meta.dir, '../../../product/yampdf/core/tests/fixtures/native-sdk/render.c');
const root = mkdtempSync(join(tmpdir(), 'yampdf native-sdk '));
const sdk = join(root, 'sdk');
const library = join(sdk, 'libyampdf.so');
const header = join(sdk, 'include/yampdf.h');
const fixture = join(root, 'render.c');
const marker = 'YamPdf native SDK consumer';
const consumers = [];
const engineSha256 = await sha256(engine);
let identity: { librarySha256: string; headerSha256: string };

try {
	mkdirSync(join(sdk, 'include'), { recursive: true });
	mkdirSync(resolve(import.meta.dir, '../../../.cache/yampdf'), { recursive: true });
	copyFileSync(join(packageRoot, 'libyampdf.so'), library);
	copyFileSync(join(packageRoot, 'include/yampdf.h'), header);
	copyFileSync(source, fixture);
	const [librarySha256, headerSha256] = await Promise.all([sha256(library), sha256(header)]);
	identity = { librarySha256, headerSha256 };

	for (const { compiler, language, standard } of [
		{ compiler: 'cc', language: 'c', standard: 'c99' },
		{ compiler: 'c++', language: 'c++', standard: 'c++11' },
	]) {
		const cwd = join(root, language);
		mkdirSync(cwd);
		const executable = join(cwd, 'render');
		const commandOptions = { cwd, encoding: 'utf8', timeout: 30_000 } as const;
		const compilerVersion = execFileSync(compiler, ['--version'], commandOptions).split('\n')[0];
		execFileSync(compiler, ['-Wall', '-Wextra', '-Werror', `-std=${standard}`, '-I', join(sdk, 'include'),
			'-x', language, fixture, '-L', sdk, '-Wl,-rpath,$ORIGIN/../sdk', '-lyampdf', '-o', executable], commandOptions);
		const start = performance.now();
		execFileSync(executable, [version, engine], {
			...commandOptions, timeout: 120_000,
			env: { PATH: process.env.PATH, HOME: cwd, TMPDIR: cwd, YAMPDF_OFFLINE: '1' },
		});
		const milliseconds = Math.round(performance.now() - start);
		const documents = [];
		for (const [file, pages] of [['render.pdf', 1], ['repeat.pdf', 2]] as const) {
			const path = join(cwd, file);
			const pdf = qpdfInspect(path);
			const pageText = execFileSync('pdftotext', ['-layout', path, '-'], commandOptions).split('\f').filter((page) => page.trim());
			if (pdf.pages !== pages || pdf.encrypted || !pdf.boxesMm.every(({ w, h }) => Math.abs(w - 148) < 1 && Math.abs(h - 210) < 1)
				|| pageText.length !== pages || !pageText.every((page) => page.includes(marker))) {
				throw new Error(`${language}: ${file} failed the independent PDF checks`);
			}
			documents.push({ file, sha256: await sha256(path), pages, geometry: 'A5', text: marker });
		}
		consumers.push({ language, standard, compilerVersion, milliseconds, invalidJobRejected: true, documents });
	}
} finally {
	rmSync(root, { recursive: true, force: true });
}

writeFileSync(output, JSON.stringify({
	schemaVersion: 1, kind: 'native-sdk-private-consumer', target: 'linux-x64-glibc', version,
	...identity, engineSha256, oracle: 'qpdf+pdftotext', consumers, scratchRemoved: !existsSync(root),
}, null, 2) + '\n');
