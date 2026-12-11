import { spawnSync } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { parseFrames } from '../../../product/yampdf/bindings/ts/src/client.service.ts';
import { CONTRACT_VERSION } from '../../../product/yampdf/bindings/ts/src/version.constant.ts';

const CAPABILITY_OUTPUT_BYTES = 256 * 1024;
const CAPABILITY_TIMEOUT_MS = 3_000;

interface InstalledCatalogOptions {
	worker?: string;
	timeoutMs?: number;
}

export async function installedCapabilityCatalog(root: string, options: InstalledCatalogOptions = {}) {
	const worker = resolve(options.worker ?? join(productPaths(root).core, 'target/release/yampdf-worker'));
	if (!statSync(worker).isFile()) throw new Error('Configured YamPdf worker must be a regular file');
	accessSync(worker, constants.X_OK);
	const result = spawnSync(worker, [], {
		input: `${JSON.stringify({ contractVersion: CONTRACT_VERSION, operation: 'capabilities' })}\n`,
		maxBuffer: CAPABILITY_OUTPUT_BYTES,
		timeout: options.timeoutMs ?? CAPABILITY_TIMEOUT_MS,
		killSignal: 'SIGKILL',
	});
	if (result.error) throw new Error('YamPdf worker could not describe its capabilities', { cause: result.error });
	if (result.status !== 0) throw new Error(`YamPdf capability worker exited with ${result.status ?? result.signal}`);
	const [coreCatalog] = parseFrames(result.stdout, 1);
	return compileCapabilityCatalog(root, { coreCatalog });
}
