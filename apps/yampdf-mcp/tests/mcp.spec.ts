import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { buildMergeBytesExample, buildSdkSourceSet, SDK_EXAMPLE_ONLY_LANGUAGES, SDK_LANGUAGES } from '../../../libs/capabilities/sdk-source.registry.ts';
import { installedCapabilityCatalog, SDK_EXAMPLE_JOB } from '../src/catalog.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const SERVER = join(import.meta.dir, '../src/server.script.ts');
const WORKER = resolve(process.env.YAMPDF_WORKER ?? join(productPaths(ROOT).core, 'target/release/yampdf-worker'));
const ENV = { YAMPDF_WORKER: WORKER, YAMPDF_CHROME: '/missing-rendering-engine' };

function resourceText(result: Awaited<ReturnType<Client['readResource']>>): string {
	const [content] = result.contents;
	if (result.contents.length !== 1 || !content || !('text' in content)) throw new Error('Expected one text resource');
	return content.text;
}

test('official MCP client discovers the native catalog and every shared SDK descriptor', async () => {
	const client = new Client({ name: 'YamPdf acceptance client', version: '1.0.0' });
	const transport = new StdioClientTransport({ command: process.execPath, args: [SERVER], env: ENV });
	try {
		await client.connect(transport);
		const catalog = await installedCapabilityCatalog(ROOT, { worker: WORKER });
		expect(catalog.languages).toEqual((await compileCapabilityCatalog(ROOT)).languages);
		const listed = (await client.listResources()).resources.map(({ uri }) => uri).sort();
		expect(listed).toEqual(['yampdf://capabilities', ...catalog.languages.map(({ id }) => `yampdf://sdk/${encodeURIComponent(id)}`)].sort());
		expect(JSON.parse(resourceText(await client.readResource({ uri: 'yampdf://capabilities' })))).toEqual(catalog);
		for (const language of catalog.languages) {
			const result = await client.readResource({ uri: `yampdf://sdk/${encodeURIComponent(language.id)}` });
			const id = SDK_LANGUAGES.find((candidate) => candidate === language.id);
			const workerExampleId = SDK_EXAMPLE_ONLY_LANGUAGES.find((candidate) => candidate === language.id);
			expect(JSON.parse(resourceText(result))).toEqual({
				...language,
				example: workerExampleId ? buildMergeBytesExample(workerExampleId) : id ? buildSdkSourceSet(id, 'inline', SDK_EXAMPLE_JOB) : null,
			});
			if (workerExampleId) {
				const guide = JSON.parse(resourceText(result)) as { example: { entrypoint: string; source: string } | null };
				expect(language.purpose).toBe('code-example');
				expect(language.transport).toBe('local-worker');
				expect(language.setup.join(' ')).toContain('extracted YamPdf archive');
				expect(language.setup.join(' ')).not.toMatch(/dotnet add package YamPdf|go get github\.com\/CartagoGit\/yampdf|mvn .*dependency:get/);
				expect(guide.example?.entrypoint).toBe(language.entrypoint);
				expect(guide.example?.source).toContain(workerExampleId === 'go' ? 'MergeBytes(context.Background(), inputs)' : workerExampleId === 'dotnet' ? 'MergeBytesAsync(inputs)' : 'mergeBytes(inputs)');
			}
		}
		await expect(client.readResource({ uri: 'yampdf://sdk/missing' })).rejects.toThrow();
		await expect(client.readResource({ uri: 'file:///etc/hosts' })).rejects.toThrow();
	} finally {
		await client.close();
	}
});

test('the stdio transport refuses a request larger than the fixed intake bound', () => {
	const oversized = JSON.stringify({ jsonrpc: '2.0', method: 'unsupported', id: 1, params: { padding: 'x'.repeat(65_536) } });
	const result = spawnSync(process.execPath, [SERVER], {
		input: `${oversized}\n`, env: { ...process.env, ...ENV }, timeout: 5_000,
	});
	expect(result.error).toBeUndefined();
	expect(result.stdout.length).toBe(0);
});

test('worker discovery is bounded and reaps a worker that never answers', async () => {
	const folder = mkdtempSync(join(tmpdir(), 'yampdf-mcp-worker-'));
	try {
		const worker = join(folder, 'worker');
		const receipt = join(folder, 'pid');
		writeFileSync(worker, `#!${process.execPath}\nimport {writeFileSync} from 'node:fs';\nwriteFileSync(${JSON.stringify(receipt)}, String(process.pid));\nsetInterval(() => {}, 1000);\n`, { mode: 0o700 });
		await expect(installedCapabilityCatalog(ROOT, { worker, timeoutMs: 200 })).rejects.toThrow('could not describe');
		const pid = Number(readFileSync(receipt, 'utf8'));
		expect(pid).toBeGreaterThan(1);
		expect(() => process.kill(pid, 0)).toThrow();
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});
