import { afterEach, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stageNativeCandidates } from './native-sdk-candidates.script.ts';

const roots: string[] = [];
afterEach(() => {
	for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture() {
	const root = mkdtempSync(join(tmpdir(), 'native candidates '));
	roots.push(root);
	const version = '1.2.3';
	const commit = 'a'.repeat(40);
	const bytes = Buffer.from('synthetic SDK');
	const sha256 = createHash('sha256').update(bytes).digest('hex');
	const name = `yampdf-native-sdk-linux-x64-glibc-${version}.tar.gz`;
	const archive = join(root, name);
	writeFileSync(archive, bytes);
	const receipt = {
		schemaVersion: 1, kind: 'verified-native-sdk-publication', version, componentTag: `core/v${version}`,
		commit, target: 'linux-x64-glibc', archive: { name, bytes: bytes.length, sha256 },
		sbomSha256: sha256, publicEvidenceSha256: sha256, consumers: ['c99', 'c++11'],
		attestationBundleSha256: { [name]: sha256, [name + '.sha256']: sha256, [name + '.evidence.json']: sha256 },
	};
	const ledger = {
		components: { core: { releasedVersion: version, releasedCommit: commit } },
		nativeSdkPublications: { [version]: receipt },
	};
	const directory = join(root, 'yampdf');
	return { directory, bytes, sha256, archive, name, receipt, ledger, stage: () => stageNativeCandidates(archive, directory, ledger) };
}

test('one verified archive supplies both local recipes and an exact installation digest', () => {
	const { directory, bytes, sha256, name, stage } = fixture();
	stage();
	const text = (file: string) => readFileSync(join(directory, file), 'utf8');
	expect(JSON.parse(text('vcpkg.json'))).toMatchObject({ 'version-semver': '1.2.3', supports: 'linux & x64 & !static' });
	expect(text('conanfile.py')).toContain('version = "1.2.3"');
	expect(text('conanfile.py')).toContain(name);
	expect(text('install.cmake')).toContain(sha256);
	expect(text('install.cmake')).toContain(name);
	expect(text('portfile.cmake')).toContain('install.cmake');
	expect(stage).toThrow();
	expect(readFileSync(join(directory, name))).toEqual(bytes);
});

test('missing, unpaired, or stale publication receipts cannot stage a local port', () => {
	const { directory, ledger, receipt, stage } = fixture();
	receipt.consumers.pop();
	expect(stage).toThrow('verified C99 and C++11');
	receipt.consumers.push('c++11');
	receipt.commit = 'b'.repeat(40);
	expect(stage).toThrow('verified C99 and C++11');
	ledger.components.core.releasedVersion = '1.2.4';
	expect(stage).toThrow('verified C99 and C++11');
	expect(existsSync(directory)).toBe(false);
});

test('reject changed, truncated and indirect SDK inputs before creating a candidate', () => {
	const { archive, bytes, directory, stage } = fixture();
	writeFileSync(archive, Buffer.alloc(bytes.length));
	expect(stage).toThrow('differ from the verified release');
	writeFileSync(archive, bytes.subarray(1));
	expect(stage).toThrow('byte length');
	rmSync(archive);
	writeFileSync(archive + '.original', bytes);
	symlinkSync(archive + '.original', archive);
	expect(stage).toThrow('filename and byte length');
	expect(existsSync(directory)).toBe(false);
});
