import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { inspectPreviewPdf } from "../../preview/src/server/preview-pdf.service.ts";
import { openOwnedPreviewBrowser } from "../../preview/tests/devtools-browser.helper.ts";
import { buildDocs } from "../src/server/build.script.ts";
import { docsPdfBrowser } from "./browser-fixture.helper.ts";

const root = resolve(import.meta.dir, "../../..");
const engine = docsPdfBrowser(root, "inspect");

test("printing the edited studio frame uses its physical paper independently of screen zoom", async () => {
  const dist = await mkdtemp(join(tmpdir(), "yampdf-print-"));
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname;
      return new Response(Bun.file(join(dist, path, path.endsWith("/") ? "index.html" : "")));
    },
  });
  try {
    await buildDocs("/", dist, { nativeGallery: false });
    const browser = await openOwnedPreviewBrowser({
      root, enginePath: engine(), url: new URL("preview/", server.url).href, profilePrefix: "studio-print-",
      width: 1440, height: 900, noSandbox: process.platform === "linux",
      startupStderr: "capture", startupError: (error, w, h, diagnostics) => `Studio at ${w}x${h}: ${error} ${diagnostics}`,
      defaultEvaluateTimeoutMs: 15_000, evaluateTimeoutMessage: () => "Print draft did not settle",
      readyExpression: "!!document.querySelector('#preview-content:not([inert]) .studio-output') && !document.querySelector('#render').disabled",
    });
    try {
      const formats = [
        { selection: "100x50", css: "", w: 100, h: 50 },
        { selection: "A5", css: "@page { size: Letter; margin: 8mm }", w: 148, h: 210 },
        { selection: "custom", css: "@page { size: A4 }", w: 101.6, h: 152.4 },
        { selection: "css", css: "@page { size: A4 landscape; margin: 4mm }", w: 297, h: 210 },
        { selection: "css", css: "@page { size: 100mm 150mm }", w: 100, h: 150 },
        { selection: "A5", css: "@media print { @page :first { size: Letter !important; margin-left: 11mm } }", w: 148, h: 210, margin: true },
        { selection: "css", css: "@page { size: A5 } @media print { @supports (display:grid) { @page { size: A4 landscape } } }", w: 297, h: 210 },
        { selection: "css", css: "@page :first { size: A5 landscape } @page { size: Letter } @media screen { @page :first { size: A3 } }", w: 210, h: 148 },
        { selection: "css", css: ":root { --stock: A5 } @page { size: var(--stock) }", w: 148, h: 210 },
        { selection: "css", css: "html { direction: rtl } @page :left { size: A5 } @page :right { size: Letter }", w: 148, h: 210 },
        { selection: "css", css: "@layer paper { @page { size: Letter !important } } @page { size: A5 }", w: 215.9, h: 279.4 },
      ];
      const frames = await browser.client.evaluate(`(async () => {
        const field = id => document.getElementById(id);
        const change = (id, value, event = "change") => {
          field(id).value = value;
          field(id).dispatchEvent(new Event(event, { bubbles: true }));
        };
        const frame = document.querySelector(".studio-output");
        const frames = [];
        frame.contentWindow.print = () => frames.push("<!doctype html>" + frame.contentDocument.documentElement.outerHTML);
        change("styleType", "css");
        let index = 0;
        for (const {selection, css, w, h, margin} of ${JSON.stringify(formats)}) {
          change("size", selection);
          if (selection === "custom") {
            change("customSizeUnit", "in");
            change("customSizeWidth", "4", "input");
            change("customSizeHeight", "6", "input");
          }
          const text = "Print sample " + ++index;
          change("html", "<main>" + text + "</main>", "input");
          change("css", css, "input");
          const deadline = performance.now() + 3000;
          while (field("render").disabled || !frame.contentDocument.body.textContent.includes(text)) {
            if (performance.now() > deadline) throw Error("Print unavailable for " + selection);
            await new Promise(requestAnimationFrame);
          }
          const canvas = frame.contentDocument.getElementById("browser-preview-canvas").sheet.cssRules[0];
          if (canvas.style.getPropertyValue("size") !== w + "mm " + h + "mm") throw Error("Canvas paper: " + canvas.cssText);
          if (margin && !frame.contentDocument.getElementById("browser-preview-user-style").textContent.includes("11mm")) throw Error("Page margin lost");
          field("render").click();
        }
        return frames;
      })()`) as string[];
      expect(frames).toHaveLength(formats.length);
      // CDP prints the main frame. Replay exactly the isolated document passed to window.print().
      for (const [index, html] of frames.entries()) {
        const format = formats[index]!;
        await browser.client.evaluate(`document.open(); document.write(${JSON.stringify(html)}); document.close(); void 0`);
        const { data } = await browser.client.send("Page.printToPDF", { preferCSSPageSize: true }) as { data: string };
        const pdf = inspectPreviewPdf(Buffer.from(data, "base64"));
        expect(pdf.pages, format.selection).toBe(1);
        const box = pdf.boxesMm[0]!;
        expect(Math.abs(box.w - format.w), JSON.stringify({ format, box })).toBeLessThan(0.5);
        expect(Math.abs(box.h - format.h), JSON.stringify({ format, box })).toBeLessThan(0.5);
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.stop(true);
    await rm(dist, { recursive: true, force: true });
  }
}, 45_000);
