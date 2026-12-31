import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { docsPdfBrowser } from "./browser-fixture.helper.ts";
import { buildDocs } from "../src/server/build.script.ts";
import { buildStudioPdfs } from "../src/server/studio-pdf.service.ts";
import { BUILTIN_TEMPLATE_EXAMPLES } from "../../preview/src/client/template-gallery.registry.ts";
import { studioTemplateHtml } from "../../preview/src/browser/studio-template.model.ts";
import { gallerySource, gallerySourceKey } from "../../preview/src/browser/gallery-pdf.service.ts";
import { formatHtml, formatStyle } from "../../preview/src/client/format.ui.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const enginePath = docsPdfBrowser(root, "render");

test("Pages opens only the selected native output and drops stale exports on edits", async () => {
  const output = await mkdtemp(join(tmpdir(), "yampdf-gallery-"));
  const requests: string[] = [];
  const base = "/yampdf/";
  let corrupt = false;
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      requests.push(request.method + " " + pathname);
      if (!pathname.startsWith(base)) return new Response(null, { status: 404 });
      const asset = Bun.file(join(output, pathname.slice(base.length), pathname.endsWith("/") ? "index.html" : ""));
      if (!await asset.exists()) return new Response(null, { status: 404 });
      if (corrupt && pathname.endsWith(".pdf")) {
        const bytes = new Uint8Array(await asset.arrayBuffer());
        bytes[0] = 0;
        return new Response(bytes);
      }
      return new Response(asset);
    },
  });
  let browser: Awaited<ReturnType<typeof openOwnedPreviewBrowser>> | undefined;
  try {
    await buildDocs(base, output, { nativeGallery: false });
    const records = BUILTIN_TEMPLATE_EXAMPLES.filter(record => ["presentation", "invoice", "resume"].includes(record.id));
    const index = await buildStudioPdfs(join(output, "assets/studio"), records);
    expect(Object.keys(index)).toHaveLength(6);
    const resume = records.find(record => record.id === "resume")!;
    expect(studioTemplateHtml(resume, "en")).toBe(resume.html);
    const resumeSource = gallerySource(
      await formatHtml(studioTemplateHtml(resume, "es")), await formatStyle(resume.css, "css"), "css", resume.size, [],
    );
    const spanishResume = index[await gallerySourceKey(resumeSource)]!;
    expect(spanishResume.pages).toBe(1);
    const presentation = Object.values(index).find(entry => entry.pages === 3)!;
    expect(presentation.boxesMm).toHaveLength(3);
    browser = await openOwnedPreviewBrowser({
      root, enginePath: enginePath(), url: new URL(base + "es/preview/?template=presentation", server.url).href,
      profilePrefix: "docs-gallery-", width: 1280, height: 720, noSandbox: process.platform === "linux",
      defaultEvaluateTimeoutMs: 15_000, evaluateTimeoutMessage: () => "Static studio timed out",
      startupStderr: "capture", startupError: (error, w, h, diagnostics) => `Studio at ${w}x${h}: ${error} ${diagnostics}`,
      readyExpression: 'document.querySelector("#examples")?.value === "presentation"',
    });
    const { client } = browser;
    const ready = await client.evaluate(`(async () => {
      for (let i = 0; i < 200 && !document.querySelector('#downloadPdf[href]'); i++) await new Promise(r => setTimeout(r, 30));
      const link = document.querySelector('#downloadPdf');
      const hash = link.href ? await crypto.subtle.digest('SHA-256', await (await fetch(link.href)).arrayBuffer()) : null;
      return [document.querySelector('#pageJumpTotal').textContent, !!document.querySelector('#pages canvas')?.offsetWidth,
        !!link.offsetWidth, hash && Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')];
    })()`);
    expect(requests.filter(url => url.endsWith(".pdf"))).toEqual(["GET /yampdf/assets/studio/" + presentation.sha256 + ".pdf"]);
    expect(ready).toEqual(["3", true, true, presentation.sha256]);
    expect(await client.evaluate(`(() => {
      const rail = document.querySelector('#measurementRailToggle');
      const viewer = document.querySelector('#viewer');
      if (!rail.offsetWidth || viewer.scrollTop > 1) return false;
      rail.click();
      return rail.getAttribute('aria-expanded') === 'true' && document.querySelector('#measures').textContent.includes('mm');
    })()`)).toBe(true);
    const edit = await client.evaluate(`(async () => {
      const transfer = new DataTransfer();
      const bytes = await (await fetch(document.querySelector('#downloadPdf').href)).blob();
      transfer.items.add(new File([bytes], 'private.pdf', { type: 'application/pdf' }));
      const input = document.querySelector('#localPdfFile');
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));
      const back = document.querySelector('#returnToPreview');
      for (let i = 0; i < 120 && back.hidden; i++) await new Promise(r => setTimeout(r, 25));
      if (back.hidden || document.querySelector('#viewerSource').hidden) throw Error('Local document not shown');
      const html = document.querySelector('#html');
      html.value = '<p>Private edit</p>';
      html.dispatchEvent(new Event('input', { bubbles: true }));
      back.click();
      await new Promise(requestAnimationFrame);
      return [!!document.querySelector('.studio-output').offsetWidth, !!document.querySelector('#downloadPdf[href], #openPdf[href]'),
        document.querySelector('#viewerSource').hidden, back.hidden];
    })()`);
    expect(edit).toEqual([true, false, true, true]);
    const openResume = () => client.evaluate(`(async () => {
      const select = document.querySelector('#examples');
      select.value = 'resume';
      select.dispatchEvent(new Event('change'));
      const link = document.querySelector('#downloadPdf');
      for (let i = 0; i < 200 && !link.getAttribute('href'); i++) await new Promise(r => setTimeout(r, 30));
      const hash = link.href ? await crypto.subtle.digest('SHA-256', await (await fetch(link.href)).arrayBuffer()) : null;
      return [document.querySelector('#html').value.includes('>Experiencia</h2>'),
        document.querySelector('#templateDirtyBadge').hidden,
        hash && Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')];
    })()`);
    expect(await openResume()).toEqual([true, true, spanishResume.sha256]);
    expect(requests.filter(url => url.endsWith(".pdf"))).toEqual([
      "GET /yampdf/assets/studio/" + presentation.sha256 + ".pdf",
      "GET /yampdf/assets/studio/" + spanishResume.sha256 + ".pdf",
    ]);
    expect(await client.evaluate(`(() => {
      const html = document.querySelector('#html');
      const badge = document.querySelector('#templateDirtyBadge');
      const pristine = html.value;
      html.value += '<!-- Temporary edit -->';
      html.dispatchEvent(new Event('input', { bubbles: true }));
      const dirty = !badge.hidden;
      html.value = pristine;
      html.dispatchEvent(new Event('input', { bubbles: true }));
      return [dirty, badge.hidden];
    })()`)).toEqual([true, true]);
    corrupt = true;
    await client.evaluate(`(() => {
      const select = document.querySelector('#examples');
      select.value = 'invoice';
      select.dispatchEvent(new Event('change'));
    })()`);
    for (let i = 0; i < 200 && requests.filter(url => url.endsWith(".pdf")).length < 3; i++) await Bun.sleep(25);
    expect(requests.filter(url => url.endsWith(".pdf"))).toHaveLength(3);
    await Bun.sleep(150);
    expect(await client.evaluate("!!document.querySelector('#downloadPdf[href], #openPdf[href]')")).toBe(false);
    corrupt = false;
    expect(await openResume()).toEqual([true, true, spanishResume.sha256]);
    expect(requests.every(url => url.startsWith("GET /yampdf/") && !url.includes("/api/"))).toBe(true);
  } finally {
    await browser?.close();
    await server.stop(true);
    await rm(output, { recursive: true, force: true });
  }
}, 60_000);
