# Gallery image assets

These six WebP images are original synthetic illustrations created for the YamPdf preview gallery. They contain no third-party photography, logos, or copied product artwork.

All files are 1200 by 800 pixels, sRGB, and intentionally kept small for bounded PDF output:

- `architecture.webp`
- `botanical.webp`
- `objects.webp`
- `people.webp`
- `product.webp`
- `workspace.webp`

The preview's built-in template archives embed validated copies of these images in their `mediaArchive`. Template HTML and CSS refer to them through `asset:<alias>`, so exported archives remain portable and need no network request.

The local preview server exposes only this allowlisted flat WebP set under `/template-assets/<name>.webp`. It does not expose the rest of the public directory or arbitrary paths.

When replacing an asset, preserve WebP output, 1200 by 800 dimensions, sRGB color, a filename matching `[a-z0-9-]+`, and a compressed size below 100 KB. Regenerate the affected template `mediaArchive` from the reviewed file and verify the complete archive test suite.
