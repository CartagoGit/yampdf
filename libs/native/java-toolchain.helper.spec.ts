import { expect, test } from 'bun:test';
import { parseJavaToolchainPin } from './java-toolchain.helper.ts';

test('Java toolchain pin comes from the source POM and validates both fields', () => {
	expect(parseJavaToolchainPin('<jackson-core.version>3.1.9</jackson-core.version><jackson-core.sha256>0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef</jackson-core.sha256>'))
		.toEqual({ jacksonCoreVersion: '3.1.9', jacksonCoreSha256: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' });
	expect(() => parseJavaToolchainPin('<jackson-core.version>3.1.9</jackson-core.version>')).toThrow('Java POM must pin');
	expect(() => parseJavaToolchainPin('<jackson-core.version>latest</jackson-core.version><jackson-core.sha256>bad</jackson-core.sha256>')).toThrow('Java POM must pin');
});
