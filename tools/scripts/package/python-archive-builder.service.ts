/** Reproducible provider archives using the toolbox's pinned Python build stack. */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Necessity: Python's archive stdlib preserves exact provider payloads while canonicalizing container metadata. */
const normalizeArchives = String.raw`
import gzip, io, os, pathlib, stat, sys, tarfile, time, zipfile

wheel, sdist, epoch_text = sys.argv[1:]
epoch = int(epoch_text)
stamp = time.gmtime(epoch)[:6]
limit = 64 * 1024 * 1024
max_entries = 8192

def checked_names(names):
    seen = set()
    for name in names:
        path = pathlib.PurePosixPath(name)
        if not name or path.is_absolute() or '..' in path.parts or '\\' in name or path.as_posix() != name.rstrip('/'):
            raise ValueError('Unsafe archive member')
        canonical = path.as_posix()
        if canonical in seen:
            raise ValueError('Duplicate archive member')
        seen.add(canonical)
    if len(seen) > max_entries:
        raise ValueError('Archive member bound exceeded')

def permissions(mode, directory):
    return 0o755 if directory or mode & 0o111 else 0o644

def normalize_zip(path):
    temporary = path + '.normalized'
    try:
        with zipfile.ZipFile(path, 'r') as source, zipfile.ZipFile(temporary, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9, strict_timestamps=True) as target:
            entries = source.infolist()
            checked_names(entry.filename for entry in entries)
            if sum(entry.file_size for entry in entries) > limit:
                raise ValueError('Wheel size bound exceeded')
            # Keep dist-info metadata at the end, and canonicalize order within each group.
            for old in sorted(entries, key=lambda entry: ('.dist-info/' in entry.filename, entry.filename)):
                mode = old.external_attr >> 16
                kind = stat.S_IFMT(mode)
                directory = old.is_dir()
                if kind not in (0, stat.S_IFDIR if directory else stat.S_IFREG):
                    raise ValueError('Unsupported wheel member')
                info = zipfile.ZipInfo(old.filename, date_time=stamp)
                info.create_system = 3
                info.external_attr = ((stat.S_IFDIR if directory else stat.S_IFREG) | permissions(mode, directory)) << 16
                if directory:
                    info.external_attr |= 0x10
                target.writestr(info, source.read(old), compress_type=zipfile.ZIP_STORED if directory else zipfile.ZIP_DEFLATED, compresslevel=9)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)

def normalize_tar(path):
    temporary = path + '.normalized'
    try:
        with tarfile.open(path, 'r:gz') as source, open(temporary, 'xb') as raw:
            entries = source.getmembers()
            checked_names(entry.name for entry in entries)
            if sum(entry.size for entry in entries) > limit:
                raise ValueError('Source distribution size bound exceeded')
            with gzip.GzipFile(filename='', fileobj=raw, mode='wb', compresslevel=9, mtime=epoch) as compressed, tarfile.open(fileobj=compressed, mode='w', format=tarfile.PAX_FORMAT) as target:
                for old in sorted(entries, key=lambda entry: entry.name):
                    if not (old.isfile() or old.isdir()):
                        raise ValueError('Unsupported source distribution member')
                    info = tarfile.TarInfo(old.name)
                    info.type = tarfile.DIRTYPE if old.isdir() else tarfile.REGTYPE
                    info.mode = permissions(old.mode, old.isdir())
                    info.uid = info.gid = 0
                    info.uname = info.gname = ''
                    info.mtime = epoch
                    info.size = old.size if old.isfile() else 0
                    target.addfile(info, source.extractfile(old) if old.isfile() else None)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)

normalize_zip(wheel)
normalize_tar(sdist)
`;

export function buildDeterministicPythonArchives(source: string, staged: string, sourceEpoch: number): readonly [string, string] {
	// Wheel ZIP timestamps have a finite UTC date range and two-second granularity.
	if (!Number.isSafeInteger(sourceEpoch) || sourceEpoch < 315532800 || sourceEpoch > 4294967295)
		throw new Error('Certified Python source epoch is outside the archive timestamp range');
	const environment = { ...process.env, SOURCE_DATE_EPOCH: String(sourceEpoch), PYTHONHASHSEED: '0', TZ: 'UTC', LC_ALL: 'C' };
	const run = (args: string[]) => execFileSync('python3', args, { cwd: source, env: environment, timeout: 120_000, maxBuffer: 8 * 1024 * 1024 });
	run(['-m', 'build', '--no-isolation', '--outdir', staged, source]);
	const files = readdirSync(staged).sort();
	const wheel = files.find(file => file.endsWith('-py3-none-any.whl'));
	const sdist = files.find(file => file.endsWith('.tar.gz'));
	if (files.length !== 2 || !wheel || !sdist) throw new Error('Expected exactly a portable wheel and a source distribution');
	run(['-c', normalizeArchives, join(staged, wheel), join(staged, sdist), String(sourceEpoch)]);
	return [wheel, sdist];
}

/** Use the same metadata parser in the toolbox that admits the eventual registry upload. */
export function checkPythonArchives(directory: string, files: readonly string[]): void {
	const publisher = '/opt/yampdf-publisher/bin/python';
	execFileSync(existsSync(publisher) ? publisher : 'python3', ['-m', 'twine', 'check', '--strict', ...files],
		{ cwd: directory, timeout: 30_000, maxBuffer: 1024 * 1024 });
}
