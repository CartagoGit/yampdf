// Stage local package-manager inputs. No registry or network operations.
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import support from '../../../docs/planning/support-matrix.json';
import { nativeDistributionLanes, nativeSdkReleaseAsset } from '../../../libs/package-downloads/native-distribution.service.ts';
import distribution from '../../../releases/distribution.json';
import state from '../../../releases/state.json';
import { parseVersion } from '../release/engine/version.helper.ts';

const channel = distribution.releaseAssets.nativeSdk;
const templates = join(import.meta.dir, '../../../product/yampdf/bindings/c');
interface Ledger {
	components: { core: { releasedVersion: string; releasedCommit: string } };
	nativeSdkPublications?: Record<string, { archive?: { bytes?: number } }>;
}

export function stageNativeCandidates(archive: string, directory: string, ledger: Ledger = state) {
	const { releasedVersion: version, releasedCommit: componentCommit } = ledger.components.core;
	parseVersion(version);
	const core = { version, componentCommit, componentTag: `core/v${version}` };
	const receipt = ledger.nativeSdkPublications?.[version];
	const lanes = nativeDistributionLanes(support, core, [], { ...channel, receipt });
	const c = lanes.find(lane => lane.id === 'c');
	const cpp = lanes.find(lane => lane.id === 'cpp');
	if (c?.availability !== 'verified-publication' || cpp?.availability !== 'verified-publication'
		|| c.target !== 'linux-x64-glibc' || c.sha256 !== cpp.sha256) {
		throw new Error('Expected one verified C99 and C++11 SDK for the released core');
	}
	const { filename } = nativeSdkReleaseAsset(core, channel.repository, c.target);
	const stat = lstatSync(archive);
	if (basename(archive) !== filename || !stat.isFile() || stat.size !== receipt?.archive?.bytes) {
		throw new Error('Expected the recorded native SDK filename and byte length');
	}
	const bytes = readFileSync(archive);
	if (createHash('sha256').update(bytes).digest('hex') !== c.sha256) {
		throw new Error('Native SDK bytes differ from the verified release');
	}

	mkdirSync(directory, { mode: 0o700 });
	try {
		writeFileSync(join(directory, filename), bytes);
		for (const file of ['conanfile.py', 'install.cmake']) {
			const template = readFileSync(join(templates, `${file}.in`), 'utf8');
			writeFileSync(join(directory, file), template.replaceAll('@VERSION@', version)
				.replaceAll('@SDK@', filename.slice(0, -7)).replaceAll('@SHA256@', c.sha256));
		}
		writeFileSync(join(directory, 'portfile.cmake'), readFileSync(join(templates, 'portfile.cmake')));
		writeFileSync(join(directory, 'vcpkg.json'), JSON.stringify({
			name: 'yampdf', 'version-semver': version, description: 'YamPdf shared C ABI for C99 and C++11',
			homepage: `https://github.com/${channel.repository}`, license: 'BSD-3-Clause', supports: 'linux & x64 & !static',
		}, null, 2) + '\n');
	} catch (error) {
		rmSync(directory, { recursive: true, force: true });
		throw error;
	}
}

if (import.meta.main) {
	const [archive, directory, ...extra] = process.argv.slice(2);
	if (!archive || !directory || extra.length) throw new Error('Usage: native-sdk-candidates.script.ts ARCHIVE NEW_DIRECTORY');
	stageNativeCandidates(archive, directory);
}
