# Built-in preview templates

This directory is the canonical source for every built-in template shown by the YamPdf preview.

Each `<id>.template.json` file is a complete `yampdf-templates` version 3 archive, matching the same envelope accepted by the preview's Import and Export actions:

```json
{
  "format": "yampdf-templates",
  "version": 3,
  "templates": [
    {
      "id": "example",
      "name": { "en": "Example", "es": "Ejemplo" },
      "html": "...",
      "css": "...",
      "styleType": "css",
      "size": "A4",
      "dataJson": "[]",
      "projection": "",
      "projectionRuntime": "web-ts",
      "repeatEnabled": false,
      "repeatOrder": "sequential",
      "repeatCount": 1,
      "mediaArchive": "...",
      "dataVariants": {
        "registry": "data-variants.registry.json",
        "ids": ["example-en", "example-es", "example-compact"]
      }
    }
  ]
}
```

Rules:

- Keep exactly one template in each file, with an `id` that matches the file name.
- Keep complete workspace state in the archive: document, styles, data, projection, page options, repeat options, and media.
- Reference at least three compatible presets from the versioned `data-variants.registry.json`; the registry owns variant rows, bilingual schema/help and its portable projection, while each template keeps its own complete base state.
- Use portable `asset:<alias>` references in HTML or CSS. At runtime the matching `mediaArchive` asset is validated and replaced with its embedded data URL before rendering.
- Keep variant images among the aliases present in the template archive. Variant rows may provide `size`; rows without an override inherit the complete base document size.
- Resolve template compatibility aliases through the versioned gallery registry. Only explicit aliases for the accepted archive version may map to a canonical template ID; unknown and older-version aliases fail closed. Publication and browser waits use the resolved canonical ID.
- Do not add a second built-in source in TypeScript. The gallery registry only validates and indexes the canonical JSON files, and the data-preset store exposes registry records through the ordinary `DataPreset` contract.
- Keep all assets self-contained. Checked-in templates, variants and import/export archives must round-trip without network access.
- Do not put remote network resources in built-in HTML, CSS, data, projection code or generated neutral jobs.
- The registry's `capabilityOperationId` names the compiled capability that consumes its rows. Current data variants are `repeat` inputs; legacy saved data presets without this field normalize to `repeat` because their callback contract expands repeat rows. The Preview filters both the selector and manager through the compiled catalog and offers no variants when the operation is unknown, unsupported, or unavailable; it keeps the user's current JSON and callback unchanged.
