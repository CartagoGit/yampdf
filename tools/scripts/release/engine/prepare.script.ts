#!/usr/bin/env bun
// Release Engine — `prepare`: apply the computed plan to the manifests and
// the ledger. MECHANICAL: the engine writes the versions it computed; a
// human never types a version. The command is idempotent and refuses to
// run when the plan has blockers.
//
// Usage:
//   bun tools/scripts/release/engine/prepare.script.ts [--dry-run] [--json]
//
// After `prepare`, the manifests carry the new versions and the ledger
// agrees with them (the validate gate enforces that agreement).
// Tools convention §3.1 (TS+Bun).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { loadRegistry, ROOT } from './registry.helper.ts';
import { planRelease, loadPublishedState, manifestVersion, type PolicyOptions } from './planner.service.ts';
import { writeComponentChangelogs } from './changelog_files.service.ts';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const asJson = args.includes('--json');

const registry = loadRegistry(ROOT);
const policyRaw = JSON.parse(readFileSync(join(ROOT, 'releases/policy.json'), 'utf8')) as {
	versioning: { preReleaseBumpAsMinor: boolean };
	propagation: { adoptDependencyAs: 'patch' | 'minor' | 'breaking'; propagateBreakingToDependents: boolean };
};
const policy: PolicyOptions = {
	preReleaseBumpAsMinor: policyRaw.versioning.preReleaseBumpAsMinor,
	adoptDependencyAs: policyRaw.propagation.adoptDependencyAs,
	propagateBreakingToDependents: policyRaw.propagation.propagateBreakingToDependents,
};

const ledgerPath = join(ROOT, 'releases/state.json');
const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')) as {
	versions: Record<string, string>;
	published: Record<string, string>;
	lastRelease: { tag: string; revision: string; versions: Record<string, string> };
};

const published = loadPublishedState(ROOT);
const target = 'HEAD';
const baseline = published.revision && published.revision.length ? published.revision : `${target}~1`;
const plan = planRelease(registry, published, baseline, target, policy);

if (plan.blockers.length) {
	console.error('PREPARE BLOCKED:');
	for (const b of plan.blockers) console.error(`  - ${b}`);
	process.exit(1);
}

/** Write a version into a manifest, in the format that manifest uses. */
function writeManifestVersion(def: { manifest: string | null; versionField: string | null }, version: string): string {
	const path = join(ROOT, def.manifest!);
	const before = readFileSync(path, 'utf8');
	let after = before;
	if (def.versionField!.startsWith('package.') || def.versionField!.startsWith('project.')) {
		after = before.replace(/^version\s*=\s*"[^"]+"/m, `version = "${version}"`);
	} else {
		after = before.replace(/("version"\s*:\s*")[^"]+(")/, `$1${version}$2`);
	}
	// A manifest that already carries the version is NOT an error: it is
	// the normal state of a second run before the change is committed.
	if (after === before) {
		if (!before.includes(version)) {
			throw new Error(`${def.manifest}: could not write the version ${version}`);
		}
		return before;
	}
	return after;
}

/**
 * Regenerate a Rust crate's lockfile after its version changed: the lock
 * pins the crate's own version, so it must follow the manifest.
 */
function syncRustLockfile(def: { manifest: string | null; path: string }): void {
	const crateDir = join(ROOT, def.path);
	if (!existsSync(join(crateDir, 'Cargo.lock'))) return;
	const manifest = readFileSync(join(ROOT, def.manifest!), 'utf8');
	const name = /^name\s*=\s*"([^"]+)"/m.exec(manifest)?.[1];
	if (!name) return;
	const r = spawnSync('cargo', ['update', '-p', name, '--offline'], {
		cwd: crateDir, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
	});
	if (r.status !== 0) {
		// The offline update needs a registry index; fall back to a full
		// lockfile generation (which needs the network).
		const g = spawnSync('cargo', ['generate-lockfile'], {
			cwd: crateDir, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
		});
		if (g.status !== 0) {
			console.error(`WARNING: could not regenerate ${def.path}/Cargo.lock — the release would carry a stale lockfile`);
			console.error((g.stderr ?? '').slice(-400));
		}
	}
}

/** The version a manifest carries ON DISK (not in a git revision). */
function manifestVersionOnDisk(def: { manifest: string | null; versionField: string | null }): string {
	const raw = readFileSync(join(ROOT, def.manifest!), 'utf8');
	const key = def.versionField!.split('.').pop() ?? 'version';
	const m = key === 'version'
		? /^version\s*=\s*"([^"]+)"/m.exec(raw) ?? /"version"\s*:\s*"([^"]+)"/.exec(raw)
		: new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`).exec(raw);
	if (!m) throw new Error(`${def.manifest}: no version field`);
	return m[1]!;
}

const changes: Array<{ component: string; from: string; to: string; registry: string | null }> = [];
for (const c of plan.components) {
	if (!c.publish) continue;
	const def = registry.components[c.component]!;
	// The manifest ON DISK is what matters: a previous run that was not
	// committed yet already wrote the version there. Reading the target
	// revision instead would make every re-run try to write the same
	// version again.
	const onDisk = def.manifest && def.versionField
		? manifestVersionOnDisk(def)
		: c.currentVersion;
	if (onDisk === c.nextVersion && ledger.versions[c.component] === c.nextVersion) continue;
	changes.push({ component: c.component, from: c.currentVersion, to: c.nextVersion, registry: c.registry });
	if (!dryRun) {
		writeFileSync(join(ROOT, def.manifest!), writeManifestVersion(def, c.nextVersion));
		ledger.versions[c.component] = c.nextVersion;
		// A Rust crate's lockfile pins the crate's OWN version: a manifest
		// bump without regenerating it leaves `cargo check --locked`
		// failing and a plain build silently rewriting the lock. The
		// release must carry a self-consistent lockfile.
		if (def.kind === 'rust') syncRustLockfile(def);
	}
}

if (!dryRun) {
		writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
		// Every publishable component keeps its own changelog, written from
		// this very plan: the entries describe what a consumer of THAT
		// component sees.
		const written = writeComponentChangelogs(plan, registry, ledger.versions, ledger.versions.core ?? null, ROOT);
		for (const p of written) console.log(`wrote ${p}`);
	}

if (asJson) {
	console.log(JSON.stringify({ changes, dryRun }, null, 2));
} else if (changes.length === 0) {
	console.log('PREPARE: nothing to apply — every component already carries its computed version.');
} else {
	console.log(`PREPARE${dryRun ? ' (dry run)' : ''}: ${changes.length} component(s) updated`);
	for (const ch of changes) console.log(`  ${ch.component}: ${ch.from} → ${ch.to} (${ch.registry ?? 'no registry'})`);
	if (!dryRun) console.log('  manifests + releases/state.json updated');
}
