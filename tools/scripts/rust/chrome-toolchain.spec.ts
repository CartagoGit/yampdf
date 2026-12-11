import { expect, test } from 'bun:test';
import { chromeTestPath, managedChromeTarget } from './chrome-toolchain.helper.ts';

test('uses the native package target for the managed Linux pin', () => {
	const x64 = managedChromeTarget('linux-x64-glibc');
	const arm64 = managedChromeTarget('linux-arm64-glibc');
	expect(x64?.archiveRoot).toBe('chrome-headless-shell-linux64');
	expect(arm64?.archiveRoot).toBe('chrome-headless-shell-linux-arm64');
	expect(x64?.sha256).not.toBe(arm64?.sha256);
	expect(managedChromeTarget('linux-x64-musl')).toBeUndefined();
	expect(managedChromeTarget('windows-x64')).toBeUndefined();
});

test('keeps the existing precedence of the explicit engine variables', () => {
	expect(chromeTestPath('/repo', { YAMPDF_ENGINE: 'selected-engine', YAMPDF_CHROME: 'selected-chrome' })).toBe('selected-engine');
	expect(chromeTestPath('/repo', { YAMPDF_CHROME: 'selected-chrome' })).toBe('selected-chrome');
});
