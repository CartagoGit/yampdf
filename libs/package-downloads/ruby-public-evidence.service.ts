import { CANONICAL_RELEASE_REPOSITORY, PACKAGE_REGISTRY_ORIGINS } from './downloads.model.ts';

type Receipt = Record<string, unknown>;
type RubyIdentity = { packageName: string | null; registry: string; version: string; componentCommit: string };
const commitPattern = /^[a-f0-9]{40}$/u;
const projectVersionPattern = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u;
const sha256 = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const object = (value: unknown): Receipt =>
	value && typeof value === 'object' && !Array.isArray(value) ? value as Receipt : {};

export function rubyRegistryVersion(version: string): string | null {
	return projectVersionPattern.test(version) ? version.replace('-', '.') : null;
}

export const RUBY_CONSUMER_DOCUMENTS = [['render.pdf', 1], ['repeat.pdf', 3], ['batch.pdf', 2], ['merge.pdf', 4]] as const;

export function matchesRubyPublicConsumer(lane: RubyIdentity, receipt: Receipt, proof: Receipt): boolean {
	const version = rubyRegistryVersion(lane.version);
	const registry = PACKAGE_REGISTRY_ORIGINS.rubygems;
	const source = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}/tree/${lane.componentCommit}/product/yampdf/bindings/ruby`;
	const archive = object(receipt.publicArchive);
	const previous = object(receipt.publicConsumer);
	const metadata = object(proof.publicMetadata);
	const worker = object(proof.worker);
	const browser = object(proof.browser);
	const previousWorker = object(previous.worker);
	const previousBrowser = object(previous.browser);
	if (proof.scratchRemoved !== true || (proof.registryWrites !== undefined && proof.registryWrites !== 0)
		|| !version || !commitPattern.test(lane.componentCommit) || lane.packageName !== 'yampdf' || lane.registry !== 'rubygems'
		|| proof.kind !== 'ruby-public-managed-consumer' || proof.origin !== registry
		|| proof.version !== version || proof.commit !== lane.componentCommit || proof.schemaVersion !== 1
		|| !Number.isSafeInteger(archive.bytes) || Number(archive.bytes) < 1 || Number(archive.bytes) > 8 * 1024 * 1024
		|| !sha256(archive.sha256) || proof.packageSha256 !== archive.sha256 || metadata.sha256 !== archive.sha256
		|| metadata.url !== `${registry}/api/v2/rubygems/yampdf/versions/${version}.json?platform=ruby`
		|| metadata.source !== source || !sha256(metadata.metadataSha256)
		|| !sha256(proof.manifestSha256) || proof.manifestSha256 !== previous.manifestSha256
		|| !sha256(worker.sha256) || worker.sha256 !== previousWorker.sha256
		|| typeof worker.releaseTag !== 'string' || worker.releaseTag !== previousWorker.releaseTag
		|| typeof worker.revision !== 'string' || !commitPattern.test(worker.revision) || worker.revision !== previousWorker.revision
		|| !sha256(browser.archiveSha256) || browser.archiveSha256 !== previousBrowser.archiveSha256
		|| typeof browser.version !== 'string' || browser.version !== previousBrowser.version || !sha256(browser.binarySha256)
		|| object(proof.acquisition).network !== 'bridge' || object(proof.install).network !== 'none'
		|| object(proof.importProof).network !== 'none' || object(proof.importProof).stdout !== 'Import did not provision assets'
		|| !Array.isArray(proof.phases) || proof.phases.length !== 2) return false;
	return [['cold', 'bridge'], ['warm', 'none']].every(([phase, network], index) => {
		const checked = object((proof.phases as unknown[])[index]);
		const documents = Array.isArray(checked.documents) ? checked.documents.map(object) : [];
		return checked.phase === phase && checked.network === network && typeof checked.runtime === 'string' && checked.runtime.length > 0
			&& typeof checked.stdout === 'string' && checked.stdout.includes(`Installed YamPdf ${version} passed render, repeat, renderBatch, merge`)
			&& documents.length === RUBY_CONSUMER_DOCUMENTS.length
			&& RUBY_CONSUMER_DOCUMENTS.every(([file, pages]) => documents.some(doc => doc.file === file && doc.pages === pages && sha256(doc.sha256)));
	});
}

