type EnvironmentPurpose = 'provisioner' | 'probe' | 'worker';

const PLATFORM_KEYS = [
	'PATH', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'SystemRoot', 'TMPDIR', 'TMP', 'TEMP',
	'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ',
] as const;
const PROVISIONING_KEYS = [
	'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'SSL_CERT_DIR',
	'YAMPDF_WORKER_CACHE', 'YAMPDF_OFFLINE',
] as const;
const WORKER_KEYS = [
	'YAMPDF_HOME', 'YAMPDF_ENGINE', 'YAMPDF_CHROME', 'YAMPDF_NO_SANDBOX',
	'YAMPDF_SASS_COMPILER', 'YAMPDF_SASS_TIMEOUT_MS',
	'YAMPDF_ENGINE_URL', 'YAMPDF_ENGINE_SHA256', 'YAMPDF_ENGINE_DOWNLOAD_TIMEOUT_MS',
	'YAMPDF_ENGINE_VERIFY_TIMEOUT_MS', 'YAMPDF_ENGINE_DIGEST_TIMEOUT_MS',
] as const;

function valueFor(source: NodeJS.ProcessEnv, key: string): string | undefined {
	if (process.platform !== 'win32') return source[key];
	const lower = key.toLowerCase();
	const actual = Object.keys(source).find((candidate) => candidate.toLowerCase() === lower);
	return actual === undefined ? undefined : source[actual];
}

function copyKeys(source: NodeJS.ProcessEnv, target: NodeJS.ProcessEnv, keys: readonly string[]): void {
	for (const key of keys) {
		const value = valueFor(source, key);
		if (value !== undefined) target[key] = value;
	}
}

export function workerEnvironment(
	purpose: EnvironmentPurpose,
	options: { readonly source?: NodeJS.ProcessEnv; readonly overrides?: NodeJS.ProcessEnv; readonly needsSigner?: boolean } = {},
): NodeJS.ProcessEnv {
	const source = options.source ?? process.env;
	const result: NodeJS.ProcessEnv = {};
	copyKeys(source, result, PLATFORM_KEYS);
	if (purpose === 'provisioner') copyKeys(source, result, PROVISIONING_KEYS);
	if (purpose === 'worker') {
		copyKeys(source, result, [...PROVISIONING_KEYS, ...WORKER_KEYS]);
		if (options.needsSigner) copyKeys(source, result, ['YAMPDF_SIGNER_CONFIG']);
	}
	if (options.overrides) {
		const allowed = purpose === 'worker' ? [...WORKER_KEYS, 'YAMPDF_SIGNER_CONFIG'] : [];
		copyKeys(options.overrides, result, allowed);
	}
	return result;
}

export function signingJob(input: string): boolean {
	return /"operation"\s*:\s*"signPdf"/u.test(input);
}

