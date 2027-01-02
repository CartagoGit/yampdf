#!/usr/bin/env bun
// Usage: bun run yampdf render <trusted-local-script> <output.pdf>
// The consumer script default-exports (api: YamPdfScriptApi) => PdfBytes and
// may import YamPdfScriptApi/YamPdfScriptJob from host.service.ts for typing.
import { runYamPdfScript, YamPdfHostError } from './host.service.ts';
import { runDownloadsCommand } from '../../../libs/package-downloads/downloads-cli.service.ts';

const args = process.argv.slice(2);
if (args[0] === '--') args.shift();
const [command, scriptPath, outputPath, ...extra] = args;

async function main(): Promise<void> {
	if ((command === 'version' || command === '--version') && args.length === 1) {
		const { versions } = await Bun.file(new URL('../../../releases/state.json', import.meta.url)).json();
		console.log(JSON.stringify({ applications: { runner: versions.runner } }));
		return;
	}
	if (command === 'downloads') {
		process.exitCode = await runDownloadsCommand(args.slice(1));
		return;
	}
	if (command !== 'render' || !scriptPath || !outputPath || extra.length > 0) {
		throw new YamPdfHostError('SCRIPT_EXPORT_INVALID', 'usage: yampdf render <trusted-local-script> <output.pdf>');
	}
	const result = await runYamPdfScript(scriptPath, outputPath);
	process.stdout.write(`Created ${result.path} (${result.pages} page${result.pages === 1 ? '' : 's'})\n`);
}

void main().catch((error: unknown) => {
	if (error instanceof YamPdfHostError) {
		process.stderr.write(`YAMPDF ${error.code}: ${error.message}\n`);
	} else {
		process.stderr.write('YAMPDF INTERNAL_ERROR: local render failed\n');
	}
	process.exitCode = 1;
});
