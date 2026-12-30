# Gallery image assets

These six reviewed CC BY 2.0 photographs represent the preview's architecture, botanical, objects, people, product and workspace categories. They were retrieved from the Openverse catalogue on 2026-12-08 and transformed for bounded local use:

- `architecture.webp` - "Architecture should speak of its time and place, but yearn for timelessness (explored)" by Navaneeth K N.
- `botanical.webp` - "Red" by Francesca Cappa.
- `objects.webp` - "Golf Ball and Tees on White Background" by Trostle.
- `people.webp` - "people - portrait" by utpal.
- `product.webp` - "Chair product shoot" by minhquanfoto.
- `workspace.webp` - "Desk | San Francisco" by blupics.

`provenance.json` is the complete license ledger. Every entry records the source URL, creator and rights holder, license identifier and URL, attribution, retrieval date, source and output dimensions, transformation, final byte count and SHA-256 digest. The current six files are 720 by 480 pixels, sRGB WebP and at most 48 KiB.

## Portable template illustrations

The gallery uses original artwork embedded in each version 3 template's `mediaArchive`. The six photographs above remain available separately. The CLI and web studio resolve the same `asset:<alias>` references offline. The resume stays text-only.

For the speaker badge and both single labels, use a lossless symbol with its quiet zone. Keep its encoded payload, printed reference, alternate text and ledger entry in sync. Decode a raster of the final PDF at 150 and 300 dpi before release.

Render artwork at 1440 × 960 from original compositions and encode it as lossless WebP. Keep each image within 48 KiB and the combined archive images within 832 KiB. Preserve aliases referenced by the data variants. Record each illustration's dimensions, origin, license, byte count and SHA-256 in `provenance.json`. Run `bun test apps/preview/tests/sdk-media.spec.ts` to validate the archives and their provenance.

The local preview server exposes only the allowlisted physical WebP set under the template-assets route.
