#!/usr/bin/env bun
// Small, synthetic native probe. qpdf supplies the parsed object graph and
// Poppler independently measures selectable text and reports tagged status.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const ROOT = join(import.meta.dir, '../../..');
const CORE = productPaths(ROOT).core;
const TARGET = join(CORE, 'target');
const CLI = join(TARGET, 'release/yampdf');
const ENGINE = join(TARGET, 'release/yampdf-engine');
const DOCKER = '/usr/bin/docker';
const TOOLBOX = 'yampdf-toolbox';
const MAX_PDF_BYTES = 2 * 1024 * 1024;
const REPEAT_COUNT = 3;
const env: NodeJS.ProcessEnv = { ...process.env, LC_ALL: 'C.UTF-8' };
for (const name of ['YAMPDF_ENGINE', 'YAMPDF_CHROME', 'YAMPDF_ENGINE_URL', 'YAMPDF_ENGINE_SHA256', 'YAMPDF_NO_SANDBOX']) {
	delete env[name];
}

type Dict = Record<string, unknown>;
type QpdfEntry = { value?: unknown; stream?: { data?: string; dict: Dict } };
interface QpdfDocument {
	pages: { object: string; contents: string[] }[];
	qpdf: [{ jsonversion: number }, Record<string, QpdfEntry>];
}

const fixtures = [
	{
		id: 'operations', heading: 'Informe de producción', body: 'Este análisis conserva Ñandú y café.',
		section: 'Resumen de pedidos', link: 'Ficha técnica', uri: 'https://example.invalid/operations',
	},
	{
		id: 'education', heading: 'Currículum de prueba', body: 'Formación bilingüe en Málaga, 2022–2026.',
		section: 'Experiencia profesional', link: 'Perfil académico', uri: 'https://example.invalid/education',
	},
] as const;
type Fixture = typeof fixtures[number];

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}

function run(binary: string, args: string[], timeout = 120_000): string {
	const result = spawnSync(binary, args, { cwd: ROOT, env, encoding: 'utf8', timeout, maxBuffer: 8 * 1024 * 1024 });
	assert(result.status === 0, `${binary} ${args[0]} failed: ${result.error ?? result.stderr.trim() ?? result.status}\n${result.stdout.slice(-600)}`);
	return result.stdout;
}

function fingerprint(path: string): string {
	return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function html(fixture: Fixture): string {
	return `<!doctype html><html lang="es"><meta charset="utf-8"><title>${fixture.heading}</title>
<main><h1>${fixture.heading}</h1><p>${fixture.body}</p><h2>${fixture.section}</h2>
<table><caption>Unidades por artículo</caption><thead><tr><th id="item" scope="col">Artículo</th><th id="quantity" scope="col">Cantidad</th></tr></thead>
<tbody><tr><td headers="item">Cuadernos</td><td headers="quantity">12</td></tr></tbody></table>
<p><a href="${fixture.uri}">${fixture.link}</a></p></main></html>`;
}

function dictionary(value: unknown): Dict | undefined {
	return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Dict : undefined;
}

function list(value: unknown): unknown[] {
	if (value === undefined || value === null) return [];
	return Array.isArray(value) ? value : [value];
}

function pdfReference(value: unknown): value is string {
	return typeof value === 'string' && /^\d+ \d+ R$/u.test(value);
}

function inspectGraph(document: QpdfDocument) {
	assert(document.qpdf[0].jsonversion === 2, 'The structural oracle requires qpdf JSON version 2');
	const objects = document.qpdf[1];
	const resolve = (value: unknown) => pdfReference(value) ? objects[`obj:${value}`]?.value : value;
	const dict = (value: unknown) => dictionary(resolve(value));
	const children = (value: unknown) => {
		const resolved = resolve(value);
		return Array.isArray(resolved) ? resolved : list(value);
	};
	const catalog = dict(dict(objects.trailer?.value)?.['/Root']);
	assert(catalog?.['/Type'] === '/Catalog', 'Missing PDF catalog');
	const structureRef = catalog['/StructTreeRoot'];
	const root = dict(structureRef);
	assert(structureRef === undefined || root?.['/Type'] === '/StructTreeRoot', 'Invalid structure tree reference');

	const pages = document.pages.map(({ object, contents }) => {
		const page = dict(object);
		assert(page?.['/Type'] === '/Page', 'Missing or invalid PDF page');
		return {
			reference: object,
			contentHashes: contents.map((reference) => {
				const stream = objects[`obj:${reference}`]?.stream;
				assert(stream?.data && stream.dict['/Filter'] === undefined, 'Missing or undecoded page content in oracle JSON');
				return createHash('sha256').update(Buffer.from(stream.data, 'base64')).digest('hex');
			}),
			parentKey: page['/StructParents'],
			links: list(resolve(page['/Annots'])).flatMap((annotationRef) => {
				const annotation = dict(annotationRef);
				assert(annotation, 'Dangling page annotation');
				if (annotation['/Subtype'] !== '/Link') return [];
				const action = dict(annotation['/A']);
				return [{
					reference: annotationRef, parentKey: annotation['/StructParent'], page: annotation['/P'],
					uri: action?.['/S'] === '/URI' ? action['/URI'] : undefined,
				}];
			}),
		};
	});

	const problems: string[] = [];
	function treeEntries(root: Dict | undefined, field: '/Nums' | '/Names'): [unknown, unknown][] {
		const visited = new Set<object>();
		const entries: [unknown, unknown][] = [];
		function visit(node: Dict, depth: number): void {
			assert(depth <= 32 && !visited.has(node), `Invalid or repeated ${field} tree node`);
			visited.add(node);
			const values = list(resolve(node[field]));
			assert(values.length % 2 === 0, `Invalid ${field} tree pairs`);
			for (let index = 0; index < values.length; index += 2) entries.push([values[index], values[index + 1]]);
			for (const kid of list(resolve(node['/Kids']))) {
				const child = dict(kid);
				assert(child, `Dangling ${field} tree child`);
				visit(child, depth + 1);
			}
		}
		if (root) visit(root, 0);
		return entries;
	}
	const parentTree = new Map<number, unknown>();
	for (const [key, owner] of treeEntries(dict(root?.['/ParentTree']), '/Nums')) {
		assert(typeof key === 'number' && Number.isInteger(key) && key >= 0 && !parentTree.has(key), 'Invalid or duplicate ParentTree key');
		parentTree.set(key, owner);
	}
	const idTreeRoot = dict(root?.['/IDTree']);
	const idTree = new Map<string, unknown>();
	for (const [id, owner] of treeEntries(idTreeRoot, '/Names')) {
		assert(typeof id === 'string' && !idTree.has(id), 'Invalid or duplicate IDTree key');
		idTree.set(id, owner);
	}

	const roles: string[] = [];
	const elements = new Set<object>();
	const mcids: { page: unknown; id: number; owner: unknown }[] = [];
	const objectReferences: { page: unknown; annotation: unknown; owner: unknown }[] = [];
	const elementIds = new Map<unknown, Dict>();
	const tableHeaderReferences: unknown[] = [];
	function walk(kid: unknown, owner: unknown, page: unknown, depth: number): void {
		assert(depth <= 64 && elements.size < 10_000, 'Structure walk exceeds the bounded fixture budget');
		if (typeof kid === 'number') {
			mcids.push({ page, id: kid, owner });
			return;
		}
		const item = dict(kid);
		assert(item, 'Structure child does not resolve to a dictionary');
		const childPage = item['/Pg'] ?? page;
		if (item['/Type'] === '/OBJR') {
			objectReferences.push({ page: childPage, annotation: item['/Obj'], owner });
			return;
		}
		if (item['/Type'] === '/MCR') {
			assert(typeof item['/MCID'] === 'number', 'Marked-content reference has no MCID');
			mcids.push({ page: childPage, id: item['/MCID'], owner });
			return;
		}
		assert(typeof item['/S'] === 'string' && !elements.has(item), 'Invalid or repeated structure element');
		elements.add(item);
		roles.push(item['/S']);
		if (resolve(item['/P']) !== resolve(owner)) problems.push('structure child has the wrong parent');
		if (item['/ID'] !== undefined) {
			if (elementIds.has(item['/ID'])) problems.push('duplicate structure element ID');
			elementIds.set(item['/ID'], item);
		}
		for (const attribute of list(resolve(item['/A']))) {
			tableHeaderReferences.push(...list(resolve(dict(attribute)?.['/Headers'])));
		}
		for (const child of children(item['/K'])) walk(child, kid, childPage, depth + 1);
	}
	for (const child of children(root?.['/K'])) walk(child, structureRef, undefined, 0);

	const pageParentKeys = pages.flatMap((page) => page.parentKey === undefined ? [] : [page.parentKey]);
	const annotationParentKeys = pages.flatMap(({ links }) => links.flatMap((link) => link.parentKey === undefined ? [] : [link.parentKey]));
	const parentKeys = new Set([...pageParentKeys, ...annotationParentKeys]);
	if (parentKeys.size !== pageParentKeys.length + annotationParentKeys.length) {
		problems.push('duplicate structure parent keys');
	}
	if (!root && parentKeys.size > 0) problems.push('structure parent keys remain without a structure tree');
	if (root && (parentKeys.size !== parentTree.size || [...parentTree.keys()].some((key) => !parentKeys.has(key)))) {
		problems.push('ParentTree keys differ from page and annotation keys');
	}
	const parentTreeNextKey = root?.['/ParentTreeNextKey'];
	if (typeof parentTreeNextKey === 'number' && [...parentTree.keys()].some((key) => key >= parentTreeNextKey)) {
		problems.push('ParentTreeNextKey reuses an existing key');
	}
	for (const [id, reference] of idTree) {
		if (!elementIds.has(id) || dict(reference) !== elementIds.get(id)) problems.push('IDTree entry does not resolve to its element');
	}
	const mappedTableHeaders = tableHeaderReferences.filter((id) =>
		typeof id === 'string' && elementIds.get(id)?.['/S'] === '/TH' && dict(idTree.get(id)) === elementIds.get(id)).length;
	if (mappedTableHeaders !== tableHeaderReferences.length) problems.push('table header reference is missing its IDTree entry');
	let mappedMcids = 0;
	const seenMcids = new Set<string>();
	for (const { page, id, owner } of mcids) {
		const key = pages.find(({ reference }) => reference === page)?.parentKey;
		const parents = typeof key === 'number' ? resolve(parentTree.get(key)) : undefined;
		const pair = `${page}/${id}`;
		if (seenMcids.has(pair) || !Array.isArray(parents) || resolve(parents[id]) !== resolve(owner)) {
			problems.push('marked content lacks its matching page ParentTree entry');
		} else {
			mappedMcids++;
		}
		seenMcids.add(pair);
	}
	let mappedLinks = 0;
	const matchedObjectReferences = new Set<object>();
	for (const page of pages) {
		for (const link of page.links) {
			if (link.page !== undefined && link.page !== page.reference) problems.push('link /P points to another page');
			const reference = objectReferences.find(({ page: targetPage, annotation }) => annotation === link.reference && targetPage === page.reference);
			const parent = typeof link.parentKey === 'number' ? parentTree.get(link.parentKey) : undefined;
			if (reference && parent !== undefined && resolve(parent) === resolve(reference.owner)) {
				mappedLinks++;
				matchedObjectReferences.add(reference);
			}
		}
	}
	if (root && (matchedObjectReferences.size !== objectReferences.length || mappedLinks !== annotationParentKeys.length)) {
		problems.push('tagged annotations do not match page OBJR and ParentTree entries');
	}
	return {
		hasStructureTree: root !== undefined, marked: dict(catalog['/MarkInfo'])?.['/Marked'] === true,
		language: catalog['/Lang'] ?? null, roles, elementIds: elementIds.size, tableHeaderReferences: tableHeaderReferences.length, mappedTableHeaders, hasIdTree: idTreeRoot !== undefined,
		parentTreeKeys: [...parentTree.keys()], parentTreeNextKey: parentTreeNextKey ?? null,
		pageParentKeys, annotationParentKeys, mcids: mcids.length, mappedMcids, objectReferences: objectReferences.length, mappedLinks,
		linksByPage: pages.map(({ links }) => links.map(({ uri }) => uri ?? null)),
		pageContentHashes: pages.map(({ contentHashes }) => contentHashes), problems,
	};
}

function verifyText(text: string, expected: readonly Fixture[]): void {
	const pages = text.normalize('NFC').trimEnd().split('\f');
	assert(pages.length === expected.length, 'Poppler text pages differ from expected physical pages');
	for (const [index, fixture] of expected.entries()) {
		const text = pages[index]!.replace(/\s+/gu, ' ');
		let previous = -1;
		for (const marker of [fixture.heading, fixture.body, fixture.section, 'Unidades por artículo', 'Cuadernos', '12', fixture.link]) {
			const position = text.indexOf(marker);
			assert(position > previous, `Page ${index + 1} has missing or unordered Unicode text: ${marker}`);
			previous = position;
		}
	}
}

function probe(directory: string) {
	function qpdf(args: string[]): string {
		return run(DOCKER, ['run', '--rm', '--pull=never', '--network=none', '--mount', `type=bind,source=${directory},target=/proof,readonly`, '--entrypoint', 'qpdf', TOOLBOX, ...args]);
	}
	function measure(name: string, args: string[], expected: readonly Fixture[]) {
		const filename = `${name}.pdf`;
		const pdf = join(directory, filename);
		const time = join(directory, `${name}.time`);
		const started = performance.now();
		const nativeReceipt = JSON.parse(run('/usr/bin/time', ['-f', '%M', '-o', time, CLI, ...args, '--output', pdf])) as unknown;
		const wallMs = Math.round(performance.now() - started);
		const peakRssKiB = Number(readFileSync(time, 'utf8').trim());
		const bytes = statSync(pdf).size;
		assert(bytes > 0 && bytes <= MAX_PDF_BYTES && Number.isSafeInteger(peakRssKiB) && peakRssKiB > 0, 'Sample exceeded the fixture budget or lacks native measurements');
		const check = qpdf(['--check', `/proof/${filename}`]);
		const rawGraph = qpdf(['--json', '--json-stream-data=inline', '--decode-level=generalized', '--compress-streams=n', `/proof/${filename}`]);
		const graph = JSON.parse(rawGraph) as QpdfDocument;
		const info = run('pdfinfo', [pdf]);
		const structure = run('pdfinfo', ['-struct', pdf]);
		const text = run('pdftotext', ['-enc', 'UTF-8', pdf, '-']);
		for (const [suffix, content] of Object.entries({ qpdf: check, json: rawGraph, info, structure, txt: text })) {
			writeFileSync(join(directory, `${name}.${suffix}`), content);
		}
		assert(graph.pages.length === expected.length, `${name} page count differs`);
		assert(Number(/^Pages:\s+(\d+)/mu.exec(info)?.[1]) === expected.length, `${name} Poppler page count differs`);
		verifyText(text, expected);
		const tagged = /^Tagged:\s+yes\s*$/mu.test(info);
		const structureGraph = inspectGraph(graph);
		const linksPreserved = JSON.stringify(structureGraph.linksByPage) === JSON.stringify(expected.map(({ uri }) => [`u:${uri}`]));
		const orderedRoles = (roles: readonly string[]) => {
			let previous = -1;
			for (const role of roles) {
				previous = structureGraph.roles.indexOf(role, previous + 1);
				if (previous < 0) return false;
			}
			return true;
		};
		const structurePreserved = tagged && structureGraph.hasStructureTree && structureGraph.marked && structureGraph.language === 'u:es'
			&& structureGraph.problems.length === 0 && structureGraph.mcids > 0 && structureGraph.mcids === structureGraph.mappedMcids
			&& structureGraph.mappedLinks === expected.length && linksPreserved
			&& orderedRoles(expected.flatMap(() => ['/H1', '/H2', '/Table', '/Link']));
		return {
			name, pages: expected.length, bytes, sha256: fingerprint(pdf), wallMs, peakRssKiB, nativeReceipt,
			text: 'selectable-unicode-in-order', qpdf: 'clean', linksPreserved, tagged,
			structure: structurePreserved ? 'verified-fixture-mappings' : 'unsupported',
			...structureGraph,
		};
	}

	function render(name: string, fixture: Fixture, repeat?: { count: number; allowLargeOutput: boolean }) {
		const operation = repeat ? 'repeat' : 'render';
		const jobFile = join(directory, `${name}.job.json`);
		writeFileSync(jobFile, JSON.stringify({
			contractVersion: 0, operation, html: html(fixture), size: 'A4', network: false, js: false,
			...(repeat ? { repeat } : {}),
		}));
		return measure(name, ['render', '--job', jobFile], repeat ? Array.from({ length: repeat.count }, () => fixture) : [fixture]);
	}

	const [operations, education] = fixtures;
	const first = render('render-operations', operations);
	const second = render('render-education', education);
	for (const baseline of [first, second]) {
		assert(baseline.structure === 'verified-fixture-mappings'
			&& baseline.pageParentKeys.length === 1 && baseline.annotationParentKeys.length === 1
			&& baseline.hasIdTree && baseline.mappedTableHeaders === 2,
		`${baseline.name} lacks the pinned source structure: ${JSON.stringify(baseline)}`);
	}
	const boundedRepeat = render('bounded-repeat', operations, { count: REPEAT_COUNT, allowLargeOutput: false });
	const fileRepeat = render('file-backed-repeat', operations, { count: REPEAT_COUNT, allowLargeOutput: true });
	const merged = measure('file-merge', ['merge', '--input', join(directory, 'render-operations.pdf'), '--input', join(directory, 'render-education.pdf')], fixtures);
	const sameContent = (sample: ReturnType<typeof measure>, sources: (typeof first)[]) => ({
		...sample,
		pageContentMatchesSource: JSON.stringify(sample.pageContentHashes) === JSON.stringify(sources.map((source) => source.pageContentHashes[0])),
	});
	const repeatSources = Array.from({ length: REPEAT_COUNT }, () => first);
	return { oracle: qpdf(['--version']).split('\n')[0], samples: [
		first, second, sameContent(boundedRepeat, repeatSources), sameContent(fileRepeat, repeatSources), sameContent(merged, [first, second]),
	] };
}

const workspace = dirname(run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir']).trim());
env.YAMPDF_HOME ??= workspace;
assert(run('git', ['status', '--porcelain', '--', 'product/yampdf/core']).trim() === '', 'Build provenance requires a clean core source tree');
run('cargo', ['build', '--locked', '--offline', '--release', '--manifest-path', join(CORE, 'Cargo.toml'),
	'--target-dir', TARGET, '--bin', 'yampdf', '--bin', 'yampdf-engine'], 600_000);
const verification = JSON.parse(run(ENGINE, ['verify', 'offline'])) as { ok?: boolean; version?: string; sha256?: string };
assert(verification.ok === true && verification.version && /^[0-9a-f]{64}$/u.test(verification.sha256 ?? ''), 'The installed browser did not verify against the managed pin');
const scratch = join(workspace, '.cache/tmp');
mkdirSync(scratch, { recursive: true });
const directory = mkdtempSync(join(scratch, 'tagged-pdf-probe-'));
const keep = process.env.YAMPDF_TAGGED_PDF_KEEP === '1';
try {
	const { samples, oracle } = probe(directory);
	console.log(JSON.stringify({
		checkout: run('git', ['rev-parse', 'HEAD']).trim(),
		coreTree: run('git', ['rev-parse', 'HEAD:product/yampdf/core']).trim(),
		cli: JSON.parse(run(CLI, ['version'])), cliSha256: fingerprint(CLI),
		chromium: { version: verification.version, sha256: verification.sha256 },
		qpdf: oracle, poppler: spawnSync('pdftotext', ['-v'], { encoding: 'utf8', env }).stderr?.split('\n')[0],
		platform: `${process.platform}/${process.arch}`,
		...(keep ? { artifactDirectory: directory } : {}),
		samples,
	}, null, 2));
} catch (error) {
	if (keep) console.error(`Probe artifacts: ${directory}`);
	throw error;
} finally {
	if (!keep) rmSync(directory, { recursive: true, force: true });
}
