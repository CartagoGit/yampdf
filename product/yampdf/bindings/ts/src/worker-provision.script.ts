import { provisionPackagedWorker } from './client.service.ts';

const [command, requestedTimeout, ...rest] = process.argv.slice(2);
const timeout = requestedTimeout === undefined ? 30_000 : Number(requestedTimeout);
if (command === '--help' && requestedTimeout === undefined) {
	console.log('Usage: yampdf setup');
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
