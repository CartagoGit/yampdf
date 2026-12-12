# Gallery image assets

These six reviewed CC BY 2.0 photographs represent the preview's architecture, botanical, objects, people, product and workspace categories. They were retrieved from the Openverse catalogue on 2026-12-08 and transformed for bounded local use:

- `architecture.webp` - "Architecture should speak of its time and place, but yearn for timelessness (explored)" by Navaneeth K N.
- `botanical.webp` - "Red" by Francesca Cappa.
- `objects.webp` - "Golf Ball and Tees on White Background" by Trostle.
- `people.webp` - "people - portrait" by utpal.
- `product.webp` - "Chair product shoot" by minhquanfoto.
- `workspace.webp` - "Desk | San Francisco" by blupics.

`provenance.json` is the complete license ledger. Every entry records the source URL, creator and rights holder, license identifier and URL, attribution, retrieval date, source and output dimensions, transformation, final byte count and SHA-256 digest. The current six files are 720 by 480 pixels, sRGB WebP and at most 48 KiB. The menu and recipe archives also carry separately sourced CC BY 2.0 photographs from Wikimedia Commons for their main images. Their visible document credits travel with the exported templates.

The preview never hotlinks these sources. Each built-in template archive embeds validated copies of its selected images in `mediaArchive`. Template HTML and CSS refer to them through `asset:<alias>`, so exported archives remain portable and make no runtime network request. The six SHA-256 digests are distinct.

When replacing an asset, require complete creator and license metadata before download, preserve WebP output, dimensions at or below 720 by 480, sRGB color, a filename matching `[a-z0-9-]+`, and a compressed size at or below 48 KiB. Rebuild `provenance.json` and every affected template `mediaArchive`, then run the focused archive tests.

The local preview server exposes only this allowlisted flat WebP set under the template-assets route. It does not expose arbitrary paths.
