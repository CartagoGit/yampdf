import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const manifest = JSON.parse(readFileSync(resolve(root, 'product/yampdf/bindings/dotnet/src/worker-assets.json'), 'utf8')) as {
	 schemaVersion: number; releaseTag: string; revision: string; coreVersion: string;
	 assets: Array<{ target: string; filename: string; bytes: number; sha256: string }>;
};

test('the .NET package carries the admitted worker manifest without a second platform list', () => {
	expect(manifest.schemaVersion).toBe(1);
	expect(manifest.releaseTag).toMatch(/^v\d+\.\d+\.\d+$/);
	expect(manifest.revision).toMatch(/^[a-f0-9]{40}$/);
	expect(manifest.assets).toHaveLength(8);
	const targets = new Set(manifest.assets.map(asset => asset.target));
	expect(targets.size).toBe(8);
	for (const asset of manifest.assets) {
		expect(asset.bytes).toBeGreaterThan(0);
		expect(asset.sha256).toMatch(/^[a-f0-9]{64}$/);
		expect(asset.filename).toContain(`yampdf-worker-${asset.target}`);
	}
});

test('managed worker provisioning is lazy and preserves explicit worker precedence', () => {
	const client = readFileSync(resolve(root, 'product/yampdf/bindings/dotnet/src/YamPdfClient.cs'), 'utf8');
	const provisioner = readFileSync(resolve(root, 'product/yampdf/bindings/dotnet/src/WorkerProvisionService.cs'), 'utf8');
	expect(client).toContain('WorkerProvisionService.ResolveAsync');
	expect(client).toContain('configuredWorker is not null');
	expect(provisioner).toContain('YAMPDF_OFFLINE');
	expect(provisioner).toContain('FixedTimeEquals');
	expect(provisioner).toContain('FileMode.CreateNew');
	expect(provisioner).toContain('GetManifestResourceStream');
	expect(provisioner).not.toContain('UseShellExecute = true');
});
