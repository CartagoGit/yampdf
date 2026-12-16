#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import project from '../../../package.json';
import type { CompiledCapabilityCatalog, CompiledLanguageCapability } from '../../../libs/capabilities/capability.model.ts';
import type { SdkMergeBytesExample, SdkSourceSet } from '../../../libs/capabilities/sdk-source.registry.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const NAME = `yampdf-linux-x64-${project.version}-slim`;
const ARCHIVE = resolve(process.argv[2] ?? join(ROOT, 'dist', `${NAME}.tar.gz`));
const PINNED_ENGINE = resolve(process.env.YAMPDF_CHROME ?? join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell'));
const DOCKER = '/usr/bin/docker';

function run(command: string, args: string[], cwd: string): string {
	const result = spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 120_000 });
	if (result.status !== 0) {
		const diagnostics = [result.error?.message, result.stderr, result.stdout].filter(Boolean).join('\n').trim();
		throw new Error(`${command} failed (${result.signal ?? result.status ?? 'unavailable'}): ${diagnostics}`);
	}
	return result.stdout.trim();
}

async function jsonResource(client: Client, uri: string): Promise<unknown> {
	const result = await client.readResource({ uri });
	const [content] = result.contents;
	if (result.contents.length !== 1 || !content || !('text' in content)) throw new Error(`Missing text resource ${uri}`);
	return JSON.parse(content.text);
}

const temp = mkdtempSync(join(tmpdir(), 'yampdf-mcp-install-'));
const packageRoot = join(temp, NAME);
const worker = join(packageRoot, 'yampdf-worker');
try {
	const runtime = run(process.env.YAMPDF_MCP_NODE_RUNTIME ?? process.env.YAMPDF_NODE_RUNTIME ?? 'node', ['-p', 'process.execPath'], temp);
	const engine = join(temp, 'engine', 'chrome-headless-shell');
	run('tar', ['-xzf', ARCHIVE, '-C', temp], temp);
	run('sha256sum', ['--check', 'SHA256SUMS'], packageRoot);
	run('cp', ['-a', '--reflink=auto', dirname(PINNED_ENGINE), dirname(engine)], temp);
	const dockerArgs = (cwd: string, environment: Record<string, string> = {}) => [
		'run', '--rm', '-i', '--network=none', '--user', `${process.getuid!()}:${process.getgid!()}`,
		'-v', `${temp}:${temp}`, '-v', `${runtime}:/opt/yampdf-node:ro`, '-w', cwd,
		...Object.entries({ HOME: temp, YAMPDF_HOME: packageRoot, ...environment }).flatMap(([key, value]) => ['-e', `${key}=${value}`]),
		'yampdf-toolbox',
	];
	const client = new Client({ name: 'YamPdf extracted package check', version: '1.0.0' });
	const transport = new StdioClientTransport({
		command: DOCKER,
		args: [...dockerArgs(temp), '/opt/yampdf-node', join(packageRoot, 'mcp/server.mjs')],
		stderr: 'inherit',
	});
	try {
		await client.connect(transport);
		const catalog = await jsonResource(client, 'yampdf://capabilities') as CompiledCapabilityCatalog;
		if (!catalog.operations.some(({ id }) => id === 'render')) throw new Error('Packaged native render capability missing');
		const environment = { YAMPDF_WORKER: worker, YAMPDF_CHROME: engine, YAMPDF_NO_SANDBOX: '1' };
		for (const language of catalog.languages) {
			if (language.transport === 'local-http') continue;
			if (language.purpose === 'code-example') {
				const guide = await jsonResource(client, `yampdf://sdk/${encodeURIComponent(language.id)}`) as CompiledLanguageCapability & { example?: SdkMergeBytesExample };
				const { example } = guide;
				const mergeExport = language.operations.merge;
				if (!mergeExport || !example || example.entrypoint !== language.entrypoint || !example.source.includes(mergeExport)) {
					throw new Error(`Missing packaged local-worker code example ${language.id}`);
				}
				const setup = guide.setup.join(' ');
				if (!guide.setup.includes('Set YAMPDF_WORKER to yampdf-worker from this archive.')
					|| !setup.includes(`bindings/${language.id}`) || guide.installation?.kind === 'published') {
					throw new Error(`Packaged setup for ${language.id} lacks the bundled worker or binding path`);
				}
				console.log(`MCP archive resource ${language.id}: packaged local-worker MergeBytes example`);
				continue;
			}
			const { example } = await jsonResource(client, `yampdf://sdk/${encodeURIComponent(language.id)}`) as { example?: SdkSourceSet };
			const source = example?.files.find((file) => file.path === example.entrypoint);
			if (!source || source.path !== language.entrypoint || source.path.includes('/')) throw new Error(`Missing packaged SDK example ${language.id}`);
			const consumer = join(temp, `example-${language.id}`);
			mkdirSync(consumer);
			writeFileSync(join(consumer, 'package.json'), '{"type":"module"}\n');
			writeFileSync(join(consumer, source.path), source.content);
			let command: string[];
			let sdkEnv: Record<string, string> = environment;
			switch (language.id) {
				case 'js':
				case 'ts':
					mkdirSync(join(consumer, 'node_modules'));
					symlinkSync(join(packageRoot, 'bindings/ts'), join(consumer, 'node_modules/yampdf'), 'dir');
					if (language.id === 'ts') {
						run('bun', [join(ROOT, 'node_modules/typescript/bin/tsc'), '--strict', '--noEmitOnError',
							'--skipLibCheck', '--module', 'Node18', '--typeRoots', join(ROOT, 'node_modules/@types'),
							'--types', 'bun', source.path,
						], consumer);
					}
					command = ['/opt/yampdf-node', source.path.replace(/\.ts$/, '.js')];
					break;
				case 'python':
					sdkEnv = { ...environment, PYTHONPATH: join(packageRoot, 'bindings/python/src') };
					command = ['python3', source.path];
					break;
				case 'php':
					sdkEnv = { ...environment, YAMPDF_PHP_AUTOLOAD: join(packageRoot, 'bindings/php/src/functions.php') };
					command = ['php', source.path];
					break;
				case 'c':
					run('cc', [source.path, '-I', join(packageRoot, 'include'), '-L', packageRoot, '-lyampdf', '-o', 'example'], consumer);
					sdkEnv = { ...environment, LD_LIBRARY_PATH: packageRoot };
					command = ['./example'];
					break;
				default:
					throw new Error(`Unsupported package smoke language ${language.id}`);
			}
			run(DOCKER, [...dockerArgs(consumer, sdkEnv), ...command], consumer);
			const pdf = join(consumer, 'output.pdf');
			if (readFileSync(pdf).subarray(0, 5).toString() !== '%PDF-') throw new Error(`Missing PDF from ${language.id}`);
			run(DOCKER, [...dockerArgs(consumer), 'qpdf', '--check', 'output.pdf'], consumer);
			if (run(DOCKER, [...dockerArgs(consumer), 'qpdf', '--show-npages', 'output.pdf'], consumer) !== '1') {
				throw new Error(`Unexpected PDF page count from ${language.id}`);
			}
			console.log(`MCP archive example ${language.id}: one valid PDF page, no network`);
		}
	} finally {
		await client.close();
	}
} finally {
	rmSync(temp, { recursive: true, force: true });
}
