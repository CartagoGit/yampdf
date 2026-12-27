import { parseTagArguments, writeVerifiedTags } from '../tag.script.ts';
import { readFileSync } from 'node:fs';
import { expect, test } from 'bun:test';
import { runRelease, type CommandRunner } from '../../release.script.ts';
import { githubRepository, publishReleaseNotices, type ReleaseNotice } from '../release-publication.service.ts';

const revision = 'a'.repeat(40);
const tagObject = 'b'.repeat(40);
const project: ReleaseNotice = { tag: 'v0.15.0', revision, title: 'YamPdf v0.15.0', body: '## Changes\n\n- A validated change.', prerelease: true };
const component: ReleaseNotice = { ...project, tag: 'preview/v0.2.2', title: 'YamPdf Preview v0.2.2' };
const advertisement = `${tagObject}\trefs/tags/${project.tag}\n${revision}\trefs/tags/${project.tag}^{}\n${revision}\trefs/tags/${component.tag}`;

type FixtureRelease = { tag_name: string; name: string; body: string | null; html_url: string; draft: boolean; prerelease: boolean; assets: unknown[] };

function fixture(existing: FixtureRelease[] = [], advertised = advertisement) {
	const changes: string[][] = [];
	const runner: CommandRunner = (command, args) => {
		const output = (stdout: string) => ({ status: 0, stdout, stderr: '' });
		if (command === 'git') return output(advertised);
		if (args[0] === 'api') return output(JSON.stringify([existing]));
		changes.push([...args]);
		const tag = args[2]!;
		const body = readFileSync(args[args.indexOf('--notes-file') + 1]!, 'utf8');
		let release = existing.find((row) => row.tag_name === tag);
		if (args[1] === 'create') {
			release = { tag_name: tag, name: args[args.indexOf('--title') + 1]!, body, html_url: `https://github.com/Test/YamPdf/releases/tag/${tag}`,
				draft: false, prerelease: args.includes('--prerelease'), assets: [] };
			existing.push(release);
		} else if (release) release.body = body;
		return output(release!.html_url);
	};
	return { runner, changes };
}

function existingRelease(body: string | null, draft = false): FixtureRelease {
	return { tag_name: project.tag, name: 'Existing heading', body, html_url: 'https://github.com/Test/YamPdf/releases/tag/v0.15.0', draft, prerelease: true, assets: [] };
}

test('dry run verifies peeled tags without changing provider metadata', async () => {
	const { runner, changes } = fixture();
	const result = await publishReleaseNotices(runner, '.', 'Test/YamPdf', [project, component], false);
	expect(result.map((entry) => entry.action)).toEqual(['would-create', 'would-create']);
	expect(changes).toEqual([]);
});

test('publication refuses a substituted annotated tag object even at the same commit', async () => {
	const replacement = 'c'.repeat(40);
	const { runner, changes } = fixture([], advertisement.replace(tagObject, replacement));
	await expect(publishReleaseNotices(runner, '.', 'Test/YamPdf', [{ ...project, tagObject }], true))
		.rejects.toThrow('Origin tag object for v0.15.0 changed since planning');
	expect(changes).toEqual([]);
});

test('creates only metadata for verified existing tags and retries without duplicate releases', async () => {
	const { runner, changes } = fixture();
	const args = [runner, '.', 'Test/YamPdf', [project, component], true] as const;
	expect((await publishReleaseNotices(...args)).map((entry) => entry.action)).toEqual(['created', 'created']);
	expect((await publishReleaseNotices(...args)).map((entry) => entry.action)).toEqual(['existing', 'existing']);
	expect(changes).toHaveLength(2);
	for (const command of changes) expect(command).toEqual([
		'release', 'create', expect.any(String), '--repo', 'Test/YamPdf', '--notes-file', expect.any(String),
		'--verify-tag', '--title', expect.any(String), '--latest=false', '--prerelease',
	]);
});

test('fills empty notes and keeps existing nonempty notes, title, and release properties', async () => {
	const saved = existingRelease(null);
	const { runner, changes } = fixture([saved]);
	expect((await publishReleaseNotices(runner, '.', 'Test/YamPdf', [project], true))[0]?.action).toBe('filled');
	expect(saved.name).toBe('Existing heading');
	expect(saved.body).toBe(`${project.body}\n`);
	saved.body = 'Manually maintained notes.';
	expect((await publishReleaseNotices(runner, '.', 'Test/YamPdf', [project], true))[0]?.action).toBe('existing');
	expect(saved.body).toBe('Manually maintained notes.');
	expect(changes).toHaveLength(1);
});

test('refuses mismatched tags and existing drafts before any release changes', async () => {
	const { runner, changes } = fixture([existingRelease(null, true)]);
	await expect(publishReleaseNotices(runner, '.', 'Test/YamPdf', [component, project], true)).rejects.toThrow('existing draft');
	await expect(publishReleaseNotices(runner, '.', 'Test/YamPdf', [{ ...component, revision: tagObject }], true)).rejects.toThrow('does not resolve');
	expect(changes).toEqual([]);
});

test.each(['0.1.9', '0.2.0-alpha.10', '0.2.0-beta.2'])('Go module %s uses the peeled ref and preserves metadata on retry', async (version) => {
	const go = { ...component, tag: `product/yampdf/bindings/go/v${version}`, title: `YamPdf Go module v${version}` };
	const tagRef = `refs/tags/${go.tag}`;
	const { runner, changes } = fixture([], `${advertisement}\n${tagObject}\t${tagRef}\n${revision}\t${tagRef}^{}`);
	await expect(publishReleaseNotices(runner, '.', 'Test/YamPdf', [{ ...go, revision: tagObject }], true))
		.rejects.toThrow(`Origin tag ${go.tag} does not resolve`);
	expect(changes).toEqual([]);
	expect((await publishReleaseNotices(runner, '.', 'Test/YamPdf', [go], true))[0]?.action).toBe('created');
	expect((await publishReleaseNotices(runner, '.', 'Test/YamPdf', [go], true))[0]?.action).toBe('existing');
	expect(changes.map((call) => call[2])).toEqual([go.tag]);
});

test('resolves repository identity from the project origin', () => {
	expect(githubRepository('git@github.com:Test/YamPdf.git')).toBe('Test/YamPdf');
	expect(githubRepository('https://github.com/Test/YamPdf')).toBe('Test/YamPdf');
	expect(() => githubRepository('https://github.com.example.com/Test/YamPdf')).toThrow();
});


test('resumes safely after a partial provider failure', async () => {
	const { runner, changes } = fixture();
	let failComponent = true;
	const intermittent: CommandRunner = (command, args, cwd) => {
		if (failComponent && command === 'gh' && args[1] === 'create' && args[2] === component.tag) {
			return { status: 1, stdout: '', stderr: 'temporary provider failure' };
		}
		return runner(command, args, cwd);
	};
	const args = [intermittent, '.', 'Test/YamPdf', [project, component], true] as const;
	await expect(publishReleaseNotices(...args)).rejects.toThrow('temporary provider failure');
	failComponent = false;
	expect((await publishReleaseNotices(...args)).map((entry) => entry.action)).toEqual(['existing', 'created']);
	expect(changes.map((call) => call[2])).toEqual([project.tag, component.tag]);
});

test('finish routes exact promotion through the combined tag and metadata command', () => {
	const calls: string[][] = [];
	const candidate = 'c'.repeat(40);
	let tagFails = true;
	const runner: CommandRunner = (command, args) => {
		if (command === 'git' && args[0] === 'show') return { status: 0, stdout: '{"version":"0.15.0"}', stderr: '' };
		if (command === 'gh' && args[0] === 'pr') return {
			status: 0, stderr: '', stdout: JSON.stringify([{ number: 39, state: 'MERGED', baseRefName: 'main', headRefName: 'develop', headRefOid: candidate, mergeCommit: { oid: revision } }]),
		};
		if (command === 'bun') {
			calls.push([...args]);
			if (tagFails) return { status: 1, stdout: '', stderr: 'tag refused' };
		}
		return { status: 0, stdout: '', stderr: '' };
	};
	expect(() => runRelease(['finish', '0.15.0'], runner)).toThrow('tag refused');
	expect(calls).toHaveLength(1);
	tagFails = false;
	calls.length = 0;
	runRelease(['finish', '0.15.0'], runner);
	expect(calls).toEqual([
		['tools/scripts/release/engine/tag.script.ts', `--revision=${revision}`, `--candidate=${candidate}`, '--pr=39', '--version=0.15.0'],
	]);
});


test('tagging refuses misspelled or duplicated options before any command runs', () => {
	const args = [`--revision=${revision}`, `--candidate=${'c'.repeat(40)}`, '--pr=39', '--version=0.15.0'];
	expect(parseTagArguments([...args, '--dry-run']).dryRun).toBe(true);
	expect(() => parseTagArguments([...args, '--dryrun'])).toThrow('Unknown or duplicate tag option');
	expect(() => parseTagArguments([...args, '--dry-run', '--dry-run'])).toThrow('Unknown or duplicate tag option');
	expect(() => parseTagArguments([...args, '--version=0.16.0'])).toThrow('Unknown or duplicate tag option');
	expect(parseTagArguments([...args.slice(0, -1), '--version=0.16.0-alpha.10']).expectedVersion).toBe('0.16.0-alpha.10');
	expect(() => parseTagArguments([...args.slice(0, -1), '--version=0.16.0-alpha.01'])).toThrow('usage:');
});


test('tag writer refuses a newer live main before creating or pushing any tag', () => {
	const commands: string[][] = [];
	const newer = 'e'.repeat(40);
	const runner: CommandRunner = (_command, args) => {
		commands.push([...args]);
		return { status: 0, stdout: `${newer}\trefs/heads/main\n`, stderr: '' };
	};
	expect(() => writeVerifiedTags([{ tag: project.tag, message: project.body, action: 'create' }], revision, runner))
		.toThrow(`not exact live origin/main ${newer}`);
	expect(commands).toEqual([['ls-remote', '--heads', 'origin', 'refs/heads/main']]);
});


test('numeric Composer alias publication verifies exact commit and retries without duplicate metadata', async () => {
 const alias: ReleaseNotice = { ...project, tag: '0.12.1', title: 'YamPdf Composer PHP 0.12.1' };
 const { runner, changes } = fixture([], `${advertisement}\n${tagObject}\trefs/tags/${alias.tag}\n${revision}\trefs/tags/${alias.tag}^{}`);
 expect((await publishReleaseNotices(runner, '.', 'Test/YamPdf', [alias], true)).map(row => row.action)).toEqual(['created']);
 expect((await publishReleaseNotices(runner, '.', 'Test/YamPdf', [alias], true)).map(row => row.action)).toEqual(['existing']);
 expect(changes).toHaveLength(1);
 expect(changes[0]).toContain('--latest=false');
});
