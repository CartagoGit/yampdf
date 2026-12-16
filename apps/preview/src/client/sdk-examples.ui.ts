import {
	SDK_LANGUAGES,
	buildSdkSourceSet,
	type NeutralJob,
	type SdkLanguage,
} from './sdk-source.registry.ts';

export { SDK_LANGUAGES, type SdkLanguage };
export type PreviewOperation = 'off' | 'count' | 'data';

export function sdkExample(language: SdkLanguage, job: NeutralJob): string {
	return buildSdkSourceSet(language, 'inline', job).files[0]!.content;
}
