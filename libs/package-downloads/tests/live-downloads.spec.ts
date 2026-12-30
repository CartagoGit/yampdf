import { expect, test } from 'bun:test';
import { requestedWindow, snapshotObservations, type DownloadSnapshot, type PackageIdentity, type PackageRegistry } from '../downloads.model.ts';
import { collectDownloadSnapshot } from '../downloads.service.ts';
import { refreshPublicDownloads } from '../live-downloads.service.ts';

const today = new Date('2026-12-30T12:00:00Z');
const yesterday = new Date('2026-12-29T12:00:00Z');

function identity(registry: PackageRegistry, componentId: string): PackageIdentity {
	return {
		componentId, title: componentId, registry, packageName: 'yampdf', currentVersion: '1.0.0', releasedVersion: '1.0.0',
		knownVersions: ['1.0.0'], published: true, registryUrl: null, projectReleaseTag: null, projectReleaseCommit: null,
		projectReleaseIdentitySource: null, releaseUrl: null,
	};
}

const packages = [identity('npm', 'ts'), identity('pypi', 'python'), identity('nuget.org', 'dotnet')];

async function baseline(): Promise<DownloadSnapshot> {
	return collectDownloadSnapshot(packages, requestedWindow(90, yesterday), {
		now: () => yesterday,
		fetch: async input => {
			const url = new URL(String(input));
			if (url.hostname === 'pypistats.org') return Response.json({
				package: 'yampdf', type: 'overall_downloads', data: [{ category: 'without_mirrors', date: '2026-12-25', downloads: 17 }],
			});
			if (url.hostname.includes('nuget')) return Response.json({ data: [{ id: 'YamPdf', totalDownloads: 51, versions: [] }] });
			if (url.pathname.includes('/versions/')) return Response.json({ package: 'yampdf', downloads: { '1.0.0': 14 } });
			return Response.json({ package: 'yampdf', ...requestedWindow(90, yesterday), downloads: [{ day: '2026-12-25', downloads: 10 }] });
		},
	});
}

test('live refresh shares registry validation and preserves provider dates, explicit zeros and unavailable days', async () => {
	const before = await baseline();
	const requests: RequestInit[] = [];
	const result = await refreshPublicDownloads(before, undefined, async (input, init) => {
		requests.push(init!);
		const url = new URL(String(input));
		if (url.hostname.includes('nuget')) return Response.json({ data: [{ id: 'YamPdf', totalDownloads: 57, versions: [] }] });
		if (url.pathname.includes('/versions/')) return Response.json({ package: 'wrong', downloads: { '1.0.0': 888 } });
		return Response.json({ package: 'yampdf', ...requestedWindow(90, today), downloads: [{ day: '2026-12-29', downloads: 0 }] });
	}, today);
	expect(requests).toHaveLength(3);
	for (const request of requests) {
		expect(request).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', mode: 'cors' });
		expect(request.signal).toBeInstanceOf(AbortSignal);
	}
	const values = snapshotObservations(result).filter(item => item.downloads !== null);
	expect(values).toHaveLength(5);
	expect(values.find(item => item.downloads === 57)?.observedAt).toBe(today.toISOString());
	expect(values.find(item => item.downloads === 0)).toMatchObject({ start: '2026-12-29', status: 'reportable-zero' });
	for (const downloads of [10, 14, 17]) expect(values.find(item => item.downloads === downloads)?.observedAt).toBe(yesterday.toISOString());
});

test('package routes avoid unrelated registry requests and keep the original snapshot on total failure', async () => {
	const before = await baseline();
	const calls: string[] = [];
	const offline = async (input: string | URL | Request) => {
		calls.push(String(input));
		return new Response(null, { status: 429 });
	};
	expect(await refreshPublicDownloads(before, 'python', offline, today)).toBe(before);
	expect(calls).toHaveLength(0);
	expect(await refreshPublicDownloads(before, 'dotnet', offline, today)).toBe(before);
	expect(calls).toHaveLength(1);
	expect(calls[0]).toStartWith('https://azuresearch-usnc.nuget.org/');
});
