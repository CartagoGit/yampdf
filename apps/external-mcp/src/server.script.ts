import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import compatibility from '../../../releases/compatibility.json';
import { installedCapabilityCatalog, packagedCapabilityCatalog, sdkGuide } from './catalog.service.ts';

const REQUEST_BYTES = 64 * 1024;
const HERE = dirname(fileURLToPath(import.meta.url));

async function main() {
	const manifest = join(HERE, 'catalog.json');
	const worker = process.env.YAMPDF_WORKER;
	const catalog = existsSync(manifest)
		? packagedCapabilityCatalog(manifest, worker ?? join(HERE, '../yampdf-worker'))
		: await installedCapabilityCatalog(resolve(HERE, '../../..'), { worker });
	const server = new McpServer({ name: 'YamPdf', version: compatibility.components['external-mcp'].version });
	const register = (name: string, uri: string, value: unknown) => {
		const mimeType = 'application/json';
		const text = JSON.stringify(value);
		server.registerResource(name, uri, { mimeType }, async () => ({
			contents: [{ uri, mimeType, text }],
		}));
	};
	register('YamPdf capability catalog', 'yampdf://capabilities', catalog);
	for (const language of catalog.languages) {
		register(`YamPdf SDK for ${language.title}`, `yampdf://sdk/${encodeURIComponent(language.id)}`, sdkGuide(language, catalog));
	}
	await server.connect(new StdioServerTransport(process.stdin, process.stdout, { maxBufferSize: REQUEST_BYTES }));
}

try {
	await main();
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
