import {
	buildSdkSourceSet,
	type NeutralJob,
	type SdkFileLanguage,
	type SdkLanguage,
	type SdkSourceFile,
	type SdkSourceMode,
	type SdkSourceSet,
} from './sdk-source.registry.ts';

export type { NeutralJob, SdkFileLanguage, SdkLanguage, SdkSourceFile, SdkSourceMode, SdkSourceSet };

export function sdkSourceSet(language: SdkLanguage, mode: SdkSourceMode, job: NeutralJob): SdkSourceSet {
	return buildSdkSourceSet(language, mode, job);
}
