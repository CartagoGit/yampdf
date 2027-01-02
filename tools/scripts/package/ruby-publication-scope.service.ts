import { compareVersions, tryParseVersion } from '../release/engine/version.helper.ts';

export const RUBY_BOOTSTRAP_TAG = 'ruby/v0.1.3';
const RUBY_BOOTSTRAP_PROMOTION = 97;
const RUBY_BOOTSTRAP_WORKER = 'v0.45.0';
const sha256 = /^[a-f0-9]{64}$/u;

export interface RubyPublicationScope {
	readonly componentTag: string;
	readonly promotion: number;
	readonly workerTag: string;
	readonly gemSha256: string;
}

function fields(value: unknown): Record<string, unknown> {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function rubyVersionAtComponentTag(tag: string): string | null {
	const version = tag.startsWith('ruby/v') ? tag.slice('ruby/v'.length) : '';
	return tryParseVersion(version) ? version : null;
}

export function isRubyPublicationScope(scope: RubyPublicationScope, bootstrap: boolean): boolean {
	const version = rubyVersionAtComponentTag(scope.componentTag);
	if (!version || !Number.isSafeInteger(scope.promotion) || scope.promotion < 1
		|| !scope.workerTag.startsWith('v') || !tryParseVersion(scope.workerTag.slice(1))
		|| !sha256.test(scope.gemSha256)) return false;
	return bootstrap
		? scope.componentTag === RUBY_BOOTSTRAP_TAG && scope.promotion === RUBY_BOOTSTRAP_PROMOTION && scope.workerTag === RUBY_BOOTSTRAP_WORKER
		: compareVersions(version, RUBY_BOOTSTRAP_TAG.slice('ruby/v'.length)) > 0;
}

/** Inspect the selected catalog entry without granting a different tag its permissions. */
export function configuredRubyPublicationScope(catalog: unknown, tag: string): RubyPublicationScope | null {
	const publisher = fields(fields(fields(catalog).publishers).ruby);
	const bootstrap = tag === RUBY_BOOTSTRAP_TAG;
	const configured = bootstrap ? publisher.bootstrap : fields(publisher.updates)[tag];
	if (!configured || publisher.registryWriteAuthorized !== true) return null;
	const { promotion, workerTag } = fields(configured);
	if (typeof promotion !== 'number' || typeof workerTag !== 'string') throw new Error('Invalid configured Ruby publication scope');
	return readRubyPublicationScope(catalog, { componentTag: tag, promotion, workerTag }, bootstrap);
}

/** Read one explicit authorization from the certified workflow commit's catalog. */
export function readRubyPublicationScope(
	catalog: unknown,
	expectation: { readonly componentTag: string; readonly promotion: number; readonly workerTag: string },
	bootstrap: boolean,
): RubyPublicationScope {
	const publisher = fields(fields(fields(catalog).publishers).ruby);
	const scope = fields(bootstrap ? publisher.bootstrap : fields(publisher.updates)[expectation.componentTag]);
	const { componentTag, promotion, workerTag, gemSha256 } = scope;
	const message = bootstrap ? 'RubyGems publication differs from the authorized first upload' : 'RubyGems publication lacks authorization for this exact update';
	if (publisher.mode !== 'trusted-publisher' || publisher.registryWriteAuthorized !== true
		|| publisher.workflow !== 'publish-rubygems.yml' || publisher.environment !== 'publish-rubygems'
		|| typeof componentTag !== 'string' || typeof promotion !== 'number'
		|| typeof workerTag !== 'string' || typeof gemSha256 !== 'string'
		|| componentTag !== expectation.componentTag || promotion !== expectation.promotion || workerTag !== expectation.workerTag) {
		throw new Error(message);
	}
	const verified = { componentTag, promotion, workerTag, gemSha256 };
	if (!isRubyPublicationScope(verified, bootstrap)) throw new Error(message);
	return verified;
}
