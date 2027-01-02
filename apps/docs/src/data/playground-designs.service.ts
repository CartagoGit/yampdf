import { resolveBuiltinTemplateEntry } from "../../../preview/src/client/template-gallery.registry.ts";
import type { NeutralJob } from "../../../../libs/capabilities/sdk-source.registry.ts";

// Only self-contained designs can be pasted directly into a single SDK source file.
const templates = ["resume", "proposal", "presentation"] as const;
export type PlaygroundDesign = typeof templates[number];

export const playgroundDesigns = templates.map(id => {
  const entry = resolveBuiltinTemplateEntry(id);
  const template = entry?.record;
  if (!template || entry.loadMediaArchive || template.projection || template.styleType !== "css"
    || template.dataJson !== "[]" || template.repeatEnabled) {
    throw new Error(`SDK example requires a standalone CSS template: ${id}`);
  }
  const job = {
    contractVersion: 0, operation: "render", size: template.size, html: template.html,
    styles: [{ type: "css", content: template.css }],
  } satisfies NeutralJob;
  return { id: `render-${id}`, title: template.name.en, job, template: { id, name: template.name } };
});
