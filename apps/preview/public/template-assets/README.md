# Gallery image assets

These six reviewed CC BY 2.0 photographs represent the preview's architecture, botanical, objects, people, product and workspace categories. They were retrieved from the Openverse catalogue on 2026-12-08 and transformed for bounded local use:

- `architecture.webp` - "Architecture should speak of its time and place, but yearn for timelessness (explored)" by Navaneeth K N.
- `botanical.webp` - "Red" by Francesca Cappa.
- `objects.webp` - "Golf Ball and Tees on White Background" by Trostle.
- `people.webp` - "people - portrait" by utpal.
- `product.webp` - "Chair product shoot" by minhquanfoto.
- `workspace.webp` - "Desk | San Francisco" by blupics.

`provenance.json` is the complete license ledger. Every entry records the source URL, creator and rights holder, license identifier and URL, attribution, retrieval date, source and output dimensions, transformation, final byte count and SHA-256 digest. The final files are 1200 by 800 pixels, sRGB WebP and at most 100 KB.

The preview never hotlinks these sources. Each built-in template archive embeds validated copies in its `mediaArchive`, generated from the reviewed local files. Template HTML and CSS refer to them through `asset:<alias>`, so exported archives remain portable and make no runtime network request. The six SHA-256 digests are distinct.

When replacing an asset, require complete creator and license metadata before download, preserve WebP output, 1200 by 800 dimensions, sRGB color, a filename matching `[a-z0-9-]+`, and a compressed size below 100 KB. Rebuild `provenance.json` and every affected template `mediaArchive`, then run the focused archive tests.

The local preview server exposes only this allowlisted flat WebP set under the template-assets route. It does not expose arbitrary paths.
