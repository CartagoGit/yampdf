import { expect, test } from 'bun:test';
import { proveJavaDefault } from './java-default-proof.script.ts';

test('private Java proof requires explicit online-download consent before accessing its source or allocating scratch', () => {
	expect(() => proveJavaDefault('/nonexistent/checkout')).toThrow('Explicit --allow-downloads');
});
