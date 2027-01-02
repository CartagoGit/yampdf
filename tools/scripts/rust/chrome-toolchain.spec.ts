import { expect, test } from 'bun:test';
import { chromeTestPath, managedChromeTarget, nativeManagedChromePath } from '../../../libs/native/chrome-toolchain.helper.ts';

test('uses the native package target for each managed browser pin', () => {
	const x64 = managedChromeTarget('linux-x64-glibc');
	const arm64 = managedChromeTarget('linux-arm64-glibc');
	expect(x64?.archiveRoot).toBe('chrome-headless-shell-linux64');
	expect(arm64?.archiveRoot).toBe('chrome-headless-shell-linux-arm64');
	expect(x64?.sha256).not.toBe(arm64?.sha256);
	expect(managedChromeTarget('linux-x64-musl')).toBeUndefined();
	expect(managedChromeTarget('macos-arm64')?.archiveRoot).toBe('chrome-headless-shell-mac-arm64');
	expect(managedChromeTarget('macos-x64')?.archiveRoot).toBe('chrome-headless-shell-mac-x64');
	const windows = managedChromeTarget('windows-x64');
	expect(windows?.archiveRoot).toBe('chrome-headless-shell-win64');
	expect(windows?.executable).toBe('chrome-headless-shell.exe');
	expect(managedChromeTarget('windows-arm64')).toBeUndefined();
});

test('keeps the existing precedence of the explicit engine variables', () => {
	expect(chromeTestPath('/repo', { YAMPDF_ENGINE: 'selected-engine', YAMPDF_CHROME: 'selected-chrome' })).toBe('selected-engine');
	expect(chromeTestPath('/repo', { YAMPDF_CHROME: 'selected-chrome' })).toBe('selected-chrome');
});

test('never lets an explicit engine invoke the native path resolver', () => {
	expect(nativeManagedChromePath('/repo', { YAMPDF_ENGINE: 'selected-engine' })).toBeUndefined();
});
