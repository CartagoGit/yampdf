import { describe, expect, test, afterAll } from 'bun:test';
import { mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { save } from './save.service.ts';

const dir = mkdtempSync(join(tmpdir(), 'yampdf-save-test-'));
const bytes = Buffer.from('%PDF-1.7 fake-but-bytes');

afterAll(() => { rmSync(dir, { recursive: true, force: true }); });

describe('save (explicit IO, no engine)', () => {
	test('writes exact bytes to a new path', () => {
		const p = join(dir, 'a.pdf');
		expect(save(bytes, p)).toBe(p);
		expect(readFileSync(p).equals(bytes)).toBe(true);
	});
	test('refuses overwrite by default with IO_ERROR', () => {
		const p = join(dir, 'a.pdf');
		expect(() => save(Buffer.from('other'), p)).toThrow(/refusing to overwrite/);
		expect(readFileSync(p).equals(bytes)).toBe(true); // untouched
	});
	test('overwrite:true replaces content', () => {
		const p = join(dir, 'a.pdf');
		const next = Buffer.from('replacement');
		save(next, p, { overwrite: true });
		expect(readFileSync(p).equals(next)).toBe(true);
	});
	test('atomic: no temp leftovers after success or failure', () => {
		save(bytes, join(dir, 'b.pdf'));
		expect(readdirSync(dir).filter((f) => f.startsWith('.yampdf-save-'))).toEqual([]);
	});
	test('missing directory -> RESOURCE_MISSING', () => {
		expect(() => save(bytes, join(dir, 'nope', 'x.pdf'))).toThrow(/directory does not exist/);
	});
	test('empty bytes / empty path -> INVALID_INPUT', () => {
		expect(() => save(Buffer.alloc(0), join(dir, 'c.pdf'))).toThrow(/non-empty/);
		expect(() => save(bytes, '')).toThrow(/explicit path/);
	});
});