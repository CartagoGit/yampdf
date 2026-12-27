import { provisionPackagedWorker } from './client.service.ts';
import { BINDING_VERSION, CONTRACT_VERSION, CORE_VERSION } from './version.constant.ts';
import { runDownloadsCommand } from '../../../../../libs/package-downloads/downloads-cli.service.ts';

const [command, requestedTimeout, ...rest] = process.argv.slice(2);
const timeout = requestedTimeout === undefined ? 30_000 : Number(requestedTimeout);
if ((command === 'version' || command === '--version') && requestedTimeout === undefined) {
	console.log(JSON.stringify({
		applications: { 'npm-cli': BINDING_VERSION },
		requiredCoreVersion: CORE_VERSION,
		contractVersion: CONTRACT_VERSION,
	}));
} else if (command === 'downloads') {
	process.exitCode = await runDownloadsCommand([requestedTimeout, ...rest].filter((argument): argument is string => argument !== undefined));
} else if (command === '--help' && requestedTimeout === undefined) {
	console.log('Usage: yampdf setup | version | downloads');
} else if (command !== 'setup' || rest.length !== 0 || !Number.isSafeInteger(timeout) || timeout < 1 || timeout > 0x7fffffff) {
	console.error('Usage: yampdf setup');
	process.exitCode = 1;
} else {
	try {
		const worker = await provisionPackagedWorker(timeout);
		console.log(worker.cmd);
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
