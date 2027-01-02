import { join } from "node:path";
import { buildDocs } from "./build.script";

await buildDocs(undefined, undefined, { localStudio: true });
const root = join(import.meta.dir, "../../dist");
const port = Number(process.env.PORT ?? 4321);
const server = Bun.serve({
  port,
  fetch(request) {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/^\/yampdf(?=\/|$)/, "") || "/";
    const relative = pathname.endsWith("/")
      ? `${pathname}index.html`
      : pathname;
    return new Response(Bun.file(join(root, relative)), {
      headers: { "cache-control": "no-store" },
    });
  },
});
console.log(`Docs dev server listening at http://localhost:${server.port}/`);
