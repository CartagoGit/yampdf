// Necessity: measure the public JavaScript packages in the pinned Node runtime
// inside the existing toolbox; a Bun wrapper would add another runtime boundary.
import { readFile, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const installRoot = dirname(dirname(fileURLToPath(import.meta.url)));

function cgroupCpuUsec() {
	try {
		for (const line of require('node:fs').readFileSync('/sys/fs/cgroup/cpu.stat', 'ascii').split('\n')) {
			const [name, value] = line.trim().split(/\s+/u);
			if (name === 'usage_usec' && /^\d+$/u.test(value ?? '')) return Number(value);
		}
	} catch { /* cgroup CPU accounting may be unavailable in the runtime. */ }
	return null;
}

function cgroupMemoryPeakBytes() {
	for (const path of ['/sys/fs/cgroup/memory.peak', '/sys/fs/cgroup/memory/memory.max_usage_in_bytes']) {
		try {
			const value = require('node:fs').readFileSync(path, 'ascii').trim();
			if (/^\d+$/u.test(value)) return Number(value);
		} catch { /* use the next supported cgroup path */ }
	}
	return null;
}

async function main() {
	if (process.argv[2] === '--probe') {
		const [yampdf, pdfLib] = await Promise.all([import('yampdf'), import('pdf-lib')]);
		const yampdfPackage = JSON.parse(await readFile(join(installRoot, 'node_modules/yampdf/package.json'), 'utf8'));
		const pdfLibPackage = JSON.parse(await readFile(join(installRoot, 'node_modules/pdf-lib/package.json'), 'utf8'));
		process.stdout.write(JSON.stringify({ nodeVersion: process.version, yampdfVersion: yampdfPackage.version,
			pdfLibVersion: pdfLibPackage.version, yampdfMergeBytes: typeof yampdf.mergeBytes,
			pdfLibDocument: typeof pdfLib.PDFDocument?.create }));
		return;
	}
	if (process.argv.length !== 6) throw new Error('usage: participant_helper.script.mjs <yampdf|pdf-lib> <source-count> <manifest.json> <output.pdf>');
	const [, , participant, count, manifestPath, outputPath] = process.argv;
	const expected = Number(count);
	if (!Number.isSafeInteger(expected) || expected < 2) throw new Error('Invalid memory-merge source count.');
	if (participant !== 'yampdf' && participant !== 'pdf-lib') throw new Error(`Unsupported JavaScript participant: ${participant}`);
	const cpuBefore = cgroupCpuUsec();
	const started = process.hrtime.bigint();
	const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
	if (manifest.inputMode !== 'memory' || !Array.isArray(manifest.sourcesBase64) || manifest.sourcesBase64.length !== expected
		|| manifest.workloadId !== `merge-${expected}-ordered-memory` || manifest.sourceDigests?.length !== expected) {
		throw new Error('JavaScript memory-merge input differs from the declared source count or workload.');
	}
	const sourceBytes = manifest.sourcesBase64.map((base64) => {
		if (typeof base64 !== 'string') throw new Error('Memory source is not base64 text.');
		const bytes = Buffer.from(base64, 'base64');
		if (bytes.toString('base64') !== base64) throw new Error('Memory source contains noncanonical base64.');
		return bytes;
	});
	let outputBytes;
	let version;
	if (participant === 'yampdf') {
		const yampdf = await import('yampdf');
		version = JSON.parse(await readFile(join(installRoot, 'node_modules/yampdf/package.json'), 'utf8')).version;
		outputBytes = yampdf.mergeBytes(sourceBytes);
	} else {
		const { PDFDocument } = await import('pdf-lib');
		version = JSON.parse(await readFile(join(installRoot, 'node_modules/pdf-lib/package.json'), 'utf8')).version;
		const merged = await PDFDocument.create();
		for (const sourceBytesForDocument of sourceBytes) {
			const source = await PDFDocument.load(sourceBytesForDocument);
			const pages = await merged.copyPages(source, source.getPageIndices());
			for (const page of pages) merged.addPage(page);
		}
		outputBytes = await merged.save();
	}
	await writeFile(outputPath, outputBytes);
	const wallMs = Number(process.hrtime.bigint() - started) / 1_000_000;
	const cpuAfter = cgroupCpuUsec();
	const output = await stat(outputPath);
	process.stdout.write(JSON.stringify({ schemaVersion: 1, participant, version, runtime: process.version,
		platform: process.platform, architecture: process.arch, wallMs,
		processTreeCpuMs: cpuBefore !== null && cpuAfter !== null ? (cpuAfter - cpuBefore) / 1000 : null,
		peakProcessTreeBytes: cgroupMemoryPeakBytes(), outputBytes: output.size,
		operation: participant === 'yampdf' ? 'yampdf.mergeBytes' : 'PDFDocument.load+copyPages+addPage+save' }));
}

main().catch((error) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
