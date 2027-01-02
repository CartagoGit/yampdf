#!/usr/bin/env bun
// Release Engine — the planner. ONE deterministic function: given the
// registry, the published state and two revisions, it produces the release
// plan (which components change version, to what, which validations run,
// in which order). No AI, no heuristics, no interactive questions.
//
// The plan is the ONLY thing the owner reviews. The engine never asks for a
// version, a component or a registry.
// Tools convention §3.1 (TS+Bun).
import { git, resolveRevision, listFiles, readFile, tagRevision, componentBaseline, highestVersionTag, ROOT, type Root } from './git.helper.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hashFiles } from './hash.helper.ts';
import { extractSurface } from './surface.analyzer.ts';
import { diffApi, type ApiChange, type ApiSurface } from './analyzer.model.ts';
import { classify, type FingerprintDelta } from './classify.service.ts';
import {
	applyBump, compareVersions, formatVersion, maxBump, numericVersion, parsePep440Version, parseVersion,
	planPrereleaseVersion, tryParseVersion, type Bump, type PrereleaseChannel,
} from './version.helper.ts';
import { contractHash, dependenciesHash, implementationHash, packageHash, stripVersion } from './fingerprint.service.ts';
import { canonicalRepositoryPath, dependentsOf, legacyComponentLayout, loadRegistry, loadRegistryAt, releasesFromGit, topoOrder, type ComponentDef, type Registry } from './registry.helper.ts';
import { adoptedCoreVersionAtRelease, managedWorkerAdoptionAt, phpCoreAdoptionAt } from './php-worker-adoption.service.ts';
import { LIFECYCLE_STAGES, stageFrom, type LifecycleStage } from './lifecycle.helper.ts';
import { composerAliasQualificationAt, type ComposerAliasQualification } from './composer-alias-qualification.service.ts';
export type { LifecycleStage } from './lifecycle.helper.ts';

export interface PublishedState {
	/** Published version per component. */
	versions: Record<string, string>;
	/** The core version each published binding was certified against. */
	adopted: Record<string, string>;
	/** Git revision of the last publication (the baseline for comparison). */
	revision: string;
	stage?: LifecycleStage;
	/** Optional ledger pin. Validate its external JSON value before release planning. */
	alphaQualificationTarget?: unknown;
	deferredPinnedComposerVersion?: string;
	pinnedComposerRepairVersion?: string;
}

export interface ComponentPlan {
	component: string;
	title: string;
	registry: string | null;
	currentVersion: string;
	nextVersion: string;
	bump: Bump;
	rule: string;
	reason: string;
	/** True when this plan releases the component through Git. */
	publish: boolean;
	/** Validation suites this component requires. */
	validations: string[];
	/** The component's own release tag this comparison used (empty when never released). */
	baselineTag: string;
	/** The version the component carried at that baseline (the bump reference). */
	baselineVersion: string;
	/** Fingerprint evidence. */
	fingerprints: {
		implementation: string;
		publicApi: string;
		contract: string;
		dependencies: string;
		package: string;
	};
	dependenciesChanged: boolean;
	apiChange: ApiChange;
	/** Exact core embedded/adopted by this component in the candidate. */
	adoptedCoreVersion: string | null;
	/** Core adopted at this component's published baseline, when known. */
	previousAdoptedCoreVersion: string | null;
	/** Offline decision for this changed PHP candidate; Git release may proceed while alias is deferred. */
	composerAlias?: ComposerAliasQualification;
}

export interface ReleasePlan {
	baseline: string;
	project: { currentVersion: string; nextVersion: string; stage: LifecycleStage; prerelease?: PrereleaseChannel };
	/** Each component's own baseline revision (its release tag). */
	componentBaselines?: Record<string, string>;
	target: string;
	components: ComponentPlan[];
	/** Components that must be published, dependencies first. */
	publishOrder: string[];
	/** Blocking problems: the plan is NOT valid when this is non-empty. */
	blockers: string[];
}

export interface ReleasePlanOptions {
	prerelease?: PrereleaseChannel;
	prepareAlphaQualificationRepair?: boolean;
}

export interface PolicyOptions {
	preReleaseBumpAsMinor: boolean;
	adoptDependencyAs: Bump;
	propagateBreakingToDependents: boolean;
	lifecycleStage?: LifecycleStage;
	projectMinorForFeatures?: boolean;
}

export function loadReleasePolicy(root: Root = ROOT, revision?: string): PolicyOptions {
	const path = 'releases/policy.json';
	const raw = revision === undefined ? readFileSync(join(root, path), 'utf8') : readFile(revision, path, root);
	if (raw === null) throw new Error('Release policy is missing at the requested revision');
	const policy = JSON.parse(raw) as {
		versioning: { preReleaseBumpAsMinor: boolean; lifecycleStage?: unknown; projectMinorForFeatures?: boolean };
		propagation: { adoptDependencyAs: Bump; propagateBreakingToDependents: boolean };
	};
	return {
		preReleaseBumpAsMinor: policy.versioning.preReleaseBumpAsMinor,
		lifecycleStage: stageFrom(policy.versioning.lifecycleStage),
		projectMinorForFeatures: policy.versioning.projectMinorForFeatures,
		adoptDependencyAs: policy.propagation.adoptDependencyAs,
		propagateBreakingToDependents: policy.propagation.propagateBreakingToDependents,
	};
}

/** Read the current version of a component from its manifest. */
export function manifestVersion(revision: string, def: ComponentDef, root?: Root): string {
	if (!def.manifest || !def.versionField) throw new Error(`${def.title}: no manifest/versionField`);
	const raw = readFile(revision, def.manifest, root);
	if (raw === null) throw new Error(`${def.title}: manifest not found at ${def.manifest}`);
	return readManifestVersion(raw, def);
}

/** Read manifest-backed versions or the ledger for Git-only products. */
export function componentVersionAt(revision: string, id: string, def: ComponentDef, root?: Root): string {
	if (def.versionSource !== 'ledger' && def.manifest && def.versionField) {
		const version = manifestVersion(revision, def, root);
		return def.kind === 'python' ? formatVersion(parsePep440Version(version)) : version;
	}
	if (!releasesFromGit(def)) return '0.0.0';
	const raw = readFile(revision, 'releases/state.json', root);
	const version = raw ? (JSON.parse(raw) as { versions?: Record<string, string> }).versions?.[id] : undefined;
	if (version === undefined) {
		if (def.versionSource === 'ledger' && def.publishable) throw new Error(`${id}: publishable staged SDK missing from the release ledger`);
		return '0.0.0';
	}
	if (!tryParseVersion(version)) throw new Error(`${id}: invalid version ${version} in the release ledger`);
	return version;
}

/** Parse the same version field in release objects and in prepared manifests. */
export function readManifestVersion(raw: string, def: ComponentDef): string {
	const field = def.versionField;
	if (!field) throw new Error(`${def.title}: no versionField`);
	if (field === 'package.version' || field === 'project.version') {
		const match = /^version\s*=\s*"([^"]+)"/m.exec(raw);
		if (!match) throw new Error(`${def.manifest}: no ${field}`);
		return match[1]!;
	}
	const m = new RegExp(`"${field}"\\s*:\\s*"([^"]+)"`).exec(raw);
	if (!m) throw new Error(`${def.manifest}: no "${field}"`);
	return m[1]!;
}

export interface AlphaQualificationLedger {
	alphaQualificationTarget?: unknown;
	alphaQualificationRepair?: unknown;
	lastRelease?: { tag?: string; revision?: string; versions?: Record<string, string> };
	components?: Record<string, unknown>;
}

function qualificationTarget(value: unknown): { tag: string; commit: string } | null {
	if (typeof value !== 'object' || value === null
		|| !('tag' in value) || typeof value.tag !== 'string' || !/^v0\.\d+\.\d+$/u.test(value.tag)
		|| !('commit' in value) || typeof value.commit !== 'string' || !/^[a-f0-9]{40}$/u.test(value.commit)) return null;
	return { tag: value.tag, commit: value.commit };
}

function deferredPinnedComposerVersion(ledger: AlphaQualificationLedger): string | undefined {
	const pin = qualificationTarget(ledger.alphaQualificationTarget);
	const php = ledger.components?.php as { releasedVersion?: unknown; releasedCommit?: unknown; composerAlias?: { status?: unknown } } | undefined;
	const version = ledger.lastRelease?.versions?.php;
	return pin && pin.tag === ledger.lastRelease?.tag && pin.commit === ledger.lastRelease.revision
		&& version && tryParseVersion(version) && php?.releasedVersion === version && php.releasedCommit === pin.commit && php.composerAlias?.status === 'deferred'
		? version : undefined;
}

function advancesComposerRepair(deferred: string | undefined, candidate: string | undefined): boolean {
	return Boolean(deferred && candidate && tryParseVersion(candidate) && compareVersions(candidate, deferred) > 0);
}

function pinnedComposerRepairVersion(ledger: AlphaQualificationLedger): string | undefined {
	const pin = qualificationTarget(ledger.alphaQualificationTarget);
	const intent = ledger.alphaQualificationRepair;
	if (typeof intent !== 'object' || intent === null || !('composerVersion' in intent) || typeof intent.composerVersion !== 'string') return undefined;
	const origin = qualificationTarget(intent);
	return pin && origin?.tag === pin.tag && origin.commit === pin.commit ? intent.composerVersion : undefined;
}

export function prepareAlphaQualificationRepairIntent(ledger: AlphaQualificationLedger, phpVersion: string | undefined) {
	const pin = qualificationTarget(ledger.alphaQualificationTarget);
	if (!pin || !phpVersion || !advancesComposerRepair(deferredPinnedComposerVersion(ledger), phpVersion)) {
		throw new Error('A qualification repair draft needs a pinned deferred Composer version and a newer PHP release.');
	}
	return { ...pin, composerVersion: phpVersion };
}

/** Guard a pre-alpha tag or ledger update before it can move the project's qualification target. */
export function assertPreAlphaQualificationReplacement(
	ledger: AlphaQualificationLedger,
	release: { tag: string; revision: string },
	phpVersion: string | undefined,
	qualifiedAlias: string | null,
	npmOnly: boolean,
): boolean {
	if (ledger.alphaQualificationTarget === undefined) return false;
	const pin = qualificationTarget(ledger.alphaQualificationTarget);
	if (pin?.tag === release.tag && pin.commit === release.revision) return false;
	const successor = qualificationTarget({ tag: release.tag, commit: release.revision });
	if (!pin || !successor || compareVersions(successor.tag.slice(1), pin.tag.slice(1)) <= 0
		|| npmOnly || !advancesComposerRepair(deferredPinnedComposerVersion(ledger), phpVersion)
		|| !phpVersion || pinnedComposerRepairVersion(ledger) !== phpVersion || qualifiedAlias !== phpVersion) {
		throw new Error('Replacing the pinned pre-alpha release requires an exact Composer repair intent, a newer qualified PHP alias and registry scope enabled.');
	}
	return true;
}

/** Compute the plan between two revisions. Pure: same inputs → same plan. */
export function planRelease(
	registry: Registry,
	published: PublishedState,
	baselineRevision: string,
	targetRevision: string,
	policy: PolicyOptions,
	root?: Root,
	options: ReleasePlanOptions = {},
): ReleasePlan {
	const blockers: string[] = [];
	const fallbackBaseline = resolveRevision(baselineRevision, root);
	const baseline = fallbackBaseline;
	const target = resolveRevision(targetRevision, root);
	const plans: ComponentPlan[] = [];
	const phpAdoption = registry.components.php ? phpCoreAdoptionAt(target, root ?? ROOT) : null;
	const historicalRegistries = new Map<string, Registry | null>();
	const prerelease = options.prerelease;
	const baselineTag = highestVersionTag('v', ['--points-at', baseline], root, prerelease !== undefined);
	const baselinePolicy = baselineTag ? readFile(baseline, 'releases/policy.json', root) : null;
	const previousStage = baselineTag
		? stageFrom(baselinePolicy ? JSON.parse(baselinePolicy).versioning?.lifecycleStage : undefined)
		: published.stage ?? 'pre-alpha';
	const stage = policy.lifecycleStage ?? previousStage;
	const stageStep = LIFECYCLE_STAGES.indexOf(stage) - LIFECYCLE_STAGES.indexOf(previousStage);
	if (stageStep < 0 || stageStep > 1) blockers.push(`Invalid release progression from ${previousStage} to ${stage}`);
	const firstProduction = stageStep === 1 && stage === 'production';
	if (prerelease) {
		const previewStep = LIFECYCLE_STAGES.indexOf(prerelease) - LIFECYCLE_STAGES.indexOf(stage);
		if (previewStep < 0 || previewStep > 1) blockers.push(`Cannot preview ${prerelease} from the configured ${stage} lifecycle stage`);
		if (LIFECYCLE_STAGES.indexOf(prerelease) - LIFECYCLE_STAGES.indexOf(previousStage) > 1) {
			blockers.push(`Cannot preview ${prerelease} before a release records the preceding lifecycle stage`);
		}
	}

	// 1. Per-component analysis against EACH COMPONENT'S OWN baseline.
	for (const id of topoOrder(registry)) {
		const def = registry.components[id]!;
		// Every component ships its own release tag (core/v0.1.1,
		// ts/v0.2.1, …), so every component has its OWN baseline: the
		// newest tag of THAT component reachable from the target. Two
		// consequences, both required:
		//   - a component that did not change since its own tag is never
		//     re-versioned because ANOTHER component moved;
		//   - the reference version is the one the component carried at its
		//     last release, so the bump never compounds. Computing it from
		//     the version the engine itself last wrote is what made
		//     prepare() loop (0.1.1 → 0.1.2 → 0.1.3 on three runs).
		const componentBase = componentBaseline(id, target, root, prerelease !== undefined);
		const baseline = componentBase.revision ? componentBase.revision : fallbackBaseline;
		// A repository-only move changes component paths in the current
		// registry. Read the baseline definition from that exact historical
		// revision so its files are still visible to API and fingerprint reads.
		if (!historicalRegistries.has(baseline)) {
			historicalRegistries.set(baseline, loadRegistryAt(baseline, root));
		}
		const recordedRegistry = historicalRegistries.get(baseline);
		const recordedDef = recordedRegistry
			? recordedRegistry.components[id] ?? def
			: legacyComponentLayout(def);
		// Before production inputs were recorded, compare the declared inputs
		// against their historical contents. Declaring an existing input alone
		// must not bump the consumer. Preserve an explicit historical list.
		const legacyReadme = def.packageReadme && canonicalRepositoryPath(def.packageReadme);
		const baselineReadme = def.packageReadme && listFiles(baseline, def.packageReadme, root).length === 0
			? legacyReadme : def.packageReadme;
		// The first MCP release grouped browser preferences with SDK sources.
		// Compare the same capability files on both sides of that one migration.
		const capabilities = def.productionInputs?.filter((path) => path.startsWith('libs/capabilities/'));
		const recordedInputs = id === 'external-mcp' && capabilities?.length
			? recordedDef.productionInputs?.flatMap((path) => path === 'libs/capabilities' ? capabilities : [path])
			: recordedDef.productionInputs;
		const baselineDef: ComponentDef = {
			...recordedDef,
			packageReadme: recordedDef.packageReadme ?? baselineReadme,
			productionInputs: recordedInputs ?? def.productionInputs?.map((path) => {
				const legacyPath = canonicalRepositoryPath(path);
				return legacyPath !== path && listFiles(baseline, path, root).length === 0 ? legacyPath : path;
			}),
		};

		const headerOf = (candidate: ComponentDef): string | undefined => candidate.kind === 'rust'
			? candidate.publicApi.find((path) => path.endsWith('/include/yampdf.h'))
			: undefined;
		const api: ApiSurface = extractSurface(target, id, def.kind, def.publicApi, headerOf(def), undefined, root);
		// The baseline may predate a declared file (added later): its
		// symbols are new, not missing — so it is compared leniently.
		const beforeApi: ApiSurface = extractSurface(baseline, id, baselineDef.kind, baselineDef.publicApi, headerOf(baselineDef), { strict: false }, root);
		const apiChange = diffApi(beforeApi, api);

		const classificationId = id === 'preview' ? 'preview' : def.kind === 'typescript' ? 'ts' : id;
		const implNow = implementationHash(target, def, root, classificationId);
		const implBefore = implementationHash(baseline, baselineDef, root, classificationId);
		const apiHashNow = hashFiles(api.symbols.map((s) => ({ path: s.name, content: s.signature })));
		const apiHashBefore = hashFiles(beforeApi.symbols.map((s) => ({ path: s.name, content: s.signature })));
		const contractNow = contractHash(target, def, root);
		const contractBefore = contractHash(baseline, baselineDef, root);
		const depsNow = dependenciesHash(target, def, root);
		const depsBefore = dependenciesHash(baseline, baselineDef, root);
		const pkgNow = packageHash(target, def, root, classificationId);
		const pkgBefore = packageHash(baseline, baselineDef, root, classificationId);

		const delta: FingerprintDelta = {
			implementationChanged: implNow !== implBefore,
			publicApiChanged: apiHashNow !== apiHashBefore,
			contractChanged: contractNow !== contractBefore,
			dependenciesChanged: depsNow !== depsBefore,
			packageChanged: pkgNow !== pkgBefore,
		};
		const classification = classify({ delta, api: apiChange });
		const releases = releasesFromGit(def);
		const firstGitRelease = releases && !def.publishable && !componentBase.version;
		const joinsProduction = firstProduction && releases;
		const firstGitBump = maxBump(classification.bump, 'minor');
		const { bump, rule } = joinsProduction
			? { bump: 'breaking', rule: 'production-milestone' } as const
			: firstGitRelease
				? { bump: firstGitBump, rule: 'first-git-release' } as const
				: classification;

		const carriedVersion = componentVersionAt(target, id, def, root);
		// The REFERENCE version is the one the component carried at its own
		// last release. A component that was never released has no
		// reference: the version it carries IS the version to publish (a
		// first release is not a bump).
		const taggedVersion = firstGitRelease ? '0.0.0' : componentBase.version;
		const referenceVersion = taggedVersion || carriedVersion;
		let nextVersion = releases
			? plannedComponentVersion(taggedVersion, carriedVersion, bump, policy.preReleaseBumpAsMinor, prerelease)
			: carriedVersion;
		if (joinsProduction) {
			if (compareVersions(carriedVersion, '1.0.0') > 0) blockers.push(`${id} already exceeds the shared 1.0.0 baseline`);
			nextVersion = '1.0.0';
		}
		const currentVersion = carriedVersion;

		plans.push({
			component: id,
			title: def.title,
			registry: def.registry,
			currentVersion,
			nextVersion,
			baselineTag: componentBase.tag,
			baselineVersion: referenceVersion,
			bump,
			rule,
			reason: joinsProduction ? 'first shared production version' : rule === 'first-git-release' ? 'first component release through Git' : describe(delta, apiChange, rule),
			publish: releases && bump !== 'none',
			validations: def.validations,
			fingerprints: {
				implementation: implNow,
				publicApi: apiHashNow,
				contract: contractNow,
				dependencies: depsNow,
				package: pkgNow,
			},
			dependenciesChanged: delta.dependenciesChanged,
			apiChange,
			adoptedCoreVersion: null,
			previousAdoptedCoreVersion: null,
		});
	}
	const corePlan = plans.find((component) => component.component === 'core');
	for (const plan of plans) {
		const def = registry.components[plan.component]!;
		if (!def.dependsOn.includes('core')) continue;
		plan.adoptedCoreVersion = plan.component === 'php' ? phpAdoption!
			: def.workerManifest ? managedWorkerAdoptionAt(plan.component, def, target, root ?? ROOT)?.coreVersion ?? null
				: corePlan?.nextVersion ?? null;
		const componentBaselineRevision = plan.baselineTag ? tagRevision(plan.baselineTag, root) : '';
		plan.previousAdoptedCoreVersion = def.workerManifest
			? (componentBaselineRevision ? managedWorkerAdoptionAt(plan.component, def, componentBaselineRevision, root ?? ROOT, false)?.coreVersion ?? null : null)
			: componentBaselineRevision
				? adoptedCoreVersionAtRelease(plan.component, def, componentBaselineRevision, root ?? ROOT)
				: plan.component === 'php' ? null : published.adopted[plan.component] ?? null;
		if (plan.adoptedCoreVersion && corePlan
			&& compareVersions(plan.adoptedCoreVersion, corePlan.nextVersion) > 0) {
			blockers.push(`${plan.component} adopts core ${plan.adoptedCoreVersion}, newer than planned core ${corePlan.nextVersion}`);
		}
		const previousAdoption = plan.previousAdoptedCoreVersion;
		if (def.workerManifest && previousAdoption && !plan.adoptedCoreVersion) {
			blockers.push(`${plan.component} would remove its admitted worker core ${previousAdoption}`);
		}
		if (previousAdoption && plan.adoptedCoreVersion
			&& compareVersions(plan.adoptedCoreVersion, previousAdoption) < 0) {
			blockers.push(`${plan.component} would regress its adopted core from ${previousAdoption} to ${plan.adoptedCoreVersion}`);
		}
	}

	// 2. Propagation: a component that adopts a changed dependency must be
	//    published too (at least a patch), even if its own code is intact.
	for (const plan of plans) {
		const def = registry.components[plan.component]!;
		for (const dep of def.dependsOn) {
			const depPlan = plans.find((p) => p.component === dep);
			if (!depPlan || depPlan.bump === 'none') continue;
			if (!releasesFromGit(def)) continue;
			if (dep === 'core' && (plan.component === 'php' || def.workerManifest)
				&& plan.adoptedCoreVersion !== depPlan.nextVersion) {
				if (plan.bump === 'none') {
					plan.rule = 'deferred-core-adoption';
					plan.reason = plan.adoptedCoreVersion ? `keeps certified worker core ${plan.adoptedCoreVersion} until its released manifest changes`
						: 'awaits an admitted managed worker manifest';
				}
				continue;
			}
			if (plan.bump === 'none') {
				plan.bump = policy.adoptDependencyAs;
				plan.rule = 'adopts-dependency';
				plan.reason = `adopts ${dep} ${depPlan.nextVersion} (${depPlan.rule}); own public API unchanged`;
				plan.nextVersion = plannedComponentVersion(plan.baselineTag ? plan.baselineVersion : '', plan.currentVersion, plan.bump, policy.preReleaseBumpAsMinor, prerelease);
				plan.publish = true;
			} else if (policy.propagateBreakingToDependents && depPlan.bump === 'breaking' && plan.baselineTag && plan.rule !== 'production-milestone') {
				plan.bump = maxBump(plan.bump, 'patch');
				plan.nextVersion = plannedComponentVersion(plan.baselineTag ? plan.baselineVersion : '', plan.currentVersion, plan.bump, policy.preReleaseBumpAsMinor, prerelease);
				plan.reason += `; dependency ${dep} has a breaking change`;
			}
		}
	}

	// 3. A published component must never depend on an unpublished newer one.
	for (const plan of plans) {
		if (!plan.publish) continue;
		const def = registry.components[plan.component]!;
		for (const dep of def.dependsOn) {
			const depPlan = plans.find((p) => p.component === dep);
			if (!depPlan || depPlan.bump === 'none') continue;
			if (!depPlan.publish) blockers.push(`${plan.component} would ship without ${dep} ${depPlan.nextVersion} (missing Git release)`);
		}
	}

	const publishOrder = plans.filter((p) => p.publish).map((p) => p.component)
		.sort((a, b) => topoOrder(registry).indexOf(a) - topoOrder(registry).indexOf(b));

	const componentBaselines: Record<string, string> = {};
	for (const p of plans) componentBaselines[p.component] = p.baselineTag || fallbackBaseline;
	const projectVersion = baselineTag.slice(1)
		|| (JSON.parse(readFile(baseline, 'package.json', root) ?? '{}') as { version?: string }).version
		|| '0.0.0';
	const projectReference = parseVersion(projectVersion);
	const previousChannel = projectReference.prerelease?.channel;
	if (prerelease === 'alpha' && previousChannel === 'beta') blockers.push('Cannot plan an alpha candidate after a beta release');
	const highestBump = plans.reduce<Bump>((bump, plan) => maxBump(bump, plan.bump), 'none');
	const feature = policy.projectMinorForFeatures && git(['log', '--format=%s', `${baseline}..${target}`], root)
		.split('\n').some((subject) => /^feat(?:\([^)]+\))?!?: /.test(subject));
	const startsNextStage = prerelease && prerelease !== previousChannel
		&& LIFECYCLE_STAGES.indexOf(prerelease) > LIFECYCLE_STAGES.indexOf(previousStage);
	const projectMinimum = stageStep === 1 || feature || startsNextStage ? 'minor'
		: prerelease && !previousChannel ? 'patch' : 'none';
	const projectBump = maxBump(highestBump, projectMinimum);
	if (firstProduction && compareVersions(projectVersion, '1.0.0') >= 0) blockers.push('The first production release requires a pre-1.0 project baseline');
	const targetManifest = prerelease ? readFile(target, 'package.json', root) : null;
	const projectCarried = targetManifest
		? parseVersion((JSON.parse(targetManifest) as { version?: string }).version ?? projectVersion)
		: projectReference;
	const planned = prerelease
		? planPrereleaseVersion(projectReference, projectCarried, projectBump, prerelease, policy.preReleaseBumpAsMinor)
		: applyBump(numericVersion(projectReference), projectBump, policy.preReleaseBumpAsMinor);
	const nextVersion = firstProduction ? '1.0.0' : formatVersion(planned);
	const project = { currentVersion: projectVersion, nextVersion, stage, ...(prerelease ? { prerelease } : {}) };
	for (const plan of plans) {
		const definition = registry.components[plan.component];
		if (plan.publish && definition?.composerVersionAlias) {
			plan.composerAlias = composerAliasQualificationAt(definition, plan.nextVersion, target, root);
		}
	}
	const pin = qualificationTarget(published.alphaQualificationTarget);
	const php = plans.find(component => component.component === 'php');
	const repair = previousStage === 'pre-alpha' && stage === 'pre-alpha' && !prerelease && nextVersion !== projectVersion
		&& registry.components.php?.composerAliasQualification === 'installed-default-render-v1'
		&& php?.publish === true && advancesComposerRepair(published.deferredPinnedComposerVersion, php.nextVersion);
	if (previousStage === 'pre-alpha' && published.alphaQualificationTarget !== undefined) {
		const stableTag = prerelease ? highestVersionTag('v', ['--merged', target], root) : baselineTag;
		if (!pin || pin.tag !== stableTag || pin.commit !== published.revision || tagRevision(pin.tag, root) !== pin.commit) {
			blockers.push('Alpha qualification target does not match the recorded pre-alpha release.');
		} else if (stage === 'pre-alpha' && !prerelease && nextVersion !== projectVersion
			&& !(repair && (options.prepareAlphaQualificationRepair
				|| (published.pinnedComposerRepairVersion === php?.nextVersion && php?.composerAlias?.status === 'qualified')))) {
			blockers.push(`Alpha qualification is pinned to ${pin.tag}. Prepare alpha when its public distribution passes.`);
		}
	}
	if (options.prepareAlphaQualificationRepair && (!pin || !repair)) {
		blockers.push('A qualification repair draft needs a pinned deferred Composer version and a newer PHP release.');
	}
	return { baseline, target, project, components: plans, publishOrder, blockers, componentBaselines };
}

function describe(delta: FingerprintDelta, api: ApiChange, rule: string): string {
	switch (rule) {
		case 'docs-only': return 'no distributed content changed';
		case 'contract-changed': return 'the neutral contract / worker protocol changed';
		case 'public-api-removed': return `public API removed: ${api.removed.join(', ')}`;
		case 'public-api-changed': return `public API changed: ${api.changed.join(', ')}`;
		case 'public-api-deprecated': return `public API deprecated: ${api.deprecated.join(', ')}`;
		case 'public-api-added': return `public API added: ${api.added.join(', ')}`;
		default: {
			const parts: string[] = [];
			if (delta.implementationChanged) parts.push('implementation');
			if (delta.dependenciesChanged) parts.push('dependencies');
			if (delta.packageChanged) parts.push('package');
			return `${parts.join(' + ')} changed, public API and contract unchanged`;
		}
	}
}

/**
 * Load the release ledger (releases/state.json). The baseline revision is
 * the LAST RELEASE recorded there (its tag revision), so the engine always
 * compares against what actually shipped — never against the parent of the
 * target commit.
 */
export function loadPublishedState(root = process.cwd(), revision?: string): PublishedState {
	const path = 'releases/state.json';
	try {
		const raw = revision === undefined ? readFileSync(join(root, path), 'utf8') : readFile(revision, path, root);
		if (raw === null) throw new Error('Release ledger is missing at the requested revision');
		const parsed = JSON.parse(raw) as {
			versions?: Record<string, string>;
			published?: Record<string, string>;
			components?: Record<string, { adoptedCoreVersion?: string }>;
			lastRelease?: { tag?: string; revision?: string; versions?: Record<string, string>; stage?: unknown };
		} & AlphaQualificationLedger;
		const deferredVersion = deferredPinnedComposerVersion(parsed);
		const repairVersion = pinnedComposerRepairVersion(parsed);
		const adopted = { ...(parsed.published ?? {}) };
		for (const [id, component] of Object.entries(parsed.components ?? {})) {
			if (typeof component.adoptedCoreVersion === 'string') adopted[id] = component.adoptedCoreVersion;
		}
		return {
			versions: parsed.versions ?? {},
			adopted,
			revision: parsed.lastRelease?.revision ?? '',
			stage: stageFrom(parsed.lastRelease?.stage),
			...(parsed.alphaQualificationTarget !== undefined ? { alphaQualificationTarget: parsed.alphaQualificationTarget } : {}),
			...(deferredVersion ? { deferredPinnedComposerVersion: deferredVersion } : {}),
			...(repairVersion ? { pinnedComposerRepairVersion: repairVersion } : {}),
		};
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		return { versions: {}, adopted: {}, revision: '' };
	}
}

/**
 * Resolve the baseline the engine compares against:
 * The newest repository release tag reachable from the target is the
 * baseline. The ledger can lag after the tags have been published.
 */
export function resolveBaseline(state: PublishedState, target: string, root?: Root, options: ReleasePlanOptions = {}): { revision: string; source: string } {
	const merged = highestVersionTag('v', ['--merged', target], root, options.prerelease !== undefined);
	if (merged) {
		const rev = tagRevision(merged, root);
		if (rev) return { revision: rev, source: `tag ${merged}` };
	}
	if (state.revision) {
		try {
			git(['merge-base', '--is-ancestor', state.revision, target], root);
			return { revision: state.revision, source: 'recorded release' };
		} catch {
			// An unrelated release cannot certify the target history.
		}
	}
	return { revision: `${target}~1`, source: 'no release yet — diffing against the parent commit only' };
}

/**
 * The version a component publishes.
 *
 * ONE rule, used by the per-component analysis AND by the propagation, so
 * the two cannot drift apart: the bump is applied to the component's
 * REFERENCE version — the one it carried at its own baseline.
 *
 * The version the manifest already carries is NEVER the base of the bump.
 * That is how prepare() compounds: after a prepare wrote 0.1.2 into the
 * manifest, a bump applied to the carried version gives 0.1.3 for a
 * component whose baseline is still 0.1.1. The carried version is only
 * used for the promise that a version never DECREASES: a manifest that
 * already carries something newer keeps it.
 */
export function publishedVersion(
        reference: string,
        carried: string,
        bump: Bump,
        preReleaseBumpAsMinor: boolean,
): string {
        const next = formatVersion(applyBump(parseVersion(reference), bump, preReleaseBumpAsMinor));
        return compareVersions(carried, next) > 0 ? carried : next;
}

/**
 * The version a component publishes — ONE rule, stated in ONE place.
 *
 * The bump is applied to the component's REFERENCE version: the one it
 * carried at its own baseline. The version the manifest already carries is
 * only used to keep the promise that a version never DECREASES.
 *
 * A component that was NEVER released has no reference (its baseline is
 * empty): the version it carries IS the version to publish, because a first
 * release is not a bump. Applying the bump to the carried version there
 * moved a never-released component from 0.1.1 to 0.1.2 — a version nobody
 * had released and nobody had asked for.
 */
export function nextPublishedVersion(
        baselineVersion: string,
        carried: string,
        bump: Bump,
        preReleaseBumpAsMinor: boolean,
): string {
        if (baselineVersion === '') return carried;
        return publishedVersion(baselineVersion, carried, bump, preReleaseBumpAsMinor);
}

function plannedComponentVersion(
	baseline: string,
	carried: string,
	bump: Bump,
	preReleaseBumpAsMinor: boolean,
	prerelease?: PrereleaseChannel,
): string {
	const current = parseVersion(carried);
	if (!prerelease) return nextPublishedVersion(baseline, formatVersion(numericVersion(current)), bump, preReleaseBumpAsMinor);
	if (bump === 'none') return carried;
	const reference = baseline ? parseVersion(baseline) : current;
	return formatVersion(planPrereleaseVersion(reference, current, baseline ? bump : 'none', prerelease, preReleaseBumpAsMinor));
}

export { compareVersions, loadRegistry };
