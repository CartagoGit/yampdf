import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PREVIEW_LINK_LOCALES } from "../../../../libs/capabilities/preview-link-preferences.constant.ts";
import { studioTemplateHtml } from "../../../preview/src/browser/studio-template.model.ts";
import { gallerySource, gallerySourceKey, MAX_GALLERY_PDF_BYTES, type GalleryPdfEntry } from "../../../preview/src/browser/gallery-pdf.service.ts";
import { formatHtml, formatStyle } from "../../../preview/src/client/format.ui.ts";
import { parseMediaArchive } from "../../../preview/src/client/media.ui.ts";
import { BUILTIN_TEMPLATE_EXAMPLES } from "../../../preview/src/client/template-gallery.registry.ts";
import { renderPreviewPdf } from "../../../preview/src/server/preview-pdf.service.ts";

// Only release builds provision the native worker. Keep one render in flight and
// emit each PDF separately so visiting the studio downloads just the selected one.
export async function buildStudioPdfs(directory: string, templates = BUILTIN_TEMPLATE_EXAMPLES) {
  const index: Record<string, GalleryPdfEntry> = {};
  const signal = new AbortController().signal;
  const variants = templates.flatMap(template =>
    [...new Set(PREVIEW_LINK_LOCALES.map(locale => studioTemplateHtml(template, locale)))].map(html => ({ template, html })));
  for (const { template, html } of variants) {
    const type = template.styleType ?? "css";
    const source = gallerySource(
      await formatHtml(html), await formatStyle(template.css, type), type, template.size,
      template.mediaArchive ? await parseMediaArchive(template.mediaArchive) : [],
    );
    const { pdf, info } = await renderPreviewPdf({
      contractVersion: 0, operation: "render", ...source, imageOptimization: template.imageOptimization,
    }, signal, false);
    const { pages, boxesMm } = info;
    if (info.encrypted || pages < 1 || boxesMm.length !== pages || pdf.byteLength > MAX_GALLERY_PDF_BYTES
      || pdf.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error("Invalid studio PDF for " + template.id);
    }
    const sha256 = createHash("sha256").update(pdf).digest("hex");
    index[await gallerySourceKey(source)] = { templateId: template.id, sha256, bytes: pdf.byteLength, pages, boxesMm };
    await writeFile(join(directory, sha256 + ".pdf"), pdf);
  }
  await writeFile(join(directory, "gallery.json"), JSON.stringify(index));
  return index;
}
