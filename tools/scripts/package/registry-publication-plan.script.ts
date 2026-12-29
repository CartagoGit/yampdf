import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type distribution from '../../../releases/distribution.json';
import type state from '../../../releases/state.json';
import { CANONICAL_RELEASE_REPOSITORY, resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';
import { composerTagAt, goModuleTagAt, loadRegistry, loadRegistryAt, ROOT } from '../release/engine/registry.helper.ts';
import { git, readFile, tagRevision } from '../release/engine/git.helper.ts';
import { composerAliasQualificationAt, type ComposerAliasQualification } from '../release/engine/composer-alias-qualification.service.ts';
import { projectTagDefersRegistryAliases } from '../release/engine/release-registry-scope.service.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { verifyRegistryCandidateProvenance } from './registry-candidate-provenance.script.ts';
import { planRegistryReleaseAssets } from './registry-candidate.script.ts';
import { configuredRubyPublicationScope } from './ruby-publication-scope.service.ts';
import { admitCertifiedRubyBundle } from './ruby-registry-admission.script.ts';

const usage = 'Usage: bun run release:publisher-plan --component=<id> [--candidate=<verified-directory> --tag=<component-tag> --promotion=<merged-pr>]\n'
	+ 'Read-only onboarding and candidate verification. This command never authenticates to or writes a package registry.';

type Component = keyof typeof distribution.publishers;
interface CandidateRequest {
	readonly directory: string;
	readonly tag: string;
	readonly promotion: number;
}

const candidateVerification = {
	provenance: verifyRegistryCandidateProvenance,
	assets: planRegistryReleaseAssets,
};

type CandidateVerification = typeof candidateVerification & { ruby?: typeof admitCertifiedRubyBundle };

async function verifyCandidateArchives(
	component: Component,
	candidate: CandidateRequest,
	root: string,
	verify: CandidateVerification,
	expectedWorkerTag?: string,
) {
	const provenance = verify.provenance({ component, tag: candidate.tag, pullRequest: candidate.promotion }, root);
	if (component === 'ruby') {
		const admission = (verify.ruby ?? admitCertifiedRubyBundle)(resolve(root, candidate.directory), provenance, root, expectedWorkerTag);
		return { provenance, status: 'awaiting-registry-verification' as const, archives: [{ kind: 'archive' as const, ...admission.archive }] };
	}
	const verified = await verify.assets(candidate.directory, {
		component, tag: candidate.tag, promotion: candidate.promotion, commit: provenance.commit, version: provenance.version,
	});
	if (verified.commit !== provenance.commit || verified.certifiedCandidate !== provenance.certifiedCandidate) {
		throw new Error('Candidate archive does not match the exact certified promotion');
	}
	return { provenance, status: verified.status, archives: verified.assets.filter(({ kind }) => kind === 'archive') };
}

function composerAliasDeferredByRelease(alias: string, revision: string, root: string): boolean {
	if (git(['tag', '--list', alias], root).trim()) return false;
	const manifest = readFile(revision, 'package.json', root);
	if (!manifest) return false;
	const { version } = JSON.parse(manifest) as { version?: unknown };
	return typeof version === 'string' && Boolean(tryParseVersion(version))
		&& projectTagDefersRegistryAliases(`v${version}`, revision, root);
}

export async function planRegistryPublication(componentValue: string, candidate?: CandidateRequest, root = ROOT,
	verify: CandidateVerification = candidateVerification) {
	const catalog = JSON.parse(readFileSync(join(root, 'releases/distribution.json'), 'utf8')) as typeof distribution;
	if (!Object.hasOwn(catalog.publishers, componentValue)) throw new Error(`Unknown publisher component: ${componentValue}`);
	const component = componentValue as Component;
	const publisher = catalog.publishers[component];
	if (typeof publisher.registryWriteAuthorized !== 'boolean' || (publisher.workflow !== null && !/^[a-z0-9-]+\.yml$/u.test(publisher.workflow))
		|| (publisher.environment !== null && !/^[a-z0-9-]+$/u.test(publisher.environment))) throw new Error('Invalid publisher configuration');
	const definition = loadRegistry(root).components[component];
	if (!definition) throw new Error(`Unknown release component: ${component}`);
	const target = resolvePackageDistributions(root).find(({ identity }) => identity.componentId === component);
	if (!target?.identity.registry) throw new Error(`Incomplete registry package identity for ${component}`);
	const { identity, configuredRegistry, verifiedPublishedVersion } = target;
	const packageName = identity.packageName;
	if (!packageName) throw new Error(`Incomplete package name for ${component}`);
	const [owner, repository] = CANONICAL_RELEASE_REPOSITORY.split('/');
	const ledger = JSON.parse(readFileSync(join(root, 'releases/state.json'), 'utf8')) as typeof state;
	const released = ledger.components[component];
	const componentTag = released?.releasedVersion && definition.tagPrefix ? `${definition.tagPrefix}${released.releasedVersion}` : null;
	const moduleTag = released?.releasedVersion && released.releasedCommit
		? goModuleTagAt(definition, released.releasedVersion, released.releasedCommit, root) : null;
	const workflowPresent = publisher.workflow !== null && existsSync(join(root, '.github/workflows', publisher.workflow));
	const rubyScope = component === 'ruby' && componentTag ? configuredRubyPublicationScope(catalog, componentTag) : null;
	const registryWriteAuthorized = publisher.registryWriteAuthorized === true && definition.publishable
		&& configuredRegistry === identity.registry && (component !== 'ruby' || rubyScope !== null);
	const staged = catalog.stagedPublishers?.[component as keyof typeof catalog.stagedPublishers];
	const packageManifest = ('packageManifest' in publisher ? publisher.packageManifest : definition.manifest) ?? staged?.packageManifest ?? null;
	let composerTag: string | null = null;
	let composerAliasDeferred = false;
	let composerAliasQualification: ComposerAliasQualification | null = null;
	if (publisher.mode === 'repository-index' && released?.releasedVersion && released.releasedCommit) {
		const historical = loadRegistryAt(released.releasedCommit, root)?.components[component];
		if (historical?.composerVersionAlias) {
			if (!componentTag || tagRevision(`refs/tags/${componentTag}`, root) !== released.releasedCommit
				|| git(['cat-file', '-t', `refs/tags/${componentTag}`], root).trim() !== 'tag') {
				throw new Error('PHP registry plan lacks its exact certified component tag');
			}
			composerAliasQualification = composerAliasQualificationAt(historical, released.releasedVersion, released.releasedCommit, root);
			const recorded = 'composerTag' in released ? released.composerTag : null;
			if (composerAliasQualification.status === 'deferred') {
				if (recorded || tagRevision(`refs/tags/${released.releasedVersion}`, root) === released.releasedCommit) {
					throw new Error('A deferred PHP release must not have a certified Composer alias');
				}
			} else {
				const expected = composerTagAt(historical, released.releasedVersion, released.releasedCommit, root);
				composerAliasDeferred = !recorded && expected !== null
					&& composerAliasDeferredByRelease(expected, released.releasedCommit, root);
				if (!composerAliasDeferred && (!expected || recorded !== expected || tagRevision(`refs/tags/${expected}`, root) !== released.releasedCommit
					|| git(['cat-file', '-t', `refs/tags/${expected}`], root).trim() !== 'tag')) {
					throw new Error('PHP registry version lacks its exact certified Composer alias');
				}
				if (!composerAliasDeferred) composerTag = expected;
			}
		}
	}
	const versionForRegistry = publisher.mode === 'repository-index' ? composerTag : identity.releasedVersion;
	const namespace = publisher.mode === 'portal-token-pgp' ? packageName.split(':')[0] : null;
	const onboarding = {
		mode: publisher.mode,
		owner, repository, workflow: publisher.workflow, environment: publisher.environment, workflowPresent,
		package: packageName, packageManifest, namespace,
		environmentVariables: 'environmentVariables' in publisher ? publisher.environmentVariables : [],
		environmentSecrets: 'environmentSecrets' in publisher ? publisher.environmentSecrets : [],
		registryWriteAuthorized,
	};
	let verifiedCandidate = null;
	if (candidate) {
		const { provenance, status, archives } = await verifyCandidateArchives(component, candidate, root, verify,
			rubyScope?.componentTag === candidate.tag ? rubyScope.workerTag : undefined);
		if (rubyScope) {
			onboarding.registryWriteAuthorized &&= provenance.tag === rubyScope.componentTag
				&& provenance.commit === released.releasedCommit && provenance.pullRequest === rubyScope.promotion
				&& archives.length === 1 && archives[0]?.sha256 === rubyScope.gemSha256;
		}
		verifiedCandidate = {
			version: provenance.version, tag: provenance.tag, commit: provenance.commit,
			promotion: provenance.pullRequest, certifiedCandidate: provenance.certifiedCandidate,
			status, archives,
		};
	}
	return {
		action: 'read-only-registry-publication-plan' as const,
		component,
		registry: identity.registry,
		configuredRegistry,
		releasedVersion: identity.releasedVersion,
		projectTag: ledger.lastRelease.tag,
		projectCommit: ledger.lastRelease.revision,
		versionForRegistry,
		verifiedPublishedVersion,
		componentTag,
		composerTag,
		composerAliasQualification,
		composerAliasDeferred,
		moduleTag,
		onboarding,
		verifiedCandidate,
	};
}

async function main(): Promise<void> {
	const { values, positionals } = parseArgs({
		args: process.argv.slice(2), allowPositionals: true,
		options: { component: { type: 'string' }, candidate: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' }, 'dry-run': { type: 'boolean' }, help: { type: 'boolean' } },
	});
	if (values.help) { console.log(usage); return; }
	if (positionals.length || !values.component) throw new Error(usage);
	const anyCandidateOption = values.candidate !== undefined || values.tag !== undefined || values.promotion !== undefined;
	const fullCandidate = values.candidate && values.tag && values.promotion && /^[1-9]\d*$/u.test(values.promotion);
	if (anyCandidateOption && !fullCandidate) throw new Error(usage);
	const candidate = fullCandidate ? { directory: values.candidate!, tag: values.tag!, promotion: Number(values.promotion) } : undefined;
	console.log(JSON.stringify(await planRegistryPublication(values.component, candidate), null, 2));
}

if (import.meta.main) {
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
}
