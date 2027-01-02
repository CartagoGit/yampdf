import { expect, test } from 'bun:test';
import { validatePythonConsumerReceipt, type PythonConsumerExpectation } from './public-consumer-receipt.service.ts';

test('caller JSON, legacy/npm/PHP protocols and local candidate claims cannot substitute for public Python proof', () => {
	const expected = { kind: 'python', origin: 'public', version: '0.1.0', commit: 'a'.repeat(40) } as PythonConsumerExpectation;
	for (const value of [{}, { result: 'passed' }, { schemaVersion: 1, protocol: 'python-candidate-installed-default-render-v1', result: 'passed' },
		{ schemaVersion: 1, protocol: 'public-installed-default-render-v1', kind: 'npm', result: 'passed' },
		{ schemaVersion: 1, protocol: 'python-public-installed-default-render-v1', kind: 'python', origin: 'public', result: 'passed' }]) {
		expect(() => validatePythonConsumerReceipt(value, expected)).toThrow('Python producer');
	}
});
