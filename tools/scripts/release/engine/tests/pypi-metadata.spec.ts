import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { awaitPypiSimpleIndex, normalizedPythonRegistryVersion, observePypiVersion, parsePypiVersion, pythonRegistryVersion, readPypiArchive,
	readPypiProvenance, type PythonArchive, type PypiPublisherIdentity } from '../pypi-metadata.service.ts';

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


const publisher: PypiPublisherIdentity = {repository:'CartagoGit/yampdf',workflow:'publish-pypi.yml',environment:'publish-pypi',ref:'refs/heads/main',commit:'a'.repeat(40)};
const provenanceUrl = 'https://pypi.org/integrity/yampdf/0.1.0/yampdf-0.1.0.tar.gz/provenance';
function provenanceDocument() {
 return {version:1,attestation_bundles:[{publisher:{kind:'GitHub',repository:publisher.repository,workflow:publisher.workflow,environment:publisher.environment},attestations:[{version:1}]}]};
}

test('anonymous provenance read admits the bounded declared publisher before cryptographic verification', async () => {
 const value = provenanceDocument();
 const observed = await readPypiProvenance(provenanceUrl, publisher, async (url, options) => {
  expect(url).toBe(provenanceUrl);
  expect(options.credentials).toBe('omit');
  expect(options.redirect).toBe('error');
  return Response.json(value);
 });
 expect(observed.document).toEqual(value);
 expect(observed.bodySha256).toBe(createHash('sha256').update(JSON.stringify(value)).digest('hex'));
});

test('rejects absent, unbounded, malformed and wrong-publisher provenance', async () => {
 for (const invalid of [{...provenanceDocument(),version:2}, {...provenanceDocument(),attestation_bundles:[]}, {...provenanceDocument(),attestation_bundles:Array(9).fill(provenanceDocument().attestation_bundles[0])}]) {
  await expect(readPypiProvenance(provenanceUrl, publisher, async () => Response.json(invalid))).rejects.toThrow('provenance envelope');
 }
 for (const change of [{kind:'GitLab'}, {workflow:'release.yml'}, {environment:'test'}, {repository:'other/yampdf'}]) {
  const value = provenanceDocument();
  Object.assign(value.attestation_bundles[0]!.publisher, change);
  await expect(readPypiProvenance(provenanceUrl, publisher, async () => Response.json(value))).rejects.toThrow('trusted publisher');
 }
 for (const response of [new Response('', {status:404}), new Response('{'), new Response(' '.repeat(4 * 1024 * 1024 + 1))]) {
  await expect(readPypiProvenance(provenanceUrl, publisher, async () => response)).rejects.toThrow();
 }
});

test('waits for the ordinary PyPI index to expose both exact archives', async () => {
	const expected = parsePypiVersion(metadata(), '0.1.0', archives);
	const files = expected.map(file => ({ filename: file.file, url: file.url, size: file.bytes, hashes: { sha256: file.sha256 }, yanked: false }));
	const index = { name: 'yampdf', meta: { 'api-version': '1.4' }, files };
	let reads = 0;
	const delays: number[] = [];
	await awaitPypiSimpleIndex('0.1.0', expected, async (url, options) => {
		expect(url).toBe('https://pypi.org/simple/yampdf/');
		expect(new Headers(options.headers).get('accept')).toBe('application/vnd.pypi.simple.v1+json');
		return reads++ === 0 ? new Response(null, { status: 404 }) : Response.json(reads < 3 ? { ...index, files: files.slice(0, 1) } : index);
	}, async delay => { delays.push(delay); });
	expect(delays).toEqual([5_000, 5_000]);
});

test('rejects a conflicting ordinary index immediately and bounds missing file retries', async () => {
	const expected = parsePypiVersion(metadata(), '0.1.0', archives);
	const wheel = expected[0]!;
	const file = { filename: wheel.file, url: wheel.url, size: wheel.bytes, hashes: { sha256: 'x'.repeat(64) }, yanked: false };
	const index = { name: 'yampdf', meta: { 'api-version': '1.4' }, files: [file] };
	let pauses = 0;
	const pause = async () => { pauses++; };
	await expect(awaitPypiSimpleIndex('0.1.0', expected, async () => Response.json(index), pause)).rejects.toThrow('differs from the exact published archive');
	expect(pauses).toBe(0);
	await expect(awaitPypiSimpleIndex('0.1.0', expected, async () => Response.json({ ...index, files: [] }), pause)).rejects.toThrow('Timed out');
	expect(pauses).toBe(19);
});
