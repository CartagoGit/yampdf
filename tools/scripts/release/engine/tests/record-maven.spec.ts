import { expect, test } from 'bun:test';
import { updateMavenLedger } from '../record-maven.script.ts';

const commit = 'a'.repeat(40);
const receipt = { kind: 'verified-maven-publication', registry: 'maven-central', version: '0.99.0', commit,
	archives: ['.jar', '.pom', '-sources.jar', '-javadoc.jar'].map(suffix => ({ name: 'yampdf-java-0.99.0' + suffix, sha256: 'b'.repeat(64) })),
	publicConsumer: { protocol: 'maven-public-installed-default-render-v1', version: '0.99.0', commit, result: 'passed', scratchRemoved: true } };
const previous = JSON.stringify({ components: { java: { releasedVersion: receipt.version, releasedCommit: commit, publishedVersion: null } }, published: {} });
test('Maven recording is independent, idempotent and rejects conflicting archives', () => {
	const output = updateMavenLedger(previous, receipt);
	const ledger = JSON.parse(output);
	expect(ledger.published.java).toBe(receipt.version);
	expect(ledger.components.java.publishedVersion).toBe(receipt.version);
	expect(ledger.publicationHistory.java[receipt.version]).toEqual(receipt);
	expect(updateMavenLedger(output, receipt)).toBe(output);
	expect(() => updateMavenLedger(output, { ...receipt, archives: receipt.archives.map(item => ({ ...item, sha256: 'c'.repeat(64) })) })).toThrow('conflict');
	expect(() => updateMavenLedger(previous, { ...receipt, version: '0.98.0' })).toThrow('current independently released');
});

test('Maven dispatch uses its independently versioned certified tag and refuses older pre-managed source', async () => {
	const { dispatchMavenRelease } = await import('../../release.script.ts');
	const main = 'a'.repeat(40), source = 'b'.repeat(40), tag = 'java/v0.99.0';
	const manifest = 'product/yampdf/bindings/java/src/main/resources/io/yampdf/worker-assets.json';
	for (const mode of ['ready', 'old', 'recorded', 'duplicate', 'failure', 'diagnosed', 'disabled', 'carried', 'historical']) {
		const calls: string[][] = [];
		const runner = (command: string, args: readonly string[]) => {
			calls.push([command, ...args]);
			const ok = (value: string) => ({ status: 0, stdout: value, stderr: '' });
			if (args[0] === 'ls-tree') return ok(args.includes(manifest) ? mode === 'old' ? '' : manifest : '.github/workflows/publish-maven.yml');
			if (args[0] === 'show' && args[1]?.endsWith('distribution.json')) return ok(JSON.stringify({ publishers: { java: { workflow: 'publish-maven.yml', environment: 'publish-maven', registryWriteAuthorized: mode !== 'disabled' } } }));
			if (args[0] === 'show') return ok(JSON.stringify({ versions: { java: '0.99.0' }, lastRelease: { versions: { java: mode === 'carried' ? '0.99.0' : '0.98.0' } }, publicationReceipts: mode === 'recorded' ? { java: { version: '0.99.0', kind: 'verified-maven-publication' } } : {} }));
			if (args[0] === 'ls-remote' && args.includes('--heads')) return ok(`${main}\trefs/heads/main`);
			if (args[0] === 'rev-parse') return ok(mode === 'historical' ? source : main);
			if (args[0] === 'ls-remote') return ok(`${'c'.repeat(40)}\trefs/tags/${tag}\n${mode === 'historical' ? source : main}\trefs/tags/${tag}^{}`);
			if (args[0] === 'merge-base') return ok('');
			if (args[0] === 'pr') return ok(JSON.stringify([{ number: 75, mergeCommit: { oid: mode === 'historical' ? source : main } }]));
			if (args[0] === 'run') {
				const runMode = mode === 'diagnosed' ? 'diagnose' : 'publish';
				const runs = ['duplicate', 'failure', 'diagnosed'].includes(mode) ? [{
					displayTitle: `Maven Central ${tag} (${runMode})`, status: 'completed', conclusion: mode === 'failure' ? 'failure' : 'success',
				}] : [];
				return ok(JSON.stringify(runs));
			}
			if (args[0] === 'workflow') return ok('');
			throw new Error('Unexpected mocked command');
		};
		const shouldDispatch = ['ready', 'failure', 'diagnosed'].includes(mode);
		expect(dispatchMavenRelease(runner, main)).toBe(shouldDispatch);
		const writes = calls.filter(call => call[1] === 'workflow');
		expect(writes.length).toBe(shouldDispatch ? 1 : 0);
		if (mode === 'carried' || mode === 'historical') expect(calls.some(call => call[1] === 'run')).toBe(false);
		if (shouldDispatch) {
			expect(writes[0]).toContain(`tag=${tag}`);
			expect(writes[0]).toContain(`expected_main=${main}`);
		}
	}
});

test('Maven workflow titles identify diagnostic and publishing runs separately', async () => {
	const workflow = await Bun.file(new URL('../../../../../.github/workflows/publish-maven.yml', import.meta.url)).text();
	expect(Bun.YAML.parse(workflow)).toMatchObject({
		'run-name': 'Maven Central ${{ inputs.tag }} (${{ inputs.mode }})',
	});
});
