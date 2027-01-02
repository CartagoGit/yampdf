import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { optimizationReport } from '../data/measurement.service.ts';
import { readStudioNativeCapacity, readStudioSnapshot, studioArtifactPath } from '../data/studio-evidence.service.ts';

const repositoryRoot = resolve(import.meta.dir, '../../../..');

async function main(args: readonly string[]) {
  // Bun passes the script's optional argument separator through unchanged.
  const flags = args.filter((arg) => arg !== '--');
  if (flags.length === 1 && flags[0] === '--gaps') {
    const { data } = await readStudioSnapshot(studioArtifactPath(repositoryRoot));
    console.log(JSON.stringify(optimizationReport(data), null, 2));
    return;
  }
  if (flags.length === 1 && flags[0] === '--check') {
    const [snapshot, native] = await Promise.all([
      readStudioSnapshot(studioArtifactPath(repositoryRoot)), readStudioNativeCapacity(repositoryRoot),
    ]);
    if (!snapshot.evidence && !native) throw new Error('No verified benchmark artifact found. Set YAMPDF_BENCHMARK_ARTIFACT or provide a verified native capacity artifact.');
    console.log(JSON.stringify({ ...snapshot.data, nativeCapacity: native?.data }, null, 2));
    return;
  }
  if (flags.length > 0) throw new Error('Usage: bun run benchmarks [-- --check|--gaps]');
  const output = await mkdtemp(join(tmpdir(), 'yampdf-benchmarks-'));
  const cleanup = () => rm(output, { recursive: true, force: true });
  try {
    const { buildDocs } = await import('../../../docs/src/server/build.script.ts');
    await buildDocs('/', output);
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (path === '/') return Response.redirect(new URL('/benchmarks/', request.url));
        const filename = resolve(output, '.' + path, ...(path.endsWith('/') ? ['index.html'] : []));
        if (!filename.startsWith(output + sep)) return new Response(null, { status: 404 });
        const file = Bun.file(filename);
        return (await file.exists()) ? new Response(file) : new Response(null, { status: 404 });
      },
    });
    function stop(): void {
      server.stop(true);
      void cleanup();
    }
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    console.log(new URL('benchmarks/', server.url).href);
  } catch (error) {
    await cleanup();
    throw error;
  }
}

if (import.meta.main) main(Bun.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
