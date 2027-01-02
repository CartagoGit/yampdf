/** Runtime modules required by the cache entry point in isolated CLI tests. */
export const CACHE_FIXTURE_SOURCES = [
	'tools/scripts/cache/repository-cache.service.ts',
	'libs/repository-cache/repository-cache.service.ts',
	'libs/repository-cache/process-inspection.helper.ts',
] as const;
