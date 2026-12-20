import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ROOT } from '../release/engine/git.helper.ts';
import { buildDeterministicPythonArchives } from './python-archive-builder.service.ts';

const digest = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const buildAvailable = Bun.which('python3') && Bun.spawnSync(['python3', '-m', 'build', '--version']).exitCode === 0;
const epoch = 1760000000;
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
			const binding = join(ROOT, 'product/yampdf/bindings/python');
			for (const file of ['src', 'pyproject.toml', 'README.md']) cpSync(join(binding, file), join(source, file), { recursive: true });
			copyFileSync(join(ROOT, 'LICENSE'), join(source, 'LICENSE'));
			copyFileSync(join(ROOT, 'product/yampdf/bindings/go/worker-assets.json'), join(source, 'src/yampdf/worker-assets.json'));
			retimeTree(source, epoch + 1000 + index * 3600);
			const files = buildDeterministicPythonArchives(source, staged, epoch);
			execFileSync('python3', ['-m', 'twine', 'check', '--strict', ...files], { cwd: staged, stdio: 'pipe', timeout: 30_000 });
			const archives = files.map(file => ({ file, bytes: statSync(join(staged, file)).size, sha256: digest(join(staged, file)) }));
			// RECORD still attests the unchanged payload, and the certified manifest is present in both formats.
			execFileSync('python3', ['-c', String.raw`
import base64,csv,hashlib,io,pathlib,sys,tarfile,zipfile
wheel,sdist,manifest=sys.argv[1:]
expected=pathlib.Path(manifest).read_bytes()
with zipfile.ZipFile(wheel) as archive:
    assert archive.read('yampdf/worker-assets.json') == expected
    record=next(name for name in archive.namelist() if name.endswith('.dist-info/RECORD'))
    for name,checksum,size in csv.reader(io.StringIO(archive.read(record).decode())):
        if not checksum: continue
        data=archive.read(name)
        assert len(data)==int(size)
        assert checksum=='sha256='+base64.urlsafe_b64encode(hashlib.sha256(data).digest()).decode().rstrip('=')
with tarfile.open(sdist,'r:gz') as archive:
    member=next(member for member in archive.getmembers() if member.name.endswith('/src/yampdf/worker-assets.json'))
    assert archive.extractfile(member).read()==expected
`, files[0], files[1], join(source, 'src/yampdf/worker-assets.json')], { cwd: staged, stdio: 'pipe', timeout: 30_000 });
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
