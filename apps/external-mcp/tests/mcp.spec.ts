import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import type { CompiledCapabilityCatalog, CompiledLanguageCapability } from '../../../libs/capabilities/capability.model.ts';
import { resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';
import type { PackageInstallation } from '../../../libs/package-downloads/downloads.model.ts';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { buildSdkOperationExample } from '../../../libs/capabilities/sdk-operation-examples.service.ts';
import { buildMergeBytesExample, buildSdkSourceSet, SDK_EXAMPLE_ONLY_LANGUAGES, SDK_LANGUAGES } from '../../../libs/capabilities/sdk-source.registry.ts';
import { compileMcpCapabilityCatalog, installedCapabilityCatalog, SDK_EXAMPLE_JOB } from '../src/catalog.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const SERVER = join(import.meta.dir, '../src/server.script.ts');
const WORKER = resolve(process.env.YAMPDF_WORKER ?? join(productPaths(ROOT).core, 'target/release/yampdf-worker'));
const ENV = { YAMPDF_WORKER: WORKER, YAMPDF_CHROME: '/missing-rendering-engine' };

function expectInstallation(actual: PackageInstallation | undefined, expected: PackageInstallation | undefined): void {
	expect(expected).toBeDefined();
	expect(actual).toEqual(expected);
	if (expected?.kind === 'published') {
		expect(actual).toHaveProperty('command', expected.command);
	} else {
		expect(actual).not.toHaveProperty('command');
	}
}

function resourceText(result: Awaited<ReturnType<Client['readResource']>>): string {
	const [content] = result.contents;
	if (result.contents.length !== 1 || !content || !('text' in content)) throw new Error('Expected one text resource');
	return content.text;
}

test('the MCP handshake reports the independently generated server version', () => {
	const request = {
		jsonrpc: '2.0', method: 'initialize', id: 1,
		params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'YamPdf validation', version: '1.0.0' } },
	};
	const result = spawnSync(process.execPath, [SERVER], {
		input: `${JSON.stringify(request)}\n`, env: { ...process.env, ...ENV }, timeout: 5_000,
	});
	expect(result.status, result.stderr.toString()).toBe(0);
	const compatibility = JSON.parse(readFileSync(join(ROOT, 'releases/compatibility.json'), 'utf8'));
	expect(JSON.parse(result.stdout.toString()).result.serverInfo).toEqual({
		name: 'YamPdf', version: compatibility.components['external-mcp'].version,
	});
});

test('official MCP client discovers the native catalog and every shared SDK descriptor', async () => {
	const client = new Client({ name: 'YamPdf acceptance client', version: '1.0.0' });
	const transport = new StdioClientTransport({ command: process.execPath, args: [SERVER], env: ENV });
	try {
		await client.connect(transport);
		const catalog = await installedCapabilityCatalog(ROOT, { worker: WORKER });
		const distributions = Object.fromEntries(
			resolvePackageDistributions(ROOT).map(({ identity, installation }) => [identity.componentId, installation]),
		);
		expect(catalog.languages.map(({ id }) => id)).toEqual((await compileMcpCapabilityCatalog(ROOT)).languages.map(({ id }) => id));
		for (const language of catalog.languages) {
			if (language.transport === 'local-http' || language.transport === 'c-abi') {
				expect(language).not.toHaveProperty('installation');
			} else {
				expectInstallation(language.installation, distributions[language.bindingId]);
			}
		}
		const listed = (await client.listResources()).resources.map(({ uri }) => uri).sort();
		expect(listed).toEqual(['yampdf://capabilities', ...catalog.languages.map(({ id }) => `yampdf://sdk/${encodeURIComponent(id)}`)].sort());
		expect(JSON.parse(resourceText(await client.readResource({ uri: 'yampdf://capabilities' })))).toEqual(catalog);
		for (const language of catalog.languages) {
			const result = await client.readResource({ uri: `yampdf://sdk/${encodeURIComponent(language.id)}` });
			const id = SDK_LANGUAGES.find((candidate) => candidate === language.id);
			const workerExampleId = SDK_EXAMPLE_ONLY_LANGUAGES.find((candidate) => candidate === language.id);
			const example = workerExampleId ? buildMergeBytesExample(workerExampleId) : id ? buildSdkSourceSet(id, 'inline', SDK_EXAMPLE_JOB) : null;
			expect(JSON.parse(resourceText(result))).toEqual({
				...language,
				example: example && { ...example, setup: language.setup },
				...(workerExampleId ? { examples: Object.keys(language.operations).map((operation) => buildSdkOperationExample(catalog, language.id, operation)).filter(Boolean) } : {}),
			});
			if (workerExampleId) {
				const guide = JSON.parse(resourceText(result)) as { example: { entrypoint: string; source: string } | null };
				expect(language.purpose).toBe('code-example');
				expect(language.transport).toBe('local-worker');
				expect(language.setup).toContain('Set YAMPDF_WORKER to the compatible worker executable.');
				expect(language.setup.join(' ')).not.toMatch(/archive|Chromium|dotnet add package YamPdf|go get github\.com\/CartagoGit\/yampdf|mvn .*dependency:get/);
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

test('bundled MCP exposes local archive paths only while their SDK files are present', async () => {
	const folder = mkdtempSync(join(tmpdir(), 'yampdf-mcp-archive-guide-'));
	try {
		const mcp = join(folder, 'mcp');
		mkdirSync(mcp);
		copyFileSync(WORKER, join(folder, 'yampdf-worker'));
		writeFileSync(join(mcp, 'catalog.json'), JSON.stringify(await compileMcpCapabilityCatalog(ROOT)));
		const distributions = Object.fromEntries(
			resolvePackageDistributions(ROOT).map(({ identity, installation }) => [identity.componentId, installation]),
		);
		const result = await Bun.build({ entrypoints: [SERVER], outdir: mcp, target: 'node', naming: 'server.mjs' });
		if (!result.success) throw new Error(result.logs.map(String).join('\n'));

		const sourcePom = readFileSync(join(ROOT, 'product/yampdf/bindings/java/pom.xml'), 'utf8');
		const { jacksonCoreVersion, jacksonCoreSha256 } = parseJavaToolchainPin(sourcePom);
		const sha256 = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
		const jackson = `bindings/java/lib/jackson-core-${jacksonCoreVersion}.jar`;
		const jar = 'Jackson Core archive fixture';
		const pom = 'bindings/java/pom.xml';
		const paths = {
			go: 'bindings/go/go.mod',
			dotnet: 'bindings/dotnet/src/YamPdf.csproj',
			java: 'bindings/java/lib/yampdf-java.jar',
		};
		const files = {
			[paths.go]: 'Go module fixture',
			[paths.dotnet]: '.NET project fixture',
			[paths.java]: 'Java client archive fixture',
			[pom]: sourcePom.replace(jacksonCoreSha256, sha256(jar)),
			[jackson]: jar,
		};
		for (const [member, contents] of Object.entries(files)) {
			mkdirSync(dirname(join(folder, member)), { recursive: true });
			writeFileSync(join(folder, member), contents);
		}
		const writeChecksums = () => {
			const members = ['yampdf-worker', ...Object.keys(files)];
			const sums = members.map((member) => `${sha256(readFileSync(join(folder, member)))}  ${member}`);
			writeFileSync(join(folder, 'SHA256SUMS'), sums.join('\n') + '\n');
		};
		writeChecksums();
		const readGuides = async (
			bundled: readonly (keyof typeof paths)[],
			check: (id: keyof typeof paths, guide: CompiledLanguageCapability) => void,
		) => {
			const client = new Client({ name: 'YamPdf bundled setup test', version: '1.0.0' });
			const transport = new StdioClientTransport({ command: process.execPath, args: [join(mcp, 'server.mjs')], env: { ...ENV, YAMPDF_WORKER: join(folder, 'yampdf-worker') } });
			try {
				await client.connect(transport);
				const catalog = JSON.parse(resourceText(await client.readResource({ uri: 'yampdf://capabilities' }))) as CompiledCapabilityCatalog;
				for (const id of SDK_EXAMPLE_ONLY_LANGUAGES) {
					const guide = JSON.parse(resourceText(await client.readResource({ uri: `yampdf://sdk/${id}` })));
					const capability = catalog.languages.find((language) => language.id === id);
					expect(guide.setup).toEqual(capability?.setup);
					expect(guide.example.setup).toEqual(guide.setup);
					expect(guide.installation).toEqual(capability?.installation);
					expectInstallation(guide.installation, bundled.includes(id)
						? { kind: 'local', version: null }
						: distributions[guide.bindingId]);
					check(id, guide);
				}
			} finally {
				await client.close();
			}
		};
		await readGuides(['go', 'dotnet', 'java'], (id, guide) => {
			expect(guide.setup).toContain('Set YAMPDF_WORKER to yampdf-worker from this archive.');
			expect(guide.setup.join(' ')).toContain(id === 'go' ? 'bindings/go' : paths[id]);
			if (guide.id === 'java') expect(guide.setup.join(' ')).toContain(jackson);
		});
		const checkMissingJavaArchive = async () => readGuides(['go', 'dotnet'], (id, guide) => {
			if (id === 'java') {
				expect(guide.setup).toContain('Set YAMPDF_WORKER to the compatible worker executable.');
				expect(guide.setup.join(' ')).not.toContain('archive');
			} else {
				expect(guide.setup).toContain('Set YAMPDF_WORKER to yampdf-worker from this archive.');
			}
		});
		writeFileSync(join(folder, jackson), 'Damaged Jackson archive');
		await checkMissingJavaArchive();
		writeFileSync(join(folder, jackson), jar);
		writeFileSync(join(folder, pom), 'An invalid POM can have a matching archive checksum.');
		writeChecksums();
		await checkMissingJavaArchive();
		writeFileSync(join(folder, pom), files[pom]!);
		writeChecksums();
		rmSync(join(folder, paths.java));
		await checkMissingJavaArchive();
	} finally {
		rmSync(folder, { recursive: true, force: true });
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
