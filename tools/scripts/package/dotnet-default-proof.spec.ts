import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseDotnetProofArgs } from './dotnet-default-proof.script.ts';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';

const root = resolve(import.meta.dir, '../../..');
const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim();
const output = resolve(common, '../.cache/yampdf/checkpoints/dotnet-parser-fixture.json');

test('embedded .NET manifest matches admitted shared PHP worker manifest', () => {
	const dotnet = readFileSync(resolve(root, 'product/yampdf/bindings/dotnet/src/worker-assets.json'));
	const php = readFileSync(resolve(root, 'product/yampdf/bindings/php/src/worker-assets.json'));
	expect(JSON.parse(dotnet.toString())).toEqual(JSON.parse(php.toString()));
	expect(parseWorkerAssetManifest(JSON.parse(dotnet.toString())).assets).toHaveLength(8);
});

test('public and private proof require explicit live opt-in and exact new receipt path', () => {
	const args = ['--live', '--version=0.2.8', `--output=${output}`];
	expect(parseDotnetProofArgs(args)).toEqual({ version: '0.2.8', output });
	expect(parseDotnetProofArgs([...args, '--candidate=/tmp/YamPdf.0.2.8.nupkg'])).toEqual({ version: '0.2.8', output, candidate: '/tmp/YamPdf.0.2.8.nupkg' });
	for (const bad of [args.slice(1), [...args, '--version=0.2.9'], [...args, '--candidate=relative.nupkg'], [...args, '--unknown'], ['--live','--version=latest',`--output=${output}`], ['--live','--version=0.2.8','--output=/tmp/not-checkpoint.json']]) {
		expect(() => parseDotnetProofArgs(bad)).toThrow();
	}
});
