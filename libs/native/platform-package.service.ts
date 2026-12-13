export type NativeLibc = 'glibc' | 'musl';

export interface NativePlatformTarget {
	id: string;
	npmOs: 'darwin' | 'linux' | 'win32';
	cpu: 'x64' | 'arm64';
	libc?: NativeLibc;
	binaryFilename: 'yampdf-worker' | 'yampdf-worker.exe';
	packageName: string;
}

export interface RuntimePlatform {
	platform: string;
	arch: string;
	libc?: string;
}

const PLATFORM_TARGETS: readonly NativePlatformTarget[] = [
	{ id: 'linux-x64-glibc', npmOs: 'linux', cpu: 'x64', libc: 'glibc', binaryFilename: 'yampdf-worker', packageName: 'yampdf-native-worker-linux-x64-glibc' },
	{ id: 'linux-arm64-glibc', npmOs: 'linux', cpu: 'arm64', libc: 'glibc', binaryFilename: 'yampdf-worker', packageName: 'yampdf-native-worker-linux-arm64-glibc' },
	{ id: 'linux-x64-musl', npmOs: 'linux', cpu: 'x64', libc: 'musl', binaryFilename: 'yampdf-worker', packageName: 'yampdf-native-worker-linux-x64-musl' },
	{ id: 'linux-arm64-musl', npmOs: 'linux', cpu: 'arm64', libc: 'musl', binaryFilename: 'yampdf-worker', packageName: 'yampdf-native-worker-linux-arm64-musl' },
	{ id: 'macos-x64', npmOs: 'darwin', cpu: 'x64', binaryFilename: 'yampdf-worker', packageName: 'yampdf-native-worker-macos-x64' },
	{ id: 'macos-arm64', npmOs: 'darwin', cpu: 'arm64', binaryFilename: 'yampdf-worker', packageName: 'yampdf-native-worker-macos-arm64' },
	{ id: 'windows-x64', npmOs: 'win32', cpu: 'x64', binaryFilename: 'yampdf-worker.exe', packageName: 'yampdf-native-worker-windows-x64' },
	{ id: 'windows-arm64', npmOs: 'win32', cpu: 'arm64', binaryFilename: 'yampdf-worker.exe', packageName: 'yampdf-native-worker-windows-arm64' },
];

const RELEASE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:alpha|beta)\.(0|[1-9]\d*))?$/u;
export const NATIVE_NOTICE_PATHS = {
	readme: 'THIRD-PARTY-NATIVE.md',
	inventory: 'THIRD-PARTY-NATIVE.json',
	directory: 'licenses/native',
} as const;

export function nativePlatformTargets(): readonly NativePlatformTarget[] {
	return PLATFORM_TARGETS;
}

export function nativeTargetFor(runtime: RuntimePlatform): NativePlatformTarget | null {
	const npmOs = runtime.platform === 'win32' ? 'win32'
		: runtime.platform === 'darwin' ? 'darwin'
			: runtime.platform === 'linux' ? 'linux' : null;
	if (!npmOs || (runtime.arch !== 'x64' && runtime.arch !== 'arm64')) return null;
	const libc = npmOs === 'linux' ? runtime.libc : undefined;
	return PLATFORM_TARGETS.find((target) => target.npmOs === npmOs && target.cpu === runtime.arch && target.libc === libc) ?? null;
}

export function nativeTargetForCurrentRuntime(): NativePlatformTarget | null {
	let libc: NativeLibc | undefined;
	if (process.platform === 'linux') {
		const report = process.report?.getReport() as { header?: { glibcVersionRuntime?: unknown } } | undefined;
		if (!report) return null;
		libc = typeof report.header?.glibcVersionRuntime === 'string' ? 'glibc' : 'musl';
	}
	return nativeTargetFor({ platform: process.platform, arch: process.arch, libc });
}

export function nativeWorkerOptionalDependencies(coreVersion: string): Record<string, string> {
	if (!RELEASE_VERSION.test(coreVersion)) throw new Error(`invalid native core version: ${coreVersion}`);
	return Object.fromEntries(PLATFORM_TARGETS.map((target) => [target.packageName, coreVersion]));
}

export function nativeWorkerPackageManifest(target: NativePlatformTarget, coreVersion: string): Record<string, unknown> {
	if (!PLATFORM_TARGETS.includes(target)) throw new Error(`unknown native target: ${target.id}`);
	if (!RELEASE_VERSION.test(coreVersion)) throw new Error(`invalid native core version: ${coreVersion}`);
	return {
		name: target.packageName,
		version: coreVersion,
		description: `YamPdf native worker for ${target.id}`,
		license: 'BSD-3-Clause',
		os: [target.npmOs],
		cpu: [target.cpu],
		...(target.libc ? { libc: [target.libc] } : {}),
		files: [target.binaryFilename, ...Object.values(NATIVE_NOTICE_PATHS)],
	};
}
