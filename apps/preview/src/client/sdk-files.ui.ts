import {
	buildSdkSourceSet,
	type SdkAuthorStyleSource,
	type NeutralJob,
	type SdkSourceInput,
	type SdkFileLanguage,
	type SdkLanguage,
	type SdkSourceFile,
	type SdkSourceMode,
	type SdkSourceSet,
} from './sdk-source.registry.ts';

export type { NeutralJob, SdkAuthorStyleSource, SdkFileLanguage, SdkLanguage, SdkSourceFile, SdkSourceInput, SdkSourceMode, SdkSourceSet };

export function sdkSourceSet(language: SdkLanguage, mode: SdkSourceMode, input: NeutralJob | SdkSourceInput): SdkSourceSet {
	return buildSdkSourceSet(language, mode, input);
}
