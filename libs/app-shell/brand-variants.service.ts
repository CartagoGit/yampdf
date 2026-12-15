import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { decode, encode } from 'fast-png';
import pica from 'pica';
import { BRAND_ASSET_DIRECTORY, BRAND_ASSETS, BRAND_LOGO_MAX_BYTES, BRAND_LOGO_VARIANTS } from './brand-assets.constant.ts';

interface BrandLogoVariant {
  readonly filename: string;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

let latestBuild: { digest: string; variants: Promise<readonly BrandLogoVariant[]> } | undefined;

export async function buildBrandLogoVariants(repositoryRoot: string): Promise<readonly BrandLogoVariant[]> {
  const source = await readFile(join(repositoryRoot, BRAND_ASSET_DIRECTORY, BRAND_ASSETS.logo.filename));
  const digest = createHash('sha256').update(source).digest('hex');
  if (latestBuild?.digest === digest) return latestBuild.variants;

  const variants = renderBrandLogoVariants(source);
  latestBuild = { digest, variants };
  try {
    return await variants;
  } catch (error) {
    if (latestBuild?.variants === variants) latestBuild = undefined;
    throw error;
  }
}

async function renderBrandLogoVariants(source: Uint8Array): Promise<readonly BrandLogoVariant[]> {
  const { data, width, height, channels, depth } = decode(source, { checkCrc: true });
  if (width !== height || channels !== 4 || depth !== 8 || !(data instanceof Uint8Array)) {
    throw new Error('The YamPdf source logo must be a square 8-bit RGBA PNG.');
  }

  const resizer = pica({ features: ['js'] });
  const variants: BrandLogoVariant[] = [];
  for (const { filename, width: targetWidth } of BRAND_LOGO_VARIANTS) {
    const resized = await resizer.resizeBuffer({ src: data, width, height, toWidth: targetWidth, toHeight: targetWidth });
    const bytes = Uint8Array.from(encode({ data: resized, width: targetWidth, height: targetWidth, channels: 4 }));
    if (bytes.byteLength >= BRAND_LOGO_MAX_BYTES) throw new Error(`The responsive logo ${filename} exceeds its byte budget.`);
    variants.push({ filename, bytes });
  }
  return variants;
}
