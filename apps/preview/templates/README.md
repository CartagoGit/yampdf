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
      "mediaArchive": "..."
    }
  ]
}
```

Rules:

- Keep exactly one template in each file, with an `id` that matches the file name.
- Keep complete workspace state in the archive: document, styles, data, projection, page options, repeat options, and media.
- Use portable `asset:<alias>` references in HTML or CSS. At runtime the matching `mediaArchive` asset is validated and replaced with its embedded data URL before rendering.
- Do not add a second built-in source in TypeScript. The gallery registry only validates and indexes these JSON files.
- Keep all assets self-contained. The checked-in JSON must round-trip through Import and Export without network access.
- Do not put `http://` or `https://` resources in built-in HTML or CSS.
