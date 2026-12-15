import { expect, test } from 'bun:test';
import { unzipSync } from 'fflate';
import { buildSdkSourceSet } from '../../../libs/capabilities/sdk-source.registry.ts';
import { zipProjectSources } from '../src/features/summary/project-archive.service.ts';

test('downloads an exact project ZIP with heterogeneous documents and styles', async () => {
	const source = buildSdkSourceSet('ts', 'files', {
		job: {
			contractVersion: 0,
			operation: 'renderBatch',
			repeatOrder: 'interleaved',
			documents: [
				{ html: '\uFEFF<p>Edición</p>\r\n', styles: [{ type: 'css', content: 'p { color: red }' }] },
				{ html: '<main>Second</main>', styles: [{ type: 'scss', content: '$ink: red;' }] },
			],
		},
		authorStyles: [{ type: 'less', content: '@tone: purple;\r\n' }],
	});
	const archive = await zipProjectSources(source.files);
	expect(archive.type).toBe('application/zip');
	const files = unzipSync(new Uint8Array(await archive.arrayBuffer()));
	expect(Object.keys(files)).toEqual(source.files.map(({ path }) => path));
	expect(files['documents/0000/document.html']).toEqual(new TextEncoder().encode('\uFEFF<p>Edición</p>\r\n'));
	expect(files['documents/0001/styles-00.scss']).toBeDefined();
	expect(files['author-style.less']).toBeDefined();
	for (const { path, content } of source.files) {
		expect(files[path]).toEqual(new TextEncoder().encode(content));
	}
});
