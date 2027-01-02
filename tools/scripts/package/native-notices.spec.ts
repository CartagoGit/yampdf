import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { NATIVE_NOTICE_PATHS } from '../../../libs/native/platform-package.service.ts';
import { nativeNoticeMembers, stageNativeNoticeMembers, verifyNativeNoticeArchive, type LockedCargoGraph } from './native-notices.service.ts';
import { mapPackageCargoPaths } from './native-package-cargo.service.ts';

const registry = 'registry+https://github.com/rust-lang/crates.io-index';

function fixture(root: string) {
	const name = 'notice-example';
	const version = '1.2.3';
	const stem = `${name}-${version}`;
	const sources = join(root, 'registry/src/test-registry');
	const source = join(sources, stem);
	const cache = join(root, 'registry/cache/test-registry');
	const archive = join(cache, `${stem}.crate`);
	mkdirSync(source, { recursive: true });
	mkdirSync(cache, { recursive: true });
	writeFileSync(join(source, 'LICENSE'), 'Synthetic license notice\n');
	writeFileSync(join(source, 'Cargo.toml'), '[package]\n');
	execFileSync('tar', ['-czf', archive, '-C', sources, stem]);
	const checksum = createHash('sha256').update(readFileSync(archive)).digest('hex');
	const manifest = join(root, 'Cargo.toml');
	writeFileSync(join(root, 'Cargo.lock'), `[[package]]\nname = "${name}"\nversion = "${version}"\nsource = "${registry}"\nchecksum = "${checksum}"\n`);
	const graph: LockedCargoGraph = {
		packages: [
			{ id: 'target', name, version, license: 'MPL-2.0', source: registry, manifest_path: join(source, 'Cargo.toml') },
			{ id: 'dev', name: 'dev-only', version, license: 'MPL-2.0', source: registry, manifest_path: 'unused' },
		],
		resolve: { root: 'root', nodes: [
			{ id: 'root', deps: [
				{ name, pkg: 'target', dep_kinds: [{ kind: null }] },
				{ name: 'dev', pkg: 'dev', dep_kinds: [{ kind: 'dev' }] },
			] },
			{ id: 'target', deps: [] },
		] },
	};
	return { manifest, graph, stem, archive, checksum };
}

test('native archive notice matches locked identity, source bytes and license', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf notices '));
	try {
		const { manifest, graph, stem, archive, checksum } = fixture(root);
		const notices = nativeNoticeMembers(manifest, graph);
		const source = `${NATIVE_NOTICE_PATHS.directory}/${stem}/${stem}.crate`;
		const license = `${NATIVE_NOTICE_PATHS.directory}/${stem}/LICENSE`;
		expect(notices.size).toBe(4);
		expect(notices.get(source)).toEqual(readFileSync(archive));
		expect(notices.get(license)?.toString()).toBe('Synthetic license notice\n');
		expect(notices.get(NATIVE_NOTICE_PATHS.readme)?.toString()).toContain(`(${source})`);
		expect(JSON.parse(notices.get(NATIVE_NOTICE_PATHS.inventory)!.toString()).notices[0]).toMatchObject({
			name: 'notice-example', version: '1.2.3', license: 'MPL-2.0', sourcePath: source, sourceSha256: checksum,
		});
		const staged = join(root, 'package');
		stageNativeNoticeMembers(staged, notices);
		const projectLicense = Buffer.from('Synthetic YamPdf project license\n');
		const licenseFile = join(staged, 'LICENSE');
		writeFileSync(licenseFile, projectLicense);
		const tarball = join(root, 'worker.tar.gz');
		const pack = () => execFileSync('tar', ['-czf', tarball, '-C', root, 'package']);
		pack();
		expect(() => verifyNativeNoticeArchive(tarball, 'package', notices, projectLicense)).not.toThrow();
		const extraNotice = join(staged, NATIVE_NOTICE_PATHS.directory, 'unexpected.LICENSE');
		writeFileSync(extraNotice, 'not part of the locked notice inventory');
		pack();
		expect(() => verifyNativeNoticeArchive(tarball, 'package', notices, projectLicense)).toThrow('Unexpected native source notice');
		rmSync(extraNotice);
		writeFileSync(licenseFile, 'unexpected project license');
		pack();
		expect(() => verifyNativeNoticeArchive(tarball, 'package', notices, projectLicense)).toThrow('project LICENSE bytes');
		writeFileSync(licenseFile, projectLicense);
		const duplicate = join(root, 'duplicate.tar');
		execFileSync('tar', ['-cf', duplicate, '-C', root, 'package']);
		writeFileSync(join(staged, source), '');
		execFileSync('tar', ['-rf', duplicate, '-C', root, `package/${source}`]);
		writeFileSync(tarball, gzipSync(readFileSync(duplicate)));
		expect(() => verifyNativeNoticeArchive(tarball, 'package', notices, projectLicense)).toThrow('Expected exactly one native source notice');
		writeFileSync(join(staged, source), 'not the original dependency source');
		execFileSync('tar', ['-czf', tarball, '-C', root, 'package']);
		expect(() => verifyNativeNoticeArchive(tarball, 'package', notices, projectLicense)).toThrow('do not match the locked graph');
		writeFileSync(archive, 'mutated Cargo cache');
		expect(() => nativeNoticeMembers(manifest, graph)).toThrow('Locked source checksum mismatch');
	} finally {
		rmSync(root, { force: true, recursive: true });
	}
});

test('toolbox metadata resolves the same locked source and notice bytes as the host registry', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-toolbox-notices-'));
	try {
		const workspace = join(root, 'build');
		const { manifest, graph, stem, archive } = fixture(join(workspace, 'cargo'));
		const dependency = graph.packages[0]!;
		const projected: LockedCargoGraph = {
			...graph,
			packages: [
				{ id: 'root', name: 'yampdf', version: '1.0.0', license: null, source: null, manifest_path: '/work/Cargo.toml' },
				{ ...dependency, manifest_path: `/build/cargo/registry/src/test-registry/${stem}/Cargo.toml` },
			],
		};
		const mapped = mapPackageCargoPaths(projected, manifest, workspace);
		expect(mapped.packages[0]?.manifest_path).toBe(manifest);
		expect(mapped.packages[1]?.manifest_path).toBe(dependency.manifest_path);
		expect(mapped.resolve).toEqual(projected.resolve);
		expect(nativeNoticeMembers(manifest, mapped)).toEqual(nativeNoticeMembers(manifest, graph));
		const original = projected.packages[1]!.manifest_path;
		symlinkSync('test-registry', join(workspace, 'cargo/registry/src/alias'));
		for (const path of [dependency.manifest_path, '/work/Cargo.toml', original.replace(stem, 'other-1.0.0'),
			original.replace('test-registry', '..'), original.replace('test-registry', 'alias')]) {
			projected.packages[1]!.manifest_path = path;
			expect(() => mapPackageCargoPaths(projected, manifest, workspace)).toThrow('Cargo');
		}
		writeFileSync(archive, 'modified source');
		expect(() => nativeNoticeMembers(manifest, mapped)).toThrow('checksum mismatch');
	} finally { rmSync(root, { recursive: true, force: true }); }
});

test('empty source notice policy selection produces deterministic documentation', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf empty notices '));
	try {
		const { manifest, graph } = fixture(root);
		graph.packages[0]!.license = 'MIT';
		expect([...nativeNoticeMembers(manifest, graph).keys()]).toEqual([NATIVE_NOTICE_PATHS.readme, NATIVE_NOTICE_PATHS.inventory]);
	} finally {
		rmSync(root, { force: true, recursive: true });
	}
});
