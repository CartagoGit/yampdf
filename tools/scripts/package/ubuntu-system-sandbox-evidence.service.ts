import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { consumerRecord } from './public-consumer-receipt.service.ts';

const helper = '/opt/google/chrome/chrome-sandbox';
const ancestors = ['/', '/opt', '/opt/google', '/opt/google/chrome'];
const digest = /^[a-f0-9]{64}$/u;

export interface UbuntuSandboxExpectation {
	revision: string;
	target: string;
	version?: string;
	packageSha256?: string;
}

export function parseUbuntuSandboxInstallation(value: unknown, expected: UbuntuSandboxExpectation) {
	const receipt = consumerRecord(value);
	const { revision, target, version, packageSha256, helperSha256, confinementBeforeRender, vendorPathBefore, vendorPathAfter } = receipt;
	if (revision !== expected.revision || target !== expected.target || !/^linux-(?:x64|arm64)-glibc$/u.test(expected.target)
		|| typeof version !== 'string' || !/^\d+\.\d+\.\d+\.\d+-\d+$/u.test(version)
		|| (expected.version !== undefined && version !== expected.version)
		|| typeof packageSha256 !== 'string' || !digest.test(packageSha256)
		|| (expected.packageSha256 !== undefined && packageSha256 !== expected.packageSha256)
		|| typeof helperSha256 !== 'string' || !digest.test(helperSha256) || confinementBeforeRender !== 'restricted'
		|| !Array.isArray(vendorPathBefore) || vendorPathBefore.length !== ancestors.length - 1
		|| !ancestors.slice(1).every((path, index) => {
			const entry = vendorPathBefore[index];
			return typeof entry === 'string' && (entry === `${path} absent`
				|| (entry.startsWith(`${path} `) && /^0:\d+ [0-7]{3,4}$/u.test(entry.slice(path.length + 1))));
		})
		|| !Array.isArray(vendorPathAfter) || vendorPathAfter.length !== ancestors.length
		|| !ancestors.every((path, index) => {
			const entry = vendorPathAfter[index];
			if (typeof entry !== 'string' || !entry.startsWith(`${path} `)) return false;
			const match = /^0:\d+ ([0-7]{3,4})$/u.exec(entry.slice(path.length + 1));
			return match !== null && (Number.parseInt(match[1]!, 8) & 0o022) === 0;
		})) {
		throw new Error('Ubuntu system sandbox installation receipt differs from the expected protected helper');
	}
	return { revision, target, version, packageSha256, helperSha256, confinementBeforeRender, vendorPathBefore, vendorPathAfter };
}

export function verifyCurrentUbuntuSandbox(path: string, expected: UbuntuSandboxExpectation) {
	const receipt = parseUbuntuSandboxInstallation(JSON.parse(readFileSync(path, 'utf8')), expected);
	const os = readFileSync('/etc/os-release', 'utf8').split('\n');
	if (process.platform !== 'linux' || !process.getuid?.() || existsSync('/.dockerenv')
		|| !os.includes('ID=ubuntu') || !os.includes('VERSION_ID="24.04"')
		|| readFileSync('/proc/sys/kernel/apparmor_restrict_unprivileged_userns', 'utf8').trim() !== '1') {
		throw new Error('The system sandbox proof requires an unprivileged process on restricted Ubuntu 24.04');
	}
	const ancestry = ancestors.map(directory => {
		const stat = lstatSync(directory);
		if (!stat.isDirectory() || stat.uid !== 0 || (stat.mode & 0o022) !== 0) throw new Error('The system sandbox ancestry changed');
		return `${directory} ${stat.uid}:${stat.gid} ${(stat.mode & 0o7777).toString(8)}`;
	});
	const stat = lstatSync(helper);
	if (!isDeepStrictEqual(ancestry, receipt.vendorPathAfter) || !stat.isFile() || stat.uid !== 0 || stat.gid !== 0
		|| (stat.mode & 0o7777) !== 0o4755 || stat.size > 1024 * 1024
		|| createHash('sha256').update(readFileSync(helper)).digest('hex') !== receipt.helperSha256) {
		throw new Error('The live system sandbox helper differs from the verified installation');
	}
	return receipt;
}
