import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { normalizedPythonRegistryVersion, observePypiVersion, parsePypiVersion, pythonRegistryVersion, readPypiArchive,
	type PythonArchive } from '../pypi-metadata.service.ts';

const data = Buffer.from('synthetic archive bytes');
const archives: PythonArchive[] = ['yampdf-0.1.0-py3-none-any.whl', 'yampdf-0.1.0.tar.gz'].map(file => ({
	file, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'),
}));
function metadata() {
	return { info: { name: 'yampdf', version: '0.1.0' }, urls: archives.map((archive, index) => ({
		filename: archive.file, size: archive.bytes, digests: { sha256: archive.sha256 }, yanked: false,
		url: `https://files.pythonhosted.org/packages/aa/bb/${archive.file}`, packagetype: index === 0 ? 'bdist_wheel' : 'sdist',
	})) };
}
test('canonical component versions have one exact PEP440 projection and aliases normalize only for collision rejection', () => {
	expect(pythonRegistryVersion('0.1.0')).toBe('0.1.0');
	expect(pythonRegistryVersion('0.1.0-alpha.2')).toBe('0.1.0a2');
	expect(pythonRegistryVersion('0.1.0-beta.3')).toBe('0.1.0b3');
	expect(() => pythonRegistryVersion('v0.1.0')).toThrow();
	expect(normalizedPythonRegistryVersion('v0.1')).toBe('0.1.0');
	expect(normalizedPythonRegistryVersion('00.01.00.0')).toBe('0.1.0');
	expect(() => normalizedPythonRegistryVersion('0.1.0.post1')).toThrow();
});
test('public metadata admits exactly the immutable candidate wheel and source', () => {
	expect(parsePypiVersion(metadata(), '0.1.0', archives)).toHaveLength(2);
	for (const mutate of [
		(value: ReturnType<typeof metadata>) => { value.info.version = '0.1'; },
		(value: ReturnType<typeof metadata>) => { value.info.name = 'other'; },
		(value: ReturnType<typeof metadata>) => { value.urls[0]!.yanked = true; },
		(value: ReturnType<typeof metadata>) => { value.urls[0]!.size++; },
		(value: ReturnType<typeof metadata>) => { value.urls[0]!.digests.sha256 = 'f'.repeat(64); },
		(value: ReturnType<typeof metadata>) => { value.urls[0]!.url = 'https://evil.invalid/file'; },
		(value: ReturnType<typeof metadata>) => { value.urls.push(value.urls[0]!); },
	]) {
		const value = metadata(); mutate(value);
		expect(() => parsePypiVersion(value, '0.1.0', archives)).toThrow();
	}
	expect(() => parsePypiVersion({ ...metadata(), releases: { '0.1.0': [], 'v0.1': [] } }, '0.1.0', archives)).toThrow('Duplicate normalized');
});
test('absent and partial metadata are explicit observations and never fabricated publication', async () => {
	const absent = await observePypiVersion('0.1.0', archives, async (url, options) => {
		expect(url).toBe('https://pypi.org/pypi/yampdf/0.1.0/json');
		expect(options.credentials).toBe('omit'); expect(options.redirect).toBe('error');
		return new Response('', { status: 404 });
	});
	expect(absent).toMatchObject({ status: 'absent', files: [], missing: archives.map(file => file.file), metadataSha256: null });
	const value = metadata(); value.urls.pop();
	expect(await observePypiVersion('0.1.0', archives, async () => Response.json(value))).toMatchObject({ status: 'partial', missing: [archives[1]!.file] });
	expect(await observePypiVersion('0.1.0', archives, async () => Response.json(metadata()))).toMatchObject({ status: 'verified', missing: [] });
});
test('server failures and oversized/malformed metadata fail closed', async () => {
	await expect(observePypiVersion('0.1.0', archives, async () => new Response('', { status: 503 }))).rejects.toThrow();
	await expect(observePypiVersion('0.1.0', archives, async () => new Response('{'))).rejects.toThrow();
	await expect(observePypiVersion('0.1.0', archives, async () => new Response(' '.repeat(4 * 1024 * 1024 + 1)))).rejects.toThrow();
});
test('public archive bytes are independently measured with no credentials and bounded integrity', async () => {
	const archive = parsePypiVersion(metadata(), '0.1.0', archives)[0]!;
	expect(await readPypiArchive(archive, async (_url, options) => {
		expect(options.credentials).toBe('omit'); expect(options.redirect).toBe('error');
		return new Response(data);
	})).toEqual(data);
	await expect(readPypiArchive(archive, async () => new Response(Buffer.concat([data, data])))).rejects.toThrow('inconsistent');
	await expect(readPypiArchive(archive, async () => new Response('wrong'))).rejects.toThrow('inconsistent');
	await expect(readPypiArchive({ ...archive, url: archive.url + '?token=not-allowed' })).rejects.toThrow('Unapproved');
});
