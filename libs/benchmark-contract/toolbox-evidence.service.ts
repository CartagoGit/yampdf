import { basename } from 'node:path';

export interface ToolboxPinEvidence {
	baseImage: string;
	pypdfVersion: string;
	pypdfWheelUrl: string;
	pypdfWheelFilename: string;
	pypdfWheelSha256: string;
}

export function parseToolboxPins(dockerfile: string): ToolboxPinEvidence {
	const argument = (name: string) => {
		const match = dockerfile.match(new RegExp(`^ARG ${name}=([^\\r\\n]+)$`, 'mu'));
		if (!match?.[1]) throw new Error(`docker/toolbox/Dockerfile lacks ${name}`);
		return match[1];
	};
	const baseImage = dockerfile.match(/^FROM[ \t]+(\S+)(?:[ \t]+AS[ \t]+[a-z0-9_-]+)?[ \t]*$/imu)?.[1];
	if (!baseImage?.includes('@sha256:')) throw new Error('Toolbox base image is not pinned by digest');
	const pypdfVersion = argument('PYPDF_VERSION');
	const pypdfWheelUrl = argument('PYPDF_WHEEL_URL');
	const pypdfWheelFilename = basename(new URL(pypdfWheelUrl).pathname);
	const pypdfWheelSha256 = argument('PYPDF_WHEEL_SHA256');
	if (!/^\d+\.\d+\.\d+(?:[a-zA-Z0-9.-]*)?$/u.test(pypdfVersion)
		|| pypdfWheelFilename !== `pypdf-${pypdfVersion}-py3-none-any.whl`
		|| !/^[a-f0-9]{64}$/u.test(pypdfWheelSha256)) throw new Error('Toolbox pypdf version, wheel URL, or wheel digest pins disagree');
	return { baseImage, pypdfVersion, pypdfWheelUrl, pypdfWheelFilename, pypdfWheelSha256 };
}

export function cleanupWasVerified(exitCode: number | null, stdout: string, stderr: string): boolean {
	return exitCode === 0 || (exitCode !== null && /No such container/u.test(`${stdout} ${stderr}`));
}

export const FILE_STRESS_RESOURCE_POLICY = {
	workerMemory: 1_073_741_824,
	oracleMemory: 2_147_483_648,
	cpuCount: 1,
	pidsLimit: 64,
	tmpBytes: 32 * 1024 * 1024,
	workerDeadlineMs: 600_000,
	oracleTimeoutMs: 600_000,
};

export function fileStressContainerArgs(name: string, image: string, mounts: readonly string[], memory: number) {
	return [
		'run', '--name', name, '--rm', '--pull', 'never', '--init', '--network', 'none', '--read-only',
		'--cpus', String(FILE_STRESS_RESOURCE_POLICY.cpuCount), '--pids-limit', String(FILE_STRESS_RESOURCE_POLICY.pidsLimit),
		'--memory', String(memory), '--memory-swap', String(memory),
		'--tmpfs', `/tmp:rw,noexec,nosuid,size=${FILE_STRESS_RESOURCE_POLICY.tmpBytes}`,
		'--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
		...mounts.flatMap((mount) => ['-v', mount]), image,
	];
}
