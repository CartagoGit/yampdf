# Shared PDF and image fidelity corpus

This is the single deterministic fixture corpus consumed by PDF image policy,
image fidelity, and binary merge tests. Generated PNG and PDF fixtures live in
`.cache/yampdf/image-corpus/v1`; the generator is offline and verifies each
output against the checked-in SHA-256 manifest.

The source raster pixels, QR payload (`YAMPDF-S3-2026`), EAN-13 payload
(`590123412345` plus its computed check digit), PDF object graphs, and page
geometry are authored for this test corpus and covered by the repository's
BSD-3-Clause license. The DCT test stream is encoded by the `jpeg-encoder`
version locked by the core Cargo lockfile; it does not rely on host ImageMagick.

The only third-party source is the unmodified ICC sRGB v4 profile from the
International Color Consortium. Its URL, channel signature, SHA-256 and use
terms are recorded in `manifest.json`. The ICC permits copying, embedding and
distribution when the profile and ICC copyright notice remain unaltered. No
system profile, network download at generation time, or unverified asset is
used.

The corpus covers high-contrast QR and one-dimensional barcode pixels,
transparent RGBA PNG, soft and hard PDF masks, an RGB ICCBased profile with
three channels, RGB/grayscale/CMYK vectors, PDF versions 1.4 and 1.7, and
Flate, DCT and ASCII85-composed filter chains. The manifest records dimensions
and exact source vectors for measurements.

The combined QR/barcode raster was independently decoded on 2026-12-11 with
ZXing-C++ 3.2.2 through its pinned `zxing-cpp` Python binding: `QR Code`
returned `YAMPDF-S3-2026`, and `EAN-13` returned `5901234123457`. The decoder
was used only for this verification and is not a generator or project runtime
dependency.

Generate and verify with:

```sh
bun tools/scripts/fixtures/image-corpus.script.ts --verify
```

This tool writes generated test files only below `.cache/yampdf/image-corpus`.
