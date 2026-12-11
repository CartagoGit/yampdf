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
	examples: { id: string; title: string }[];
}

export interface CoreCapabilityCatalog {
	format: 'yampdf-capabilities';
	catalogVersion: number;
	contractVersion: number;
	sourceSchema: string;
	operations: CoreOperationCapability[];
}

export interface BindingLanguageCapability {
	id: string;
	title: string;
	entrypoint: string;
	fileExtension: string;
	transport: 'server' | 'local-http' | 'c-abi' | 'local-worker';
	/** `code-example` bindings generate SDK samples but are not Preview projection runtimes. */
	purpose?: 'projection' | 'code-example';
	packageRef?: string;
	setup: string[];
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
	bindingId: string;
	purpose: 'projection' | 'code-example';
	operations: Record<string, string>;
}

export interface CompiledCapabilityCatalog extends CoreCapabilityCatalog {
	languages: CompiledLanguageCapability[];
}
