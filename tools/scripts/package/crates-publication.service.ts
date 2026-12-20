import { createHash } from 'node:crypto';

const packageName = 'yampdf';
const indexUrl = 'https://index.crates.io/ya/mp/yampdf';
const publishUrl = 'https://crates.io/api/v1/crates/new';
const versionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u;
const maxArchiveBytes = 10 * 1024 * 1024;
type Table = Record<string, unknown>;
type Mode = 'bootstrap' | 'oidc';

function table(value: unknown): Table {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid crate metadata table');
	return value as Table;
}
function string(value: unknown): string {
	if (typeof value !== 'string' || value.length === 0) throw new Error('Invalid crate metadata string');
	return value;
}
function strings(value: unknown): string[] {
	if (value === undefined) return [];
	if (!Array.isArray(value)) throw new Error('Invalid crate metadata array');
	return value.map(string);
}
function optionalString(value: unknown): string | null {
	return value === undefined ? null : string(value);
}
function bool(value: unknown, fallback: boolean): boolean {
	if (value === undefined) return fallback;
	if (typeof value !== 'boolean') throw new Error('Invalid crate dependency flag');
	return value;
}
function readMember(archive: Buffer, version: string, member: string): string {
	const result = Bun.spawnSync(['tar', '-xOzf', '-', `${packageName}-${version}/${member}`], {
		stdin: archive, stdout: 'pipe', stderr: 'pipe', maxBuffer: 1024 * 1024,
	});
	if (result.exitCode !== 0) throw new Error('Certified crate metadata member is missing');
	return new TextDecoder('utf-8', { fatal: true }).decode(result.stdout);
}
export function crateSha256(archive: Buffer): string {
	return createHash('sha256').update(archive).digest('hex');
}
function dependencies(manifest: Table, target: string | null) {
	return Object.entries({ dependencies: 'normal', 'dev-dependencies': 'dev', 'build-dependencies': 'build' }).flatMap(([key, kind]) =>
		Object.entries(manifest[key] === undefined ? {} : table(manifest[key])).map(([alias, specification]) => {
			const dep = typeof specification === 'string' ? { version: specification } : table(specification);
			if (dep.path !== undefined || dep.git !== undefined || dep.registry !== undefined || dep['registry-index'] !== undefined) throw new Error('Crate contains an unsupported dependency source');
			const name = dep.package === undefined ? alias : string(dep.package);
			return {
				name, version_req: string(dep.version), features: strings(dep.features), optional: bool(dep.optional, false),
				default_features: bool(dep['default-features'], true), target, kind, registry: null,
				explicit_name_in_toml: name === alias ? null : alias,
			};
		}));
}

/** Cargo Registry Web API publish payload, preserving the certified compressed bytes. */
export function cratePublishBody(archive: Buffer, version: string, expectedSha256: string): Buffer {
	if (!versionPattern.test(version) || archive.length === 0 || archive.length > maxArchiveBytes || crateSha256(archive) !== expectedSha256)
		throw new Error('Certified crate bytes or identity disagree');
	const manifest = table(Bun.TOML.parse(readMember(archive, version, 'Cargo.toml')));
	const pkg = table(manifest.package);
	if (pkg.name !== packageName || pkg.version !== version || pkg.license !== 'BSD-3-Clause') throw new Error('Certified crate package metadata disagrees');
	if (pkg.publish === false || Array.isArray(pkg.publish) && !pkg.publish.includes('crates-io')) throw new Error('Crate manifest prohibits crates.io');
	const readmeFile = optionalString(pkg.readme);
	if (readmeFile && !/^[A-Za-z0-9._-]+$/u.test(readmeFile)) throw new Error('Unsupported crate README path');
	const features = Object.fromEntries(Object.entries(manifest.features === undefined ? {} : table(manifest.features)).map(([key, value]) => [key, strings(value)]));
	const targets = manifest.target === undefined ? {} : table(manifest.target);
	const metadata = Buffer.from(JSON.stringify({
		name: packageName, vers: version,
		deps: [...dependencies(manifest, null), ...Object.entries(targets).flatMap(([target, value]) => dependencies(table(value), target))],
		features, authors: strings(pkg.authors), description: string(pkg.description),
		documentation: optionalString(pkg.documentation), homepage: optionalString(pkg.homepage),
		readme: readmeFile ? readMember(archive, version, readmeFile) : null, readme_file: readmeFile,
		keywords: strings(pkg.keywords), categories: strings(pkg.categories),
		license: pkg.license, license_file: optionalString(pkg['license-file']), repository: optionalString(pkg.repository),
		badges: manifest.badges ?? {}, links: optionalString(pkg.links), rust_version: optionalString(pkg['rust-version']),
	}));
	const metaLength = Buffer.alloc(4);
	const archiveLength = Buffer.alloc(4);
	metaLength.writeUInt32LE(metadata.length);
	archiveLength.writeUInt32LE(archive.length);
	return Buffer.concat([metaLength, metadata, archiveLength, archive]);
}

export async function inspectPublicCrate(version: string, sha256: string, request: typeof fetch = fetch) {
	if (!versionPattern.test(version)) throw new Error('Invalid crate version');
	const response = await request(indexUrl, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
	if (response.status === 404) return { exists: false, matching: false };
	if (!response.ok) throw new Error('Public crate index unavailable');
	const rows = (await response.text()).trim().split('\n').map(line => table(JSON.parse(line)));
	if (!rows.length || rows.some(row => row.name !== packageName || typeof row.vers !== 'string')) throw new Error('Invalid public crate index');
	const matching = rows.filter(row => row.vers === version);
	if (!matching.length) return { exists: true, matching: false };
	if (matching.length !== 1 || matching[0]!.cksum !== sha256 || matching[0]!.yanked !== false) throw new Error('Public crate version conflicts with the certified archive');
	const archive = await request(`https://static.crates.io/crates/${packageName}/${packageName}-${version}.crate`, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
	if (!archive.ok || crateSha256(Buffer.from(await archive.arrayBuffer())) !== sha256) throw new Error('Public crate bytes conflict with the certified archive');
	return { exists: true, matching: true };
}

export async function publishCertifiedCrate(archive: Buffer, version: string, sha256: string, mode: Mode, token: string,
	request: typeof fetch = fetch, sleep: (ms: number) => Promise<void> = Bun.sleep) {
	const payload = cratePublishBody(archive, version, sha256);
	const prior = await inspectPublicCrate(version, sha256, request);
	if (prior.matching) return { changed: false, version, sha256 };
	if ((mode === 'bootstrap' && prior.exists) || (mode === 'oidc' && !prior.exists)) throw new Error('Publication mode disagrees with public crate ownership state');
	if (!token || /[\r\n]/u.test(token)) throw new Error('Crate publication credential is unavailable');
	const response = await request(publishUrl, { method: 'PUT', redirect: 'error', signal: AbortSignal.timeout(120_000),
		headers: { Authorization: token, 'Content-Type': 'application/octet-stream', Accept: 'application/json', 'User-Agent': 'YamPdf-release-workflow' }, body: new Uint8Array(payload) });
	if (!response.ok || table(await response.json()).errors !== undefined) throw new Error('Crates.io rejected publication; check registry ownership and credential configuration');
	for (let attempt = 0; attempt < 12; attempt++) {
		if ((await inspectPublicCrate(version, sha256, request)).matching) return { changed: true, version, sha256 };
		await sleep(5000);
	}
	throw new Error('Crates.io visibility is pending; retry exact publication after index propagation');
}
