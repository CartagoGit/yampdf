// YamPdf TS/JS binding — version information. The values come from the
// GENERATED constants (the Release Engine writes them), so a user can always
// report exactly what they run: the binding version, the core version it
// was certified against and the contract / worker-protocol / ABI versions
// it speaks. Nothing here starts the engine or touches the file system.
import {
	BINDING,
	BINDING_VERSION,
	CORE_VERSION,
	CORE_VERSION_RANGE,
	CONTRACT_VERSION,
	WORKER_PROTOCOL_VERSION,
	ABI_VERSION,
} from './version.constant.ts';

export interface YamPdfVersion {
	/** Which binding this is — the registry's component id ('ts', 'python', 'php'). */
	binding: string;
	/** The binding's own version. */
	bindingVersion: string;
	/** The core version this binding was certified against. */
	coreVersion: string;
	/** The core version range this binding requires. */
	coreVersionRange: string;
	/** Neutral contract version understood. */
	contractVersion: number;
	/** Framed worker protocol version understood. */
	workerProtocolVersion: number;
	/** C ABI version understood. */
	abiVersion: number;
	/** The platform this process runs on ('linux-x64'). */
	platform: string;
}

/** The platform vocabulary the project uses everywhere ('linux-x64'). */
function platformId(): string {
	const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : process.platform;
	const arch = process.arch === 'x64' ? 'x64' : process.arch === 'arm64' ? 'arm64' : process.arch;
	return `${os}-${arch}`;
}

/**
 * What am I running? Returns the binding version, the core version it was
 * certified against, the contract / worker-protocol / ABI versions and the
 * platform. Cheap, offline and side-effect free.
 */
export function version(): YamPdfVersion {
	return {
		binding: BINDING,
		bindingVersion: BINDING_VERSION,
		coreVersion: CORE_VERSION,
		coreVersionRange: CORE_VERSION_RANGE,
		contractVersion: CONTRACT_VERSION,
		workerProtocolVersion: WORKER_PROTOCOL_VERSION,
		abiVersion: ABI_VERSION,
		platform: platformId(),
	};
}
