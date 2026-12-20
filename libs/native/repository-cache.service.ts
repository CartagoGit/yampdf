// Shared owned repository-cache lifecycle for applications and tooling.
// The implementation remains in the cache tool module; this library facade
// keeps application tests within the repository ownership boundary.
export * from '../../tools/scripts/cache/repository-cache.service.ts';
