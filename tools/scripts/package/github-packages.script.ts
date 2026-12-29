#!/usr/bin/env bun
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const repository = 'CartagoGit/yampdf';
const channels = {
	java: { registry: 'maven-central', name: 'io.github.cartagogit:yampdf-java', type: 'maven', id: 'io.github.cartagogit.yampdf-java' },
	dotnet: { registry: 'nuget.org', name: 'YamPdf', type: 'nuget', id: 'YamPdf' },
	ruby: { registry: 'rubygems', name: 'yampdf', type: 'rubygems', id: 'yampdf' },
} as const;
type Channel = keyof typeof channels;
interface Archive { name?: string; bytes: number; sha256: string }
interface Receipt {
	package: string; registry: string; version: string; componentTag: string; projectTag: string; commit: string;
	publicProofSha256: string; publicConsumer: object; archives?: Archive[]; publicArchive?: Archive;
}

export function artifacts(channel: Channel, receipt: Receipt, published: string) {
	const { version, publicArchive } = receipt;
	const expected = channels[channel];
	if (!expected || expected.registry !== receipt.registry || expected.name !== receipt.package
		|| !/^\d+\.\d+\.\d+$/u.test(version) || version !== published
		|| receipt.componentTag !== channel + '/v' + version || !/^v\d+\.\d+\.\d+$/u.test(receipt.projectTag)
		|| !/^[0-9a-f]{40}$/u.test(receipt.commit) || !receipt.publicConsumer
		|| !/^[0-9a-f]{64}$/u.test(receipt.publicProofSha256)) throw new Error('Unverified primary publication');
	const base = 'yampdf-java-' + version;
	const names = channel === 'java' ? ['.jar', '.pom', '-sources.jar', '-javadoc.jar'].map(suffix => base + suffix)
		: [channel === 'ruby' ? 'yampdf-' + version + '.gem' : 'yampdf.' + version + '.nupkg'];
	const origin = channel === 'java' ? 'https://repo.maven.apache.org/maven2/io/github/cartagogit/yampdf-java/' + version
		: channel === 'ruby' ? 'https://rubygems.org/gems' : 'https://api.nuget.org/v3-flatcontainer/yampdf/' + version;
	return names.map(name => {
		const archive = channel === 'java' ? receipt.archives?.find(entry => entry.name === name) : publicArchive;
		if (!archive || (archive.name && archive.name !== name) || !/^[0-9a-f]{64}$/u.test(archive.sha256)
			|| !Number.isSafeInteger(archive.bytes) || archive.bytes < 1) throw new Error('Invalid archive receipt for ' + name);
		return { ...archive, name, url: origin + '/' + name };
	});
}

export function checkBytes(bytes: Uint8Array, archive: Archive) {
	if (bytes.length !== archive.bytes || createHash('sha256').update(bytes).digest('hex') !== archive.sha256) {
		throw new Error('Public archive differs from the verified receipt');
	}
}

export function assertPublicMirror(metadata: { repository?: { full_name: string } | null; visibility?: string }) {
	if (metadata.repository?.full_name !== repository) throw new Error('Package not linked to the source repository');
	if (metadata.visibility !== 'public') throw new Error('Set package visibility to public in GitHub Packages before retrying');
}

async function linked(channel: Channel, version: string, token: string) {
	const { type, id } = channels[channel];
	const endpoint = 'https://api.github.com/users/CartagoGit/packages/' + type + '/' + id;
	const headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
	const response = await fetch(endpoint, { headers, redirect: 'error' });
	if (response.status === 404) return false;
	if (!response.ok) throw new Error('Package lookup failed ' + response.status);
	assertPublicMirror(await response.json());
	console.log(channel, version, 'public');
	const versions = await fetch(endpoint + '/versions?per_page=100', { headers, redirect: 'error' });
	if (!versions.ok) throw new Error('Version lookup failed ' + versions.status);
	return (await versions.json() as { name: string }[]).some(row => row.name === version);
}

async function run(channel: Channel, directory: string, mode: string) {
	const state = JSON.parse(readFileSync('releases/state.json', 'utf8'));
	const receipt: Receipt = state.publicationReceipts[channel];
	const entries = artifacts(channel, receipt, state.published[channel]);
	const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();
	for (const tag of [receipt.componentTag, receipt.projectTag]) {
		const ref = 'refs/tags/' + tag;
		if (git('cat-file', '-t', ref) !== 'tag' || git('rev-parse', ref + '^{commit}') !== receipt.commit) throw new Error('Tag identity mismatch');
	}
	git('merge-base', '--is-ancestor', receipt.commit, 'origin/main');
	if (mode !== 'verify') {
		const token = process.env.GH_TOKEN;
		if (!token || process.env.GITHUB_REPOSITORY !== repository || process.env.GITHUB_REF !== 'refs/heads/develop') throw new Error('Expected canonical Actions context');
		if (mode === 'confirm') {
			for (let attempt = 0; attempt < 12; attempt++) {
				if (await linked(channel, receipt.version, token)) return;
				await Bun.sleep(5000);
			}
			throw new Error('Package version not visible on the linked repository');
		}
		if (mode !== 'stage') throw new Error('Unknown action');
		if (await linked(channel, receipt.version, token)) return;
	}
	for (const entry of entries) {
		const response = await fetch(entry.url, { signal: AbortSignal.timeout(30000) });
		if (!response.ok) throw new Error(entry.name + ' returned ' + response.status);
		const bytes = new Uint8Array(await response.arrayBuffer());
		checkBytes(bytes, entry);
		if (mode === 'stage') writeFileSync(join(directory, entry.name), bytes, { flag: 'wx' });
		console.log(entry.name, entry.sha256);
	}
	if (mode === 'stage') writeFileSync(process.env.GITHUB_OUTPUT!, 'version=' + receipt.version + '\n', { flag: 'a' });
}

if (import.meta.main) await run(process.argv[2] as Channel, process.argv[3]!, process.argv[4] ?? 'verify');
