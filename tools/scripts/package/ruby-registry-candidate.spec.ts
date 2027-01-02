import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseRubyCandidateArguments, projectRubyReadme, projectRubyVersion, rubyCandidateSbom, rubyRehearsalPublisher, rubyVersionFromLedger, stagedRubyPublisher, verifyRubyCandidatePin } from './ruby-registry-candidate.script.ts';

test('Ruby rehearsal admits preparation and read-only planning without a registry write mode', () => {
	expect(parseRubyCandidateArguments(['--plan'])).toEqual({ mode: 'plan' });
	expect(parseRubyCandidateArguments(['--prepare', '--workers=/worker', '--browser=/engine'])).toMatchObject({
		mode: 'prepare', toolbox: 'yampdf-toolbox:ruby-qualification',
	});
	for (const args of [['--publish'], ['--plan', '--apply'], ['--prepare', '--workers=/worker'], ['--plan', '--workers=/worker']]) {
		expect(() => parseRubyCandidateArguments(args)).toThrow();
	}
	expect(stagedRubyPublisher).toMatchObject({
		package: 'yampdf', registry: 'rubygems', repository: 'CartagoGit/yampdf', registryWriteAuthorized: false,
	});
});

test('Gem versions derive from the component ledger and preserve its prerelease ordering syntax', () => {
	expect(rubyVersionFromLedger()).toBe('0.0.0');
	expect(rubyVersionFromLedger('0.1.1')).toBe('0.1.1');
	expect(rubyVersionFromLedger('0.2.0-beta.1')).toBe('0.2.0.beta.1');
	expect(() => rubyVersionFromLedger('0.1.1-dev')).toThrow('Invalid Ruby component version');
	const source = "module YamPdf\n  VERSION = '0.0.0'\n  CONTRACT_VERSION = 0\nend\n";
	expect(projectRubyVersion(source, '0.2.0.alpha.1')).toContain("VERSION = '0.2.0.alpha.1'");
	expect(() => projectRubyVersion(source.replace('0.0.0', '0.1.1'), '0.2.0')).toThrow('Invalid source version');
	expect(() => projectRubyVersion(source, "0.2.0'")).toThrow();
});

test('a versioned Ruby candidate accepts only the byte-identical admitted worker manifest', () => {
	const pinned = '{"releaseTag":"v0.45.0"}';
	expect(() => verifyRubyCandidatePin('0.1.0', pinned, Buffer.from(pinned))).not.toThrow();
	expect(() => verifyRubyCandidatePin('0.1.0', pinned, Buffer.from(pinned.replace('0.45.0', '0.44.0'))))
		.toThrow('must match the admitted source pin');
	expect(() => verifyRubyCandidatePin('0.1.0', null, Buffer.from(pinned))).toThrow('admitted source pin');
	expect(() => verifyRubyCandidatePin('0.0.0', pinned, Buffer.from(pinned))).toThrow('Prepare the first Ruby version');
});

test('the RubyGems workflow prepares an unpublished artifact with read-only repository access', () => {
	const workflow = readFileSync(resolve(import.meta.dir, '../../..', '.github/workflows', stagedRubyPublisher.workflow), 'utf8');
	const [rehearsal, publishing] = workflow.split(/^  publish:\s*$/mu);
	expect(publishing).toContain('environment: publish-rubygems');
	expect(publishing).toContain('id-token: write');
	expect(publishing).toContain('ruby-registry-admission.script.ts --authorize-publication');
	expect(publishing).toContain('gem push');
	expect(rehearsal).toMatch(/^permissions:\n  contents: read\n  actions: read\n  checks: read\n  pull-requests: read$/mu);
	expect(rehearsal).toContain('registry-candidate-provenance.script.ts ruby');
	expect(rehearsal).toContain('steps.candidate.outputs.commit');
	expect(rehearsal).toContain('cd "$CANDIDATE_SOURCE" && bun tools/scripts/package/ruby-registry-candidate.script.ts');
	expect(rehearsal).toMatch(/cd "\$CANDIDATE_SOURCE"\n\s+bun run fetch-engine\n\s+bun run fetch-engine verify/u);
	expect(rehearsal).toContain('cp "$provenance" "$directory/provenance.json"');
	expect(rehearsal).toContain('== "$commit"');
	expect(rehearsal).toContain('provenance.json');
	expect(rehearsal).toContain('bun run toolbox build --target=ruby-qualification');
	expect(rehearsal).toContain('persist-credentials: false');
	expect(rehearsal).toContain('ruby-registry-candidate.script.ts');
	expect(rehearsal).toContain('ruby-default-proof.script.ts');
	expect(rehearsal).toMatch(/mkdir -p "\$\(dirname "\$proof"\)"\n\s+bun tools\/scripts\/package\/ruby-default-proof.script.ts/u);
	expect(rehearsal).toContain('managed-consumer.json');
	expect(rehearsal).toContain('actions/upload-artifact@');
	expect(rehearsal).not.toMatch(/id-token:|contents: write|secrets\.|gem push|api[_-]?key|configure-rubygems-credentials/iu);
});

test('the Ruby SBOM binds the gem digest to the selected external release worker', () => {
	const worker = { target: 'linux-x64-glibc', filename: 'yampdf-worker-linux-x64-glibc', bytes: 42, sha256: 'c'.repeat(64) };
	const manifest = { schemaVersion: 1 as const, releaseTag: 'v0.45.0', revision: 'd'.repeat(40), coreVersion: '0.17.0', assets: [worker] };
	const digest = 'a'.repeat(64);
	const sbom = rubyCandidateSbom('0.2.0', digest, manifest, worker);
	expect(sbom.metadata.component).toMatchObject({
		purl: 'pkg:gem/yampdf@0.2.0',
		hashes: [{ alg: 'SHA-256', content: digest }],
	});
	expect(sbom.components).toMatchObject([{
		name: 'yampdf-worker',
		hashes: [{ content: worker.sha256 }],
		externalReferences: [{ url: 'https://github.com/CartagoGit/yampdf/releases/download/v0.45.0/yampdf-worker-linux-x64-glibc' }],
	}]);
	expect(sbom.dependencies[0]?.dependsOn).toEqual(['pkg:generic/yampdf-worker@0.17.0?target=linux-x64-glibc']);
	expect(() => rubyCandidateSbom('0.2.0', digest, manifest, { ...worker, sha256: 'b'.repeat(64) })).toThrow();
});

test('the installed Ruby README projects the neutral job link to the exact candidate commit', () => {
	const source = readFileSync(resolve(import.meta.dir, '../../..', 'product/yampdf/bindings/ruby/README.md'), 'utf8');
	const commit = 'a'.repeat(40);
	const installed = projectRubyReadme(source, commit);
	expect(installed).toContain(`/blob/${commit}/product/yampdf/core/contract/job.schema.json`);
	expect(installed).not.toContain('/blob/main/product/yampdf/core/contract/job.schema.json');
	expect(() => projectRubyReadme(source, 'main')).toThrow('neutral job contract');
	expect(() => projectRubyReadme(installed, commit)).toThrow('neutral job contract');
});


test('projecting a configured Ruby publisher never gives the private rehearsal registry authority', () => {
	const configured = { ...stagedRubyPublisher, mode: 'trusted-publisher', registryWriteAuthorized: true };
	expect(rubyRehearsalPublisher({ publishers: { ruby: configured } })).toEqual(stagedRubyPublisher);
	expect(rubyRehearsalPublisher({ stagedPublishers: { ruby: stagedRubyPublisher }, publishers: { ruby: configured } })).toEqual(stagedRubyPublisher);
	expect(() => rubyRehearsalPublisher({ publishers: { ruby: { ...configured, registry: 'unrelated' } } })).toThrow('Invalid Ruby package descriptor');
});
