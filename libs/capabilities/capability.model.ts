import type { PackageInstallation } from '../package-downloads/downloads.model.ts';

export interface CoreOperationCapability {
	id: string;
	source: 'job' | 'transport';
	group: string;
	title: string;
	description: string;
	resultKind: 'pdf' | 'pdf-list' | 'json';
	bindingExport: string;
	requiredFields: string[];
	optionalFields: string[];
	requiredFeature?: string;
	available?: boolean;
	supportedTransports?: CapabilityTransport[];
	examples: { id: string; title: string }[];
}

export const CAPABILITY_TRANSPORTS = ['server', 'local-http', 'c-abi', 'local-worker'] as const;
export type CapabilityTransport = (typeof CAPABILITY_TRANSPORTS)[number];

export interface CoreCapabilityCatalog {
	format: 'yampdf-capabilities';
	catalogVersion: number;
	contractVersion: number;
	sourceSchema: string;
	operations: CoreOperationCapability[];
}

export const SDK_EXECUTION_RUNTIMES = ['node', 'python', 'php', 'dotnet'] as const;
export type SdkExecutionRuntime = (typeof SDK_EXECUTION_RUNTIMES)[number];

export const SDK_RENDER_OPERATIONS = ['render', 'repeat', 'renderBatch'] as const;
export type SdkRenderOperation = (typeof SDK_RENDER_OPERATIONS)[number];

export interface SdkExecutionCapability {
	/** The runtime that can invoke the public packaged neutral-job entrypoint. */
	runtime: SdkExecutionRuntime;
	neutralEntrypoint: string;
	/** The neutral rendering operations the installed SDK can run. */
	operations: readonly SdkRenderOperation[];
}

export interface BindingLanguageCapability {
	id: string;
	title: string;
	entrypoint: string;
	fileExtension: string;
	transport: CapabilityTransport;
	/** `code-example` bindings generate SDK samples but are not Preview projection runtimes. */
	purpose?: 'projection' | 'code-example';
	packageRef?: string;
	sdkExecution?: SdkExecutionCapability;
	setup: string[];
}

/** Use the language name when an older descriptor includes its sample role. */
export function sdkLanguageTitle({ title, purpose }: { title: string; purpose?: string }): string {
	if (purpose !== 'code-example') return title;
	return title.replace(/ SDK example$/u, '');
}

export interface BindingCapabilityDescriptor {
	format: 'yampdf-binding-capabilities';
	bindingVersion: number;
	bindingId: string;
	exportSyntax: string;
	exportPattern: string;
	exportSource: string;
	languages: BindingLanguageCapability[];
	operations: Record<string, string>;
}

export interface CompiledLanguageCapability extends BindingLanguageCapability {
	installation?: PackageInstallation;
	bindingId: string;
	purpose: 'projection' | 'code-example';
	operations: Record<string, string>;
}

export interface CompiledCapabilityCatalog extends CoreCapabilityCatalog {
	languages: CompiledLanguageCapability[];
}
