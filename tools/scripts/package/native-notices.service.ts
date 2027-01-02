import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { NATIVE_NOTICE_PATHS } from '../../../libs/native/platform-package.service.ts';

const CRATES_IO = 'registry+https://github.com/rust-lang/crates.io-index';
const SHA256 = /^[a-f0-9]{64}$/u;
const CRATE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/u;
const CRATE_VERSION = /^\d+\.\d+\.\d+(?:[-+][\da-zA-Z.+-]+)?$/u;
const SOURCE_NOTICE_LICENSE = /(?:^|[\s(])MPL-2\.0(?:$|[\s)])/u;

interface CargoPackage {
	id: string;
	name: string;
	version: string;
	license: string | null;
	source: string | null;
	manifest_path: string;
}

interface CargoDependency {
	name: string;
	pkg: string;
	dep_kinds: { kind: 'dev' | 'build' | null }[];
}

export interface LockedCargoGraph {
	packages: CargoPackage[];
	resolve: { root: string | null; nodes: { id: string; deps: CargoDependency[] }[] };
}

interface LockedPackage {
	name: string;
	version: string;
	source?: string;
	checksum?: string;
}

interface NativeNotice {
	name: string;
	version: string;
	license: string;
	licensePath: string;
	licenseSha256: string;
	sourcePath: string;
	sourceSha256: string;
	upstream: string;
}

const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

export function cargoHostTarget(): string {
	const rustc = execFileSync('rustc', ['-vV'], { encoding: 'utf8' });
	const host = rustc.match(/^host: (\S+)$/mu)?.[1];
	if (!host) throw new Error('Host target is missing from rustc version output');
	return host;
}

export function readLockedCargoGraph(manifest: string, target: string, features: readonly string[] = []): LockedCargoGraph {
	return JSON.parse(execFileSync('cargo', [
		'metadata', '--offline', '--locked', '--format-version', '1',
		'--filter-platform', target, '--manifest-path', manifest,
		...(features.length > 0 ? ['--features', features.join(',')] : []),
	], { cwd: dirname(manifest), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })) as LockedCargoGraph;
}

export function nativeBuildDependencyIds(dependencies: readonly CargoDependency[]): string[] {
	return dependencies.filter(({ dep_kinds }) => dep_kinds.some(({ kind }) => kind !== 'dev')).map(({ pkg }) => pkg);
}

function resolvedBuildPackages(graph: LockedCargoGraph): CargoPackage[] {
	const { root, nodes } = graph.resolve;
	if (!root) throw new Error('Cargo metadata did not resolve the native package root');
	const edges = new Map(nodes.map((node) => [node.id, node.deps]));
	const resolved = new Set([root]);
	for (const id of resolved) {
		const dependencies = edges.get(id);
		if (!dependencies) throw new Error(`Missing resolved Cargo node for ${id}`);
		for (const dependency of nativeBuildDependencyIds(dependencies)) resolved.add(dependency);
	}
	return graph.packages.filter(({ id }) => id !== root && resolved.has(id));
}

function readCargoLock(manifest: string): LockedPackage[] {
	const locked = Bun.TOML.parse(readFileSync(join(dirname(manifest), 'Cargo.lock'), 'utf8')) as { package: LockedPackage[] };
	return locked.package;
}

function sourceChecksum(pkg: CargoPackage, locks: readonly LockedPackage[]): string {
	const { name, version, source } = pkg;
	const locked = locks.find((entry) => entry.name === name && entry.version === version && entry.source === source);
	if (!CRATE_NAME.test(name) || !CRATE_VERSION.test(version) || source !== CRATES_IO
		|| !locked?.checksum || !SHA256.test(locked.checksum)) {
		throw new Error(`No verified locked registry source for ${name} ${version}`);
	}
	return locked.checksum;
}

export function lockedNativeBuildInventory(manifest: string, graph: LockedCargoGraph) {
	const locks = readCargoLock(manifest);
	return resolvedBuildPackages(graph).map((pkg) => ({
		id: pkg.id, name: pkg.name, version: pkg.version, license: pkg.license, sha256: sourceChecksum(pkg, locks),
	}));
}

function readLockedSource(pkg: CargoPackage, locks: readonly LockedPackage[]) {
	const checksum = sourceChecksum(pkg, locks);
	const { name, version } = pkg;
	const stem = `${name}-${version}`;
	const sourceCache = dirname(dirname(pkg.manifest_path));
	const sourceRoot = dirname(sourceCache);
	if (basename(sourceRoot) !== 'src' || basename(dirname(pkg.manifest_path)) !== stem) {
		throw new Error(`Cannot locate the Cargo source archive for ${stem}`);
	}
	const archive = readFileSync(join(dirname(sourceRoot), 'cache', basename(sourceCache), `${stem}.crate`));
	const sourceSha256 = digest(archive);
	if (sourceSha256 !== checksum) throw new Error(`Locked source checksum mismatch for ${stem}`);
	const license = execFileSync('tar', ['-xzOf', '-', `${stem}/LICENSE`], { input: archive });
	if (license.length === 0) throw new Error(`Empty license notice for ${stem}`);
	return { stem, archive, license, sourceSha256 };
}

/** Generate identical relative archive members for each binary distribution route. */
export function nativeNoticeMembers(manifest: string, graph: LockedCargoGraph): ReadonlyMap<string, Buffer> {
	const locked = readCargoLock(manifest);
	const members = new Map<string, Buffer>();
	const notices: NativeNotice[] = [];
	const packages = resolvedBuildPackages(graph).filter((pkg) => pkg.license && SOURCE_NOTICE_LICENSE.test(pkg.license))
		.sort((left, right) => left.name.localeCompare(right.name, 'en') || left.version.localeCompare(right.version, 'en'));
	for (const pkg of packages) {
		const { stem, archive, license, sourceSha256 } = readLockedSource(pkg, locked);
		const base = `${NATIVE_NOTICE_PATHS.directory}/${stem}`;
		const licensePath = `${base}/LICENSE`;
		const sourcePath = `${base}/${stem}.crate`;
		members.set(licensePath, license);
		members.set(sourcePath, archive);
		notices.push({ name: pkg.name, version: pkg.version, license: pkg.license!, licensePath,
			licenseSha256: digest(license), sourcePath, sourceSha256,
			upstream: `https://static.crates.io/crates/${pkg.name}/${stem}.crate` });
	}
	const documentation = [
		'# Native build dependency source notices', '',
		'This inventory records locked Cargo build dependencies selected by the native source-notice policy.',
		'The crate files contain the exact unmodified registry source and its license.', '',
		...notices.flatMap((notice) => [
			`## ${notice.name} ${notice.version}`, '',
			`License [${notice.license}](${notice.licensePath}).`,
			`Source [bundled crate](${notice.sourcePath}) or [upstream registry](${notice.upstream}).`,
			`Source SHA-256 \`${notice.sourceSha256}\`.`, '',
		]),
	];
	members.set(NATIVE_NOTICE_PATHS.readme, Buffer.from(documentation.join('\n') + '\n'));
	members.set(NATIVE_NOTICE_PATHS.inventory, Buffer.from(JSON.stringify({ schemaVersion: 1, notices }, null, 2) + '\n'));
	return members;
}

export function stageNativeNoticeMembers(destination: string, members: ReadonlyMap<string, Buffer>): void {
	for (const [member, bytes] of members) {
		const output = join(destination, member);
		mkdirSync(dirname(output), { recursive: true });
		writeFileSync(output, bytes);
	}
}

export function verifyNativeNoticeArchive(
	archive: string, prefix: string, expected: ReadonlyMap<string, Buffer>, projectLicense: Buffer,
): void {
	const members = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).split(/\r?\n/u);
	const archivePrefix = `${prefix}/`;
	const noticeDirectory = `${archivePrefix}${NATIVE_NOTICE_PATHS.directory}/`;
	const occurrences = new Map<string, number>();
	for (const member of members) {
		occurrences.set(member, (occurrences.get(member) ?? 0) + 1);
		if (member.startsWith(noticeDirectory) && !member.endsWith('/') && !expected.has(member.slice(archivePrefix.length))) {
			throw new Error(`Unexpected native source notice: ${member}`);
		}
	}
	for (const [member, bytes] of [...expected, ['LICENSE', projectLicense] as const]) {
		const entry = `${archivePrefix}${member}`;
		const label = member === 'LICENSE' ? 'project LICENSE' : 'native source notice';
		if (occurrences.get(entry) !== 1) throw new Error(`Expected exactly one ${label}: ${entry}`);
		const actual = execFileSync('tar', ['-xOf', archive, entry], { maxBuffer: 32 * 1024 * 1024 });
		if (!bytes.equals(actual)) {
			const reference = member === 'LICENSE' ? 'the project license' : 'the locked graph';
			throw new Error(`Archived ${label} bytes do not match ${reference}: ${entry}`);
		}
	}
}
