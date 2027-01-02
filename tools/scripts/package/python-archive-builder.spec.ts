import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ROOT } from '../release/engine/git.helper.ts';
import { projectPackageReadme, projectPythonPackageManifest, verifyPythonPackageMetadata } from './package-source-link.service.ts';
import { buildDeterministicPythonArchives, checkPythonArchives } from './python-archive-builder.service.ts';

const digest = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const buildAvailable = Bun.which('python3') && Bun.spawnSync(['python3', '-m', 'build', '--version']).exitCode === 0;
const epoch = 1760000000;
const sdkPath = 'product/yampdf/bindings/python';
const commit = 'a'.repeat(40);
function retimeTree(path: string, timestamp: number) {
	if (statSync(path).isDirectory()) for (const name of readdirSync(path)) retimeTree(join(path, name), timestamp);
	utimesSync(path, timestamp, timestamp);
}

test.skipIf(!buildAvailable)('two fresh Python SDK builds have byte-identical wheel and sdist despite different paths and mtimes', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-python-reproducible-'));
	try {
		const results = ['first', 'second'].map((name, index) => {
			const directory = join(root, name);
			const source = join(directory, 'source'), staged = join(directory, 'dist');
			mkdirSync(source, { recursive: true }); mkdirSync(staged);
			const binding = join(ROOT, sdkPath);
			for (const file of ['src', 'pyproject.toml', 'README.md']) cpSync(join(binding, file), join(source, file), { recursive: true });
			copyFileSync(join(ROOT, 'LICENSE'), join(source, 'LICENSE'));
			copyFileSync(join(ROOT, 'product/yampdf/bindings/go/worker-assets.json'), join(source, 'src/yampdf/worker-assets.json'));
			const readmePath = join(source, 'README.md');
			const manifestPath = join(source, 'pyproject.toml');
			const projected = projectPackageReadme(readFileSync(readmePath, 'utf8'), sdkPath, commit);
			writeFileSync(readmePath, projected);
			writeFileSync(manifestPath, projectPythonPackageManifest(readFileSync(manifestPath, 'utf8'), sdkPath, commit));
			retimeTree(source, epoch + 1000 + index * 3600);
			const files = buildDeterministicPythonArchives(source, staged, epoch);
			checkPythonArchives(staged, files);
			const archives = files.map(file => ({ file, bytes: statSync(join(staged, file)).size, sha256: digest(join(staged, file)) }));
			// RECORD still attests the unchanged payload, and the certified manifest is present in both formats.
			const wheelMetadata = execFileSync('python3', ['-c', String.raw`
import base64,csv,email,hashlib,io,pathlib,sys,tarfile,zipfile
wheel,sdist,source=sys.argv[1:]
source=pathlib.Path(source)
expected=(source/'src/yampdf/worker-assets.json').read_bytes()
license_bytes=(source/'LICENSE').read_bytes()
def check_metadata(raw):
    metadata=email.message_from_bytes(raw)
    assert metadata.get_all('License-Expression')==['BSD-3-Clause']
    assert metadata.get_all('License-File')==['LICENSE']
    assert metadata['Requires-Python']=='>=3.8'
    assert not metadata.get_all('Requires-Dist')
with zipfile.ZipFile(wheel) as archive:
    assert archive.read('yampdf/worker-assets.json') == expected
    metadata,=[name for name in archive.namelist() if name.endswith('.dist-info/METADATA')]
    wheel_metadata=archive.read(metadata)
    check_metadata(wheel_metadata)
    license_name,=[name for name in archive.namelist() if name.endswith('.dist-info/licenses/LICENSE')]
    assert archive.read(license_name)==license_bytes
    record=next(name for name in archive.namelist() if name.endswith('.dist-info/RECORD'))
    for name,checksum,size in csv.reader(io.StringIO(archive.read(record).decode())):
        if not checksum: continue
        data=archive.read(name)
        assert len(data)==int(size)
        assert checksum=='sha256='+base64.urlsafe_b64encode(hashlib.sha256(data).digest()).decode().rstrip('=')
with tarfile.open(sdist,'r:gz') as archive:
    def member(name):
        entry,=[item for item in archive.getmembers() if item.name.split('/',1)[-1]==name]
        return archive.extractfile(entry).read()
    assert member('src/yampdf/worker-assets.json')==expected
    assert member('LICENSE')==license_bytes
    assert member('README.md')==(source/'README.md').read_bytes()
    check_metadata(member('PKG-INFO'))
sys.stdout.buffer.write(wheel_metadata)
`, files[0], files[1], source], { cwd: staged, stdio: 'pipe', timeout: 30_000 });
			verifyPythonPackageMetadata(wheelMetadata.toString('utf8'), projected, sdkPath, commit);
			return archives;
		});
		expect(results[0]).toEqual(results[1]);
		console.log(JSON.stringify({ reproduciblePythonArchives: results[0] }));
	} finally { rmSync(root, { recursive: true, force: true }); }
}, 120_000);

test('rejects invalid epochs before invoking provider tooling', () => {
	expect(() => buildDeterministicPythonArchives('/missing', '/missing', 0)).toThrow('timestamp range');
	expect(() => buildDeterministicPythonArchives('/missing', '/missing', 4294967296)).toThrow('timestamp range');
});
