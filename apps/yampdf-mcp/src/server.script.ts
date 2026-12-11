import { resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import project from '../../../package.json';
import { installedCapabilityCatalog } from './catalog.service.ts';

const REQUEST_BYTES = 64 * 1024;
const ROOT = resolve(import.meta.dir, '../../..');

async function main() {
	const catalog = await installedCapabilityCatalog(ROOT, { worker: process.env.YAMPDF_WORKER });
	const server = new McpServer({ name: 'YamPdf', version: project.version });
	const register = (name: string, uri: string, value: unknown) => {
		const mimeType = 'application/json';
		const text = JSON.stringify(value);
		server.registerResource(name, uri, { mimeType }, async () => ({
			contents: [{ uri, mimeType, text }],
		}));
	};
	register('YamPdf capability catalog', 'yampdf://capabilities', catalog);
	for (const language of catalog.languages) {
		register(`YamPdf SDK for ${language.title}`, `yampdf://sdk/${encodeURIComponent(language.id)}`, language);
	}
	await server.connect(new StdioServerTransport(process.stdin, process.stdout, { maxBufferSize: REQUEST_BYTES }));
}

try {
	await main();
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
