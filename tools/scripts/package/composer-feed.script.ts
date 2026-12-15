import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import components from '../../../releases/components.json';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { verifyRegistryReceipt } from './registry-candidate.script.ts';

const packageName = 'yampdf/yampdf';

function feedUrl(value: string): URL {
	const url = new URL(value);
	const localHttp = url.protocol === 'http:' && url.hostname === '127.0.0.1';
	if ((!localHttp && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash) {
		throw new Error('Expected an HTTPS Composer repository URL (loopback HTTP is supported for rehearsal)');
	}
	if (!url.pathname.endsWith('/')) url.pathname += '/';
	return url;
}

async function prepareEntry(directory: string, base: URL) {
	const provenance = await Bun.file(join(directory, 'provenance.json')).json();
	const { component, version, commit, tag } = provenance ?? {};
	if (component !== 'php' || typeof version !== 'string' || !tryParseVersion(version)
		|| typeof commit !== 'string' || !/^[a-f0-9]{40}$/u.test(commit)
		|| tag !== `${components.components.php.tagPrefix}${version}`) {
		throw new Error('Expected certified PHP release provenance');
	}
	const receipt = await verifyRegistryReceipt(directory, { component, version, commit },
		await Bun.file(join(directory, 'receipt.json')).json());
	const [archive] = receipt.artifacts;
	if (receipt.artifacts.length !== 1 || !archive || extname(archive.file) !== '.zip') {
		throw new Error('Expected one certified Composer ZIP');
	}
	const path = resolve(directory, archive.file);
	const manifest = JSON.parse(execFileSync('unzip', ['-p', path, 'composer.json'], {
		encoding: 'utf8', maxBuffer: 64 * 1024, timeout: 10_000,
	}));
	if (manifest?.name !== packageName || manifest.version !== version) {
		throw new Error('Composer ZIP manifest differs from the certified release');
	}
	const filename = `yampdf-${version}.zip`;
	return { version, commit, filename, path, archive, manifest, url: new URL(`dist/${filename}`, base).href };
}

export async function stageComposerFeed(output: string, baseUrl: string, candidates: readonly string[]): Promise<void> {
	if (candidates.length === 0) throw new Error('Provide at least one certified PHP candidate directory');
	const base = feedUrl(baseUrl);
	const entries = new Map<string, Awaited<ReturnType<typeof prepareEntry>>>();
	for (const directory of candidates) {
		const entry = await prepareEntry(directory, base);
		const previous = entries.get(entry.version);
		if (previous && (previous.commit !== entry.commit || previous.archive.sha256 !== entry.archive.sha256)) {
			throw new Error(`Conflicting certified Composer candidates for ${entry.version}`);
		}
		entries.set(entry.version, entry);
	}

	await mkdir(output);
	await mkdir(join(output, 'dist'));
	const versions: Record<string, unknown> = {};
	const checksums: string[] = [];
	for (const entry of [...entries.values()].sort((a, b) => a.version.localeCompare(b.version))) {
		const { version } = entry;
		const destination = join(output, 'dist', entry.filename);
		await copyFile(entry.path, destination);
		const bytes = await Bun.file(destination).arrayBuffer();
		const sha256 = createHash('sha256').update(new Uint8Array(bytes)).digest('hex');
		if (sha256 !== entry.archive.sha256) throw new Error(`Composer ZIP changed during staging for ${version}`);
		const shasum = createHash('sha1').update(new Uint8Array(bytes)).digest('hex');
		versions[version] = {
			...entry.manifest,
			dist: { type: 'zip', url: entry.url, reference: entry.commit, shasum },
		};
		checksums.push(`${sha256}  dist/${entry.filename}`);
	}
	await writeFile(join(output, 'SHA256SUMS'), `${checksums.join('\n')}\n`);
	await writeFile(join(output, 'packages.json'), `${JSON.stringify({ packages: { [packageName]: versions } }, null, 2)}\n`);
}

if (import.meta.main) {
	const [output, baseUrl, ...candidates] = process.argv.slice(2);
	if (!output || output === '--help') {
		console.log('Usage: composer-feed.script.ts OUTPUT_DIRECTORY HTTPS_FEED_URL CANDIDATE_DIRECTORY...');
	} else {
		if (!baseUrl) throw new Error('Provide the URL where the Composer feed will be hosted');
		await stageComposerFeed(output, baseUrl, candidates);
	}
}
