import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '../../..');
const WORKSPACE_ROOT = resolve(ROOT, '../../../..');
const MANIFEST = join(ROOT, 'product/yampdf/browser-wasm/Cargo.toml');
const FIXTURE = join(ROOT, 'product/yampdf/core/tests/fixtures/signatures/certification.pdf');
const PIN_PATH = join(ROOT, 'product/yampdf/core/toolchain/chrome-headless-shell.json');
const BROWSER_RELATIVE = 'chrome-headless-shell-linux64/chrome-headless-shell';
const MAX_PDF_BYTES = 64 * 1024 * 1024;

function run(command: string, args: string[], options: Parameters<typeof spawnSync>[2] = {}): string {
	const result = spawnSync(command, args, { ...options, encoding: 'utf8' });
	if (result.error || result.status !== 0) {
		throw new Error([
			`${command} ${args.join(' ')} failed (${result.status ?? result.signal ?? 'no status'})`,
			result.error?.message,
			result.stdout,
			result.stderr,
		].filter(Boolean).join('\n'));
	}
	return result.stdout;
}

function digestFile(path: string): Promise<string> {
	return new Promise((resolveDigest, reject) => {
		const hash = createHash('sha256');
		const input = createReadStream(path);
		input.on('data', (chunk) => hash.update(chunk));
		input.on('error', reject);
		input.on('end', () => resolveDigest(hash.digest('hex')));
	});
}

function browserPath(): { path: string; engineRoot: string } {
	const candidates = [
		process.env.YAMPDF_BROWSER,
		join(ROOT, '.cache/yampdf/engine', BROWSER_RELATIVE),
		join(WORKSPACE_ROOT, '.cache/yampdf/engine', BROWSER_RELATIVE),
	].filter((path): path is string => Boolean(path));
	const browser = candidates.find((candidate) => existsSync(candidate));
	if (!browser) {
		throw new Error('The local pinned chrome-headless-shell is missing; set YAMPDF_BROWSER to its cached executable. This test never downloads a browser.');
	}
	return { path: browser, engineRoot: resolve(browser, '../../') };
}

function htmlFor(): string {
	return `<!doctype html>
<meta charset="utf-8">
<title>pending</title>
<body data-result="pending"><pre>pending</pre></body>
<script>
const fail = (error) => {
  document.body.dataset.result = 'error';
  document.body.querySelector('pre').textContent = String(error);
  document.title = 'WASM_ERROR';
};
(async () => {
  const wasmResponse = await fetch('/yampdf.wasm');
  const pdfResponse = await fetch('/fixture.pdf');
  if (!wasmResponse.ok || !pdfResponse.ok) throw new Error('local browser fixture request failed');
  const wasmBytes = await wasmResponse.arrayBuffer();
  const pdfBytes = new Uint8Array(await pdfResponse.arrayBuffer());
  if (pdfBytes.length === 0 || pdfBytes.length > ${MAX_PDF_BYTES}) throw new Error('fixture size is outside the browser adapter limit');
  const module = await WebAssembly.compile(wasmBytes);
  let instance;
  const imports = {};
  for (const item of WebAssembly.Module.imports(module)) {
    imports[item.module] ??= {};
    if (item.kind !== 'function') throw new Error('unexpected WebAssembly import: ' + item.name);
    if (item.name.startsWith('__wbg_getRandomValues_')) {
      imports[item.module][item.name] = (pointer, length) => crypto.getRandomValues(new Uint8Array(instance.exports.memory.buffer, pointer, length));
    } else if (item.name.startsWith('__wbg___wbindgen_throw_')) {
      imports[item.module][item.name] = () => { throw new Error('WebAssembly import threw'); };
    } else {
      imports[item.module][item.name] = () => 0;
    }
  }
  const loaded = await WebAssembly.instantiate(module, imports);
  instance = loaded;
  const pointer = instance.exports.yampdf_wasm_alloc(pdfBytes.length);
  if (pointer === 0) throw new Error('WebAssembly input allocation failed');
  new Uint8Array(instance.exports.memory.buffer, pointer, pdfBytes.length).set(pdfBytes);
  const pages = instance.exports.yampdf_wasm_inspect_pages(pointer, pdfBytes.length);
  instance.exports.yampdf_wasm_dealloc(pointer, pdfBytes.length);
  document.body.dataset.result = String(pages);
  document.body.querySelector('pre').textContent = 'pages=' + pages;
  document.title = pages === 1 ? 'WASM_OK' : 'WASM_BAD';
})().catch(fail);
</script>`;
}

async function main(): Promise<void> {
	if (process.platform !== 'linux' || process.arch !== 'x64') {
		throw new Error('The pinned browser smoke currently supports Linux x64 only.');
	}
	const pin = JSON.parse(readFileSync(PIN_PATH, 'utf8')) as {
		version?: string;
		targets?: Record<string, { sha256?: string }>;
	};
	const expectedDigest = pin.targets?.['linux-x64-glibc']?.sha256;
	if (!expectedDigest) throw new Error('The pinned browser record has no linux-x64-glibc SHA-256.');

	const browser = browserPath();
	const install = JSON.parse(readFileSync(join(browser.engineRoot, 'engine.lock.json'), 'utf8')) as {
		version?: string;
		sha256?: string;
		binarySha256?: string;
	};
	const browserDigest = await digestFile(browser.path);
	if (install.version !== pin.version || install.sha256 !== expectedDigest || install.binarySha256 !== browserDigest) {
		throw new Error('The cached browser does not match its repository pin and local activation receipt.');
	}

	const temp = mkdtempSync(join(tmpdir(), 'yampdf-browser-wasm-'));
	const server = createServer((request, response) => {
		const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
		if (pathname === '/') {
			response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
			response.end(htmlFor());
			return;
		}
		const file = pathname === '/yampdf.wasm'
			? join(process.env.YAMPDF_WASM_TARGET_DIR ?? join(temp, 'target'), 'wasm32-unknown-unknown/debug/yampdf_browser_wasm.wasm')
			: pathname === '/fixture.pdf' ? FIXTURE : undefined;
		if (!file) {
			response.writeHead(404);
			response.end();
			return;
		}
		response.writeHead(200, {
			'content-type': pathname === '/yampdf.wasm' ? 'application/wasm' : 'application/pdf',
			'cache-control': 'no-store',
		});
		response.end(readFileSync(file));
	});
	try {
		const targetDir = join(temp, 'target');
		const buildEnv = {
			...process.env,
			CARGO_BUILD_JOBS: '2',
			CARGO_NET_OFFLINE: 'true',
			CARGO_TARGET_DIR: process.env.YAMPDF_WASM_TARGET_DIR ?? targetDir,
		};
		run('cargo', ['build', '--locked', '--target', 'wasm32-unknown-unknown', '--manifest-path', MANIFEST, '--lib'], {
			cwd: ROOT,
			env: buildEnv,
			timeout: 180_000,
		});

		await new Promise<void>((resolveListen, rejectListen) => {
			server.once('error', rejectListen);
			server.listen(0, '127.0.0.1', resolveListen);
		});
		const address = server.address() as AddressInfo;
		const browserResult = await new Promise<{ status: number | null; error?: Error; stdout: string; stderr: string }>((resolveBrowser) => {
			const child = spawn(browser.path, [
				'--headless',
				'--disable-gpu',
				'--no-sandbox',
				'--disable-dev-shm-usage',
				'--disable-background-networking',
				'--disable-component-update',
				'--disable-default-apps',
				'--disable-sync',
				'--no-first-run',
				'--no-default-browser-check',
				`--user-data-dir=${join(temp, 'profile')}`,
				'--virtual-time-budget=5000',
				'--dump-dom',
				`http://127.0.0.1:${address.port}/`,
			], { detached: true });
			let stdout = '';
			let stderr = '';
			child.stdout.setEncoding('utf8').on('data', (chunk: string) => { stdout += chunk; });
			child.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk; });
			const timer = setTimeout(() => {
				if (child.pid) {
					try { process.kill(-child.pid, 'SIGTERM'); } catch { child.kill('SIGTERM'); }
				}
			}, 30_000);
			child.once('error', (error) => { clearTimeout(timer); resolveBrowser({ status: null, error, stdout, stderr }); });
			child.once('close', (status) => { clearTimeout(timer); resolveBrowser({ status, stdout, stderr }); });
		});
		if (browserResult.error || browserResult.status !== 0) {
			throw new Error([
				`headless browser failed (${browserResult.status ?? 'no status'})`,
				browserResult.error?.message,
				browserResult.stdout,
				browserResult.stderr,
			].filter(Boolean).join('\n'));
		}
		if (!browserResult.stdout.includes('data-result="1"') || !browserResult.stdout.includes('pages=1')) {
			throw new Error(`browser WASM inspection did not return one page:\n${browserResult.stdout}\n${browserResult.stderr}`);
		}
		console.log('browser WASM inspection passed: existing one-page PDF reports pages=1');
	} finally {
		server.closeAllConnections();
		await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
		rmSync(temp, { recursive: true, force: true });
	}
}

await main();
