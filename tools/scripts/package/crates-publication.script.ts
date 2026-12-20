import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { planRegistryPublication } from './registry-publication-plan.script.ts';
import { cratePublishBody, publishCertifiedCrate } from './crates-publication.service.ts';

async function main() {
	const { values } = parseArgs({ options: {
		candidate: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' },
		mode: { type: 'string' }, publish: { type: 'boolean', default: false },
	}, strict: true });
	const { candidate, tag, promotion, mode } = values;
	if (!candidate || !tag || !promotion || !/^[1-9]\d*$/u.test(promotion) || (mode !== 'bootstrap' && mode !== 'oidc'))
		throw new Error('Provide --candidate, --tag, --promotion and --mode=bootstrap|oidc');
	const plan = await planRegistryPublication('core', { directory: candidate, tag, promotion: Number(promotion) });
	const admitted = plan.verifiedCandidate;
	if (!admitted || admitted.archives.length !== 1 || plan.onboarding.package !== 'yampdf' || plan.registry !== 'crates.io')
		throw new Error('Certified crate admission failed');
	const artifact = admitted.archives[0]!;
	if (artifact.name !== `yampdf-${admitted.version}.crate`) throw new Error('Incorrect crate archive');
	const archive = readFileSync(join(candidate, artifact.name));
	cratePublishBody(archive, admitted.version, artifact.sha256);
	if (!values.publish) {
		console.log(JSON.stringify({ admitted, registryWrites: 0 }));
		return;
	}
	if (!plan.onboarding.registryWriteAuthorized || process.env.GITHUB_ACTIONS !== 'true'
		|| process.env.GITHUB_REPOSITORY !== 'CartagoGit/yampdf' || process.env.GITHUB_REF !== 'refs/heads/main'
		|| process.env.GITHUB_WORKFLOW_REF !== 'CartagoGit/yampdf/.github/workflows/publish-crates.yml@refs/heads/main')
		throw new Error('Crate publication requires the owner-authorized canonical main workflow');
	const workflowCommit = process.env.GITHUB_SHA ?? '';
	if (!/^[0-9a-f]{40}$/u.test(workflowCommit) || git(['rev-parse', 'HEAD'], ROOT).trim() !== workflowCommit
		|| git(['status', '--porcelain', '--untracked-files=no'], ROOT).trim()
		|| git(['ls-remote', '--heads', 'origin', 'refs/heads/main'], ROOT).trim() !== `${workflowCommit}\trefs/heads/main`)
		throw new Error('Current workflow source differs from canonical main');
	const result = await publishCertifiedCrate(archive, admitted.version, artifact.sha256, mode, process.env.CARGO_REGISTRY_TOKEN ?? '');
	console.log(JSON.stringify({ ...result, kind: 'verified-crates-publication', registry: 'crates.io', package: 'yampdf',
		commit: admitted.commit, promotion: admitted.promotion, certifiedCandidate: admitted.certifiedCandidate,
		workflowCommit, run: Number(process.env.GITHUB_RUN_ID), attempt: Number(process.env.GITHUB_RUN_ATTEMPT), mode }));
}

if (import.meta.main) {
	try { await main(); }
	catch (error) { console.error(error instanceof Error ? error.message : 'Crate publication failed'); process.exitCode = 1; }
}
