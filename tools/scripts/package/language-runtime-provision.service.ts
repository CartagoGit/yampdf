import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

type Language = 'java' | 'php' | 'python';
export interface RuntimeArchivePin {
	readonly url: string;
	readonly sha256: string;
}

type Pin = RuntimeArchivePin & {
	language: Language;
	version: string;
	executable: string;
};

// Fixed test environments for the single Linux x64 package. Downloads are
// verified on every run, including archives restored from the CI cache.
const pinnedRuntimes: readonly Pin[] = [
	{
		language: 'java', version: '17.0.21.1', executable: 'bin/java',
		url: 'https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.21.1%2B2/OpenJDK17U-jre_x64_linux_hotspot_17.0.21.1_2.tar.gz',
		sha256: '5a092a0bc21de4c3d855480edd7945be9cfe157b38cdb84dac280511893bb009',
	},
	{
		language: 'java', version: '25.0.5.1', executable: 'bin/java',
		url: 'https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2/OpenJDK25U-jre_x64_linux_hotspot_25.0.5.1_2.tar.gz',
		sha256: '2edef9e4f81ec5ee426d023336d4cfbd7b4644e99884e7a73a6a867b70b17acf',
	},
	{
		language: 'php', version: '8.0.30', executable: 'sapi/cli/php',
		url: 'https://www.php.net/distributions/php-8.0.30.tar.xz',
		sha256: '216ab305737a5d392107112d618a755dc5df42058226f1670e9db90e77d777d9',
	},
	{
		language: 'php', version: '8.5.13', executable: 'sapi/cli/php',
		url: 'https://www.php.net/distributions/php-8.5.13.tar.xz',
		sha256: '607602acaf0c3061818e9916ec44a058e8b3d43959a83862b9cd3ec7bf5b785f',
	},
	{
		language: 'python', version: '3.8.20', executable: 'bin/python3.8',
		url: 'https://github.com/astral-sh/python-build-standalone/releases/download/20241002/cpython-3.8.20%2B20241002-x86_64-unknown-linux-gnu-install_only_stripped.tar.gz',
		sha256: 'a3a75094545912d4e9413673441b3f0d2e58ce9b264477f910800148801ccf11',
	},
	{
		language: 'python', version: '3.14.5', executable: 'bin/python3.14',
		url: 'https://github.com/astral-sh/python-build-standalone/releases/download/20260510/cpython-3.14.5%2B20260510-x86_64-unknown-linux-gnu-install_only_stripped.tar.gz',
		sha256: 'dc10977b0db3bef1ee2275107fde6fe9c148135b556fa352e83c6baa67d17ed6',
	},
];

function run(command: string, args: string[], cwd: string, timeout = 120_000): void {
	const result = spawnSync(command, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'], timeout });
	if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.error ?? `exit ${result.status}`}`);
}

function sha256(file: string): string {
	return createHash('sha256').update(readFileSync(file)).digest('hex');
}

export function cachedRuntimeArchive(cache: string, pin: RuntimeArchivePin, offline = false): string {
	const archive = join(cache, decodeURIComponent(basename(pin.url)));
	if (existsSync(archive) && sha256(archive) === pin.sha256) return archive;
	if (offline) throw new Error(`Missing or invalid pinned runtime archive in offline cache: ${archive}`);
	const pending = `${archive}.${process.pid}.tmp`;
	try {
		run('curl', ['-fsSL', '--retry', '2', '--connect-timeout', '15', '--max-time', '90', pin.url, '-o', pending], cache, 360_000);
		if (sha256(pending) !== pin.sha256) throw new Error(`Runtime archive SHA-256 mismatch: ${pin.url}`);
		renameSync(pending, archive);
		return archive;
	} finally {
		rmSync(pending, { force: true });
	}
}

export function provisionLanguageRuntimeProfiles(scratch: string, cache: string): { profiles: string; toolchains: string } {
	const toolchains = join(scratch, 'runtime-toolchains');
	mkdirSync(toolchains);
	mkdirSync(cache, { recursive: true });
	const toolbox = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
	const matrix: Record<Language, { command: string; version: string }[]> = { java: [], php: [], python: [] };
	for (const pin of pinnedRuntimes) {
		const archive = cachedRuntimeArchive(cache, pin);
		const home = join(toolchains, `${pin.language}-${pin.version}`);
		mkdirSync(home);
		run('tar', ['-xf', archive, '--strip-components=1', '-C', home], toolchains);
		if (pin.language === 'php') {
			run('/usr/bin/docker', [
				'run', '--rm', '--pull=never', '--network=none', '--user', `${process.getuid!()}:${process.getgid!()}`,
				'-v', `${home}:${home}`, '-w', home, '-e', `HOME=${home}`, toolbox,
				'/bin/sh', '-ec', './configure --disable-all --enable-cli --disable-cgi --disable-phpdbg && make -j2',
			], home, 600_000);
		}
		matrix[pin.language].push({ command: join(home, pin.executable), version: pin.version });
	}
	const profiles = join(scratch, 'runtime-profiles.json');
	writeFileSync(profiles, JSON.stringify(matrix, null, 2));
	return { profiles, toolchains };
}
