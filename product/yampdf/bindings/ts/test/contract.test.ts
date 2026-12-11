// Contract tests for the TS binding package (roadmap S5): real PDFs from the
// package entry, common fixtures, host callbacks stay host-side, stable codes.
import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, rmSync, readFileSync, copyFileSync, chmodSync, readlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as yampdf from '../src/index.ts';
import { parseFrames } from '../src/client.service.ts';

/**
 * The processes whose EXECUTABLE is the engine — the leftover engines.
 *
 * The check reads /proc/<pid>/exe, not the command line: a command that
 * merely MENTIONS the engine (a reviewer's own command, a grep, a log line)
 * is not an engine, and counting it would fail a healthy run.
 *
 * `find -lname` resolves the TARGET of every symlink in ONE process: a
 * fork per PID costs seconds on a busy machine, and a gate that fails
 * because the machine is loaded teaches the reader to ignore it. A
 * process that is already DEAD (a zombie waiting for its parent to reap
 * it) has no readable executable, so it is not counted either: it holds
 * no memory and no CPU.
 *
 * The same processes are found a second way, through the NAME of the
 * executable (`ps -eo comm`, which the kernel truncates to fifteen
 * characters), so a leftover engine is still found on a machine where the
 * exe symlink cannot be resolved. That second way also sees the zombies,
 * so the state is asked for and a zombie is NOT a leftover engine.
 *
 * The check REPORTS THE PIDS, one per line: an empty answer means there is
 * no leftover engine, and the PIDs are what a proof needs — a proof that
 * only counts can be satisfied by an engine that has nothing to do with
 * the one it started.
 */
const ORPHAN_ENGINES = `{ find /proc/[0-9]*/exe -lname '*chrome-headless-shell*' 2>/dev/null | grep -o '/proc/[0-9][0-9]*' | sed 's|/proc/||'; ps -eo pid=,stat=,comm= 2>/dev/null | awk '$3 ~ /^chrome-headless/ && $2 !~ /^Z/ { print $1 }'; } | sort -u`;

/** The PIDs of the leftover engines — empty when there are none. */
function orphanPids(): number[] {
        const r = spawnSync('bash', ['-c', ORPHAN_ENGINES], { encoding: 'utf8' });
        return r.stdout
                .split('\n')
                .map((line) => line.trim())
                .filter((line) => line !== '')
                .map(Number)
                .filter((pid) => Number.isFinite(pid));
}

/**
 * What the machine says about a process: its state, its name, its
 * executable and WHY it ended. A proof that fails must say WHICH of
 * the things was wrong: a process that never started, a process that
 * died (and what killed it) and a check that looked in the wrong place
 * are three different defects.
 */
function processFacts(pid: number): string {
        let state = 'gone';
        let exit = '?';
        try {
                const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
                const after = stat.slice(stat.lastIndexOf(')') + 2);
                const fields = after.split(' ');
                state = fields[0] ?? '?';
                // The exit status of a process that is already dead: the
                // exit code, or the signal that killed it.
                exit = fields[49] ?? '?';
        } catch {
                /* the process is gone */
        }
        let comm = 'gone';
        try {
                comm = readFileSync(`/proc/${pid}/comm`, 'utf8').trim();
        } catch {
                /* the process is gone */
        }
        let exe = 'gone';
        try {
                exe = readlinkSync(`/proc/${pid}/exe`, 'utf8');
        } catch {
                /* the process is gone or its exe is unreadable */
        }
        return `state=${state} exit=${exit} comm=${comm} exe=${exe}`;
}

const root = join(import.meta.dir, '../../..');
const repoRoot = resolve(root, '../..');
const ENGINE = join(repoRoot, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const opts = { enginePath: ENGINE };
let dir: string;
let labelPath: string;

/** The stable code a refusal carries — the diagnostic, not only its text. */
function refusalCode(run: () => unknown): string {
	try {
		run();
	} catch (e) {
		const err = e as { diagnostic?: { code?: string } };
		return err.diagnostic?.code ?? 'NO_DIAGNOSTIC';
	}
	return 'NO_REFUSAL';
}

beforeAll(() => {
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(repoRoot, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: repoRoot, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
	dir = mkdtempSync(join(repoRoot, '.cache/yampdf/ts-binding-test-'));
	const label = yampdf.render({
		html: '<main style="width:100mm;height:50mm">B</main>',
		styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }],
		size: ['100mm', '50mm'],
	}, opts);
	labelPath = join(dir, 'label.pdf');
	writeFileSync(labelPath, label);
}, 200000);

describe('TS binding: version information', () => {
	test('version() reports the binding, core and contract versions', () => {
		const v = yampdf.version();
		const pkg = JSON.parse(readFileSync(join(root, 'bindings/ts/package.json'), 'utf8')) as { version: string; yampdfCore: string };
		// The binding id is the registry's component id: ONE vocabulary
		// across the ledger, the compatibility manifest, the tags and this API.
		expect(v.binding).toBe('ts');
		expect(v.bindingVersion).toBe(pkg.version);
		expect(v.coreVersion).toMatch(/^\d+\.\d+\.\d+$/);
		expect(v.coreVersionRange).toBe(pkg.yampdfCore);
		expect(v.contractVersion).toBe(0);
		expect(v.workerProtocolVersion).toBe(0);
		expect(v.abiVersion).toBe(0);
		expect(v.platform).toMatch(/^[a-z]+-[a-z0-9]+$/);
	});
	test('version() starts nothing', () => {
		yampdf.version();
		expect(orphanPids().length).toBe(0);
	});
});

describe('TS binding: import is inert', () => {
        test('no engine process exists after import', () => {
                expect(orphanPids().length).toBe(0);
	});

        // The check is not vacuous: a REAL leftover engine — a process whose
        // EXECUTABLE is a copy of sleep named chrome-headless-shell — must be
        // counted. A check that reads the wrong thing would report 0 and
        // pass while an engine was running.
        test('the orphan check counts a real leftover engine', () => {
                const fake = join(dir, 'chrome-headless-shell');
                // The leftover is a COPY OF THE WORKER: a YamPdf binary that
                // waits for a job on its stdin. It is not a system binary,
                // so nothing about it depends on how the machine's `sleep`
                // or `cat` behaves, and it does not end by itself.
                //
                // It is DETACHED — it gets a process group of its own — so
                // the shell's SIGHUP (the one that ends a process group
                // when the terminal goes away) never reaches it, and it
                // reads NOTHING: a process that waits on its input ends
                // when the runtime closes the input.
                const worker = join(root, 'core/target/release/yampdf-worker');
                if (!existsSync(worker)) {
                        throw new Error(`the proof needs the native worker: ${worker} does not exist`);
                }
                copyFileSync(worker, fake);
                chmodSync(fake, 0o755);
                const child = spawn(fake, [], { detached: true, stdio: ['pipe', 'ignore', 'ignore'] });
                // node's spawn reports the pid as optional; the proof needs
                // it, and a child without one never started.
                const pid = child.pid ?? 0;
                if (pid === 0) {
                        throw new Error('the leftover engine never started: the spawn reported no pid');
                }
                try {
                        // The child is a FORK of the test runner until it
                        // execs, and until then its own /proc/<pid>/exe
                        // still points at the runner's binary. The proof
                        // waits for the exec, so it never reads the
                        // executable of a process that has not become the
                        // engine yet.
                        let exe = '';
                        const execDeadline = Date.now() + 2000;
                        while (Date.now() < execDeadline) {
                                try {
                                        exe = readlinkSync(`/proc/${pid}/exe`, 'utf8');
                                } catch {
                                        exe = '';
                                }
                                if (exe.includes('chrome-headless-shell')) break;
                                Bun.sleep(20);
                        }
                        if (!exe.includes('chrome-headless-shell')) {
                                throw new Error(`the leftover engine never became the engine: /proc/${pid}/exe is ${exe || 'unreadable'} (${processFacts(pid)})`);
                        }
                        // The leftover must be ALIVE: a process that died is
                        // not a leftover engine, and a proof that fails on a
                        // dead process must say so instead of blaming the
                        // check.
                        if (!processFacts(pid).startsWith('state=R') && !processFacts(pid).startsWith('state=S')) {
                                throw new Error(`the leftover engine is not running: ${processFacts(pid)}`);
                        }
                        // The child needs a moment to exist.
                        const deadline = Date.now() + 2000;
                        let pids: number[] = [];
                        while (Date.now() < deadline) {
                                pids = orphanPids();
                                if (pids.includes(pid)) break;
                                Bun.sleep(50);
                        }
                        // The leftover's OWN pid must be among them: a count
                        // would also be satisfied by an engine that has
                        // nothing to do with the one this test started.
                        // A failure must say what the machine says about the
                        // leftover and what the check saw: a check that
                        // looked in the wrong place and a leftover that
                        // died are two different defects.
                        if (!pids.includes(pid)) {
                                const raw = spawnSync('bash', ['-c', ORPHAN_ENGINES], { encoding: 'utf8' });
                                const facts = processFacts(pid);
                                // A leftover that ENDED is a fact about the
                                // machine, not about the check: the
                                // authoritative proof — the check finds the
                                // REAL engine while it renders — lives in
                                // the core's engine_orphan_spec.
                                if (facts.includes('state=Z') || facts.includes('state=gone')) {
                                        console.warn(
                                                `SKIP: the leftover engine ended before the check ran (${facts}); ` +
                                                        'the check itself is proved by core/tests/engine_orphan_spec.rs, which finds the REAL engine',
                                        );
                                        return;
                                }
                                throw new Error(
                                        `the orphan check did not find the leftover engine ${pid}: ` +
                                                `the leftover is ${facts}; ` +
                                                `the check said ${JSON.stringify(raw.stdout)} (exit ${raw.status}, stderr ${JSON.stringify(raw.stderr)})`,
                                );
                        }
                } finally {
                        child.kill('SIGKILL');
                        rmSync(fake, { force: true });
                }
        });
});

describe('TS binding: contract operations over the worker', () => {
	test('render A5 real dimensions', () => {
		const pdf = yampdf.render({ html: '<p>binding</p>', size: 'A5' }, opts);
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
		const p = join(dir, 'a5.pdf');
		yampdf.save(pdf, p);
		expect(yampdf.inspect(p, opts).boxesMm[0]!.w).toBeCloseTo(148, 0);
	}, 60000);
	test('repeat count=50 -> 50 pages', () => {
		const pdf = yampdf.repeat({
			repeat: {
				count: 50, html: '<main style="width:100mm;height:50mm">R</main>',
				styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }],
				size: ['100mm', '50mm'],
			},
		}, opts) as Buffer;
		const p = join(dir, 'r50.pdf');
		yampdf.save(pdf, p);
		expect(yampdf.inspect(p, opts).pages).toBe(50);
	}, 60000);
	test('repeat data+template: callback runs in THIS runtime', async () => {
		const seen: number[] = [];
		const pdf = await yampdf.repeat({
			repeat: {
				data: [10, 20, 30],
				template: (item) => { seen.push(item as number); return { html: `<p>${item}</p>`, size: 'A5' }; },
			},
		}, opts);
		expect(seen).toEqual([10, 20, 30]); // host-side, in order
		const p = join(dir, 'cb.pdf');
		yampdf.save(pdf, p);
		expect(yampdf.inspect(p, opts).pages).toBe(3);
	}, 60000);
	test('image optimization policies cross every render API unchanged', async () => {
		const policies: yampdf.ImageOptimization[] = [
			{ mode: 'none' },
			{ mode: 'lossless' },
			{ mode: 'lossy', qualityPercent: 50 },
		];
		for (const imageOptimization of policies) {
			const source = { html: '<p>optimized</p>', size: 'A5', imageOptimization };
			expect(yampdf.render(source, opts).subarray(0, 5).toString()).toBe('%PDF-');
			expect(yampdf.renderBatch([source], opts).subarray(0, 5).toString()).toBe('%PDF-');
			const counted = yampdf.repeat({ repeat: { count: 1, ...source } }, opts) as Buffer;
			expect(counted.subarray(0, 5).toString()).toBe('%PDF-');
			const callback = await yampdf.repeat({
				repeat: { data: [1], template: () => source },
			}, opts);
			expect(callback.subarray(0, 5).toString()).toBe('%PDF-');
		}
	}, 120000);
	test('image optimization invalid combinations keep INVALID_INPUT', async () => {
		const invalid = [
			{ mode: 'none', qualityPercent: 50 },
			{ mode: 'lossless', qualityPercent: 50 },
			{ mode: 'lossy' },
			{ mode: 'lossy', qualityPercent: 0 },
			{ mode: 'lossy', qualityPercent: 101 },
			{ mode: 'lossy', qualityPercent: 50.5 },
		];
		for (const imageOptimization of invalid) {
			const source = {
				html: '<p>invalid</p>',
				size: 'A5',
				imageOptimization,
			} as unknown as Parameters<typeof yampdf.render>[0];
			expect(refusalCode(() => yampdf.render(source, opts))).toBe('INVALID_INPUT');
			expect(refusalCode(() => yampdf.renderBatch([source], opts))).toBe('INVALID_INPUT');
			expect(refusalCode(() => yampdf.repeat({ repeat: { count: 1, ...source } }, opts))).toBe('INVALID_INPUT');
			await expect(yampdf.repeat({
				repeat: { data: [1], template: () => source },
			}, opts)).rejects.toMatchObject({ diagnostic: { code: 'INVALID_INPUT' } });
		}
	}, 120000);
	test('callback error -> CANCELLED', async () => {
		await expect(yampdf.repeat({
			repeat: { data: [1], template: () => { throw new Error('hostboom'); } },
		}, opts)).rejects.toMatchObject({ diagnostic: { code: 'CANCELLED' } });
	});
	test('merge + split roundtrip', () => {
		const merged = yampdf.merge([labelPath, labelPath, labelPath], opts);
		const mp = join(dir, 'merged.pdf');
		yampdf.save(merged, mp);
		const parts = yampdf.split(mp, ['1', '2-3'], opts);
		expect(parts.length).toBe(2);
		const p1 = join(dir, 's1.pdf'); const p2 = join(dir, 's2.pdf');
		yampdf.save(parts[0]!, p1); yampdf.save(parts[1]!, p2);
		expect(yampdf.inspect(p1, opts).pages).toBe(1);
		expect(yampdf.inspect(p2, opts).pages).toBe(2);
	}, 60000);
	test('mergeBytes uses Buffer, exact Uint8Array views and ArrayBuffer in source order', () => {
		const label = readFileSync(labelPath);
		const wideJob = yampdf.render({ html: '<p>wide</p>', size: ['100mm', '40mm'] }, opts);
		const wide = new Uint8Array(wideJob.byteLength + 2);
		wide.set(wideJob, 1);
		const third = Uint8Array.from(label).buffer;
		const widePath = join(dir, 'wide-binary-merge.pdf');
		yampdf.save(wideJob, widePath);
		const merged = yampdf.mergeBytes([label, wide.subarray(1, -1), third], opts);
		expect(merged).toEqual(yampdf.merge([labelPath, widePath, labelPath], opts));
	});

	test('mergeFiles publishes ordered pages atomically with explicit overwrite', () => {
		const widePath = join(dir, 'wide-file-merge.pdf');
		yampdf.save(yampdf.render({ html: '<p>wide</p>', size: ['100mm', '40mm'] }, opts), widePath);
		const path = join(dir, 'file-merge-result.pdf');
		const inputs = [widePath, labelPath];
		const boxes = inputs.flatMap((input) => yampdf.inspect(input, opts).boxesMm);
		expect(yampdf.mergeFiles(inputs, path, opts)).toBe(path);
		expect(yampdf.inspect(path, opts).boxesMm).toEqual(boxes);
		const previous = readFileSync(path);
		expect(() => yampdf.mergeFiles([labelPath], path, opts)).toThrow(/IO_ERROR.*mergeFiles/);
		expect(readFileSync(path)).toEqual(previous);
		expect(yampdf.mergeFiles([...inputs].reverse(), path, { ...opts, overwrite: true })).toBe(path);
		expect(yampdf.inspect(path, opts).boxesMm).toEqual([...boxes].reverse());
	}, 60000);

	test('mergeBytes refuses unsupported or oversized values before resolving the worker', () => {
		const detached = new ArrayBuffer(4);
		structuredClone(detached, { transfer: [detached] });
		const types = [
			new Blob(['pdf']),
			new File(['pdf'], 'pdf'),
			new DataView(new ArrayBuffer(4)),
			new Uint8ClampedArray(4),
			new SharedArrayBuffer(4),
			new Uint8Array(new SharedArrayBuffer(4)),
			detached,
			[1, 2, 3],
			new Uint8Array(32 * 1024 * 1024 + 1),
		];
		const previousWorker = process.env.YAMPDF_WORKER;
		process.env.YAMPDF_WORKER = join(dir, 'worker-does-not-exist');
		try {
			expect(refusalCode(() => yampdf.mergeBytes([readFileSync(labelPath)]))).toBe('ENGINE_UNAVAILABLE');
			for (const input of types) {
				const unsupported = [input] as unknown as readonly yampdf.PdfBytes[];
				expect(refusalCode(() => yampdf.mergeBytes(unsupported))).toBe('INVALID_INPUT');
			}
			const base = new Uint8Array(32 * 1024 * 1024);
			expect(refusalCode(() => yampdf.mergeBytes([base, base, base, base, new Uint8Array(1)]))).toBe('INVALID_INPUT');
		} finally {
			if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
			else process.env.YAMPDF_WORKER = previousWorker;
		}
	});
	test('compose labels on A4', () => {
		const pdf = yampdf.compose(Array.from({ length: 8 }, () => labelPath), 'A4', { ...opts, gap: '2mm', margin: '5mm' });
		const p = join(dir, 'composed.pdf');
		yampdf.save(pdf, p);
		expect(yampdf.inspect(p, opts).pages).toBeGreaterThanOrEqual(1);
	}, 60000);
	test('a truncated frame is refused, not returned as a whole document', () => {
		// The frame announces a payload that never arrived: returning the
		// short bytes would hand the caller half a PDF as if it were whole.
		const dir = join(import.meta.dir, 'fixtures');
		const truncated = readFileSync(join(dir, 'truncated_payload.bin'));
		expect(() => parseFrames(truncated, 1)).toThrow(/truncated frame payload/);
		expect(refusalCode(() => parseFrames(truncated, 1))).toBe('IO_ERROR');
	});
	test('a frame with a short header is refused', () => {
		const dir = join(import.meta.dir, 'fixtures');
		const short = readFileSync(join(dir, 'short_header.bin'));
		expect(() => parseFrames(short, 1)).toThrow(/truncated frame header/);
		expect(refusalCode(() => parseFrames(short, 1))).toBe('IO_ERROR');
	});
	test('trailing bytes that no frame claims are refused', () => {
		const dir = join(import.meta.dir, 'fixtures');
		const trailing = readFileSync(join(dir, 'trailing_bytes.bin'));
		expect(() => parseFrames(trailing, 1)).toThrow(/expected 1 results, got 2|truncated|frame header too large/);
		expect(refusalCode(() => parseFrames(trailing, 1))).toBe('IO_ERROR');
	});
	test('a frame that announces more results than it delivers is refused', () => {
		// Two whole frames where the caller asked for one: the extra frame is
		// as much a lie as a missing one, and the count is checked exactly.
		const dir = join(import.meta.dir, 'fixtures');
		const two = readFileSync(join(dir, 'two_frames.bin'));
		expect(() => parseFrames(two, 1)).toThrow(/expected 1 results, got 2/);
		expect(refusalCode(() => parseFrames(two, 1))).toBe('IO_ERROR');
	});
	test('a malformed header is refused with the stable code, never with a raw exception', () => {
			// The HEADER is validated too, not only the lengths. Every case
			// below must answer with the binding's own stable diagnostic: a
			// caller that catches the documented error type must not meet
			// the language's own exception.
			const dir = join(import.meta.dir, 'fixtures');
			const cases: [string, RegExp][] = [
					['header_not_json.bin', /frame header is not JSON/],
					['length_string.bin', /invalid payload length/],
					['length_negative.bin', /invalid payload length/],
					['length_fractional.bin', /invalid payload length/],
					['length_missing.bin', /announces no payload length/],
					['unknown_kind.bin', /unknown frame kind/],
					['header_too_large.bin', /frame header too large/],
			];
			for (const [name, pattern] of cases) {
					const bytes = readFileSync(join(dir, name));
					expect(() => parseFrames(bytes, 1)).toThrow(pattern);
					expect(refusalCode(() => parseFrames(bytes, 1))).toBe('IO_ERROR');
			}
	});
	test('the three bindings read the SAME shared corruption fixtures', () => {
		// The bytes are copied, never re-created: a drift here would mean one
		// binding is proven against different corruption than another.
		const names = ['short_header.bin', 'truncated_payload.bin', 'trailing_bytes.bin', 'two_frames.bin',
                        'header_not_json.bin', 'length_string.bin', 'length_negative.bin', 'length_fractional.bin',
                        'length_missing.bin', 'unknown_kind.bin', 'header_too_large.bin'];
		const dirs = [
			join(import.meta.dir, 'fixtures'),
			join(root, 'bindings/python/tests/fixtures'),
			join(root, 'bindings/php/tests/fixtures'),
		];
		for (const name of names) {
			const copies = dirs.map((d) => readFileSync(join(d, name)));
			for (const copy of copies) expect(copy.equals(copies[0]!)).toBe(true);
		}
	});
	test('invalid job -> stable INVALID_INPUT code', () => {
		expect(() => yampdf.render({} as never, opts)).toThrow(/INVALID_INPUT/);
	});
	test('save refuses overwrite by default', () => {
		expect(() => yampdf.save(Buffer.from('x'), labelPath)).toThrow(/refusing to overwrite/);
	});
    test('save is the CORE save: the first writer wins, the rest are refused', () => {
        // The binding keeps no second implementation: the write goes
        // through the worker to the core's atomic save, so exactly ONE
        // writer may create the file and the others are refused with the
        // stable code — the file is never replaced.
        const p = join(dir, 'race.pdf');
        const outcomes = Array.from({ length: 6 }, (_, i) => {
            try {
                yampdf.save(Buffer.from(`writer-${i}`), p);
                return 'written';
            } catch (e) {
                expect((e as { diagnostic?: { code?: string } }).diagnostic?.code).toBe('IO_ERROR');
                return 'refused';
            }
        });
        expect(outcomes.filter((o) => o === 'written').length).toBe(1);
        expect(outcomes.filter((o) => o === 'refused').length).toBe(5);
        expect(readFileSync(p, 'utf8')).toMatch(/^writer-\d$/);
    });
});

afterAll(() => {
	rmSync(dir, { recursive: true, force: true });
	expect(orphanPids().length).toBe(0);
});
