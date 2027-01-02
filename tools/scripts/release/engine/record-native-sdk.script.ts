import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { proveReleasedNativeSdk } from '../../package/public-distribution-matrix.script.ts';
import { git, ROOT } from './git.helper.ts';

type NativeProof = Awaited<ReturnType<typeof proveReleasedNativeSdk>>;

export function nativePublicationReceipt({ evidence, publicEvidenceSha256, attestationBundleSha256 }: NativeProof) {
	const [c, cpp] = evidence.consumer.consumers;
	if (evidence.consumer.consumers.length !== 2 || c?.standard !== 'c99' || cpp?.standard !== 'c++11') {
		throw new Error('Public native SDK receipt requires both C99 and C++11 consumers');
	}
	return {
		schemaVersion: 1,
		kind: 'verified-native-sdk-publication',
		version: evidence.version,
		commit: evidence.commit,
		componentTag: evidence.coreTag,
		projectTag: evidence.projectTag,
		promotion: evidence.promotion,
		target: evidence.target,
		archive: evidence.archive,
		sbomSha256: evidence.sbomSha256,
		publicEvidenceSha256,
		attestationBundleSha256,
		consumers: [c.standard, cpp.standard],
	} as const;
}

type NativeReceipt = ReturnType<typeof nativePublicationReceipt>;

export function updateNativeSdkLedger(raw: string, receipt: NativeReceipt): string {
	const ledger = JSON.parse(raw);
	const core = ledger.components?.core;
	if (core?.releasedVersion !== receipt.version || core.releasedCommit !== receipt.commit
		|| receipt.componentTag !== `core/v${receipt.version}`) {
		throw new Error('Native SDK receipt must match the independently released core');
	}
	const history = ledger.nativeSdkPublications ?? {};
	const previous = history[receipt.version];
	if (previous) {
		if (previous.commit !== receipt.commit || previous.target !== receipt.target
			|| previous.archive?.name !== receipt.archive.name || previous.archive.bytes !== receipt.archive.bytes
			|| previous.archive.sha256 !== receipt.archive.sha256 || previous.publicEvidenceSha256 !== receipt.publicEvidenceSha256) {
			throw new Error('Immutable native SDK receipt conflict');
		}
		return raw;
	}
	ledger.nativeSdkPublications = { ...history, [receipt.version]: receipt };
	return JSON.stringify(ledger, null, 2) + '\n';
}

async function main() {
	const { values } = parseArgs({ options: { tag: { type: 'string' }, record: { type: 'boolean' } } });
	if (!values.tag) throw new Error('Usage: record-native-sdk.script.ts --tag=vPROJECT_VERSION [--record]');
	if (values.record && !git(['branch', '--show-current'], ROOT).trim().startsWith('wip/')) {
		throw new Error('Record native SDK evidence in an owned DelendAI worktree');
	}
	const path = join(ROOT, 'releases/state.json');
	const raw = readFileSync(path, 'utf8');
	if (raw !== git(['show', 'HEAD:releases/state.json'], ROOT)) {
		throw new Error('Commit or revert ledger edits before recording native SDK evidence');
	}
	const cache = join(ROOT, '.cache', 'yampdf');
	mkdirSync(cache, { recursive: true });
	const scratch = mkdtempSync(join(cache, 'native-sdk-publication-'));
	try {
		const receipt = nativePublicationReceipt(await proveReleasedNativeSdk(values.tag, scratch));
		const updated = updateNativeSdkLedger(raw, receipt);
		const recorded = values.record === true && updated !== raw;
		if (recorded) {
			const pending = join(scratch, 'state.json');
			writeFileSync(pending, updated, { flag: 'wx' });
			if (readFileSync(path, 'utf8') !== raw) throw new Error('Release ledger changed during native qualification');
			renameSync(pending, path);
		}
		console.log(JSON.stringify({ receipt, recorded }, null, 2));
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

if (import.meta.main) {
	try { await main(); }
	catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; }
}
