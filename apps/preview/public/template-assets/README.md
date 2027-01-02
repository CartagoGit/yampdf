# Gallery image assets

These six reviewed CC BY 2.0 photographs represent the preview's architecture, botanical, objects, people, product and workspace categories. They were retrieved from the Openverse catalogue on 2026-12-08 and transformed for bounded local use:

- `architecture.webp` - "Architecture should speak of its time and place, but yearn for timelessness (explored)" by Navaneeth K N.
- `botanical.webp` - "Red" by Francesca Cappa.
- `objects.webp` - "Golf Ball and Tees on White Background" by Trostle.
- `people.webp` - "people - portrait" by utpal.
- `product.webp` - "Chair product shoot" by minhquanfoto.
- `workspace.webp` - "Desk | San Francisco" by blupics.

`provenance.json` is the complete license ledger. Every entry records the source URL, creator and rights holder, license identifier and URL, attribution, retrieval date, source and output dimensions, transformation, final byte count and SHA-256 digest. The current six files are 720 by 480 pixels, sRGB WebP and at most 48 KiB.

## Portable examples

Both clients load the same version 3 archives. The photographs in the examples are synthetic editorial images generated for YamPdf. People, organizations and project data are fictional. The six licensed photographs above are separate library assets.

Use one original photograph per photographic example. Preserve the aspect ratio and use WebP with the metadata stripped. Keep each picture within 128 KiB and all embedded media together within 1 MiB. Keep commercial documents readable in print without decorative pictures. The original résumé uses selectable text throughout.

The speaker badge and both single labels contain lossless symbols with quiet zones. Keep each encoded payload, printed reference, alternate text and ledger entry in sync. Decode a raster of the final PDF at 150 and 300 dpi before release.

Every embedded asset has a local alias, source, dimensions, byte count and SHA-256 in `provenance.json`. Run `bun test apps/preview/tests/sdk-media.spec.ts` to validate the archives and their provenance. The preview server exposes only the allowlisted physical WebP set under the template-assets route.
