import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { decode, encode, hasPngSignature } from 'fast-png';
import pica from 'pica';
import manifest from './package.json';
import { BRAND_ASSET_DIRECTORY, BRAND_ASSETS, BRAND_LOGO_MAX_BYTES, BRAND_LOGO_VARIANTS } from './brand-assets.constant.ts';

interface BrandLogoVariant {
  readonly filename: string;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

const RESIZE_FEATURES = ['js'] as const;
const CACHE_IDENTITY = JSON.stringify({
  schema: 1,
  variants: BRAND_LOGO_VARIANTS,
  features: RESIZE_FEATURES,
  png: manifest.dependencies['fast-png'],
  resizer: manifest.dependencies.pica,
});
const CACHE_MAX_BYTES = BRAND_LOGO_VARIANTS.length * BRAND_LOGO_MAX_BYTES * 2;
let latestBuild: { digest: string; variants: Promise<readonly BrandLogoVariant[]> } | undefined;

export async function buildBrandLogoVariants(repositoryRoot: string): Promise<readonly BrandLogoVariant[]> {
  const source = await readFile(join(repositoryRoot, BRAND_ASSET_DIRECTORY, BRAND_ASSETS.logo.filename));
  const digest = createHash('sha256').update(CACHE_IDENTITY).update(source).digest('hex');
  if (latestBuild?.digest === digest) return latestBuild.variants;

  const cachePath = join(repositoryRoot, '.cache', 'yampdf', 'brand-variants', `${digest}.json`);
  const variants = prepareBrandLogoVariants(source, cachePath);
  latestBuild = { digest, variants };
  try {
    return await variants;
  } catch (error) {
    if (latestBuild?.variants === variants) latestBuild = undefined;
    throw error;
  }
}

async function prepareBrandLogoVariants(source: Uint8Array, cachePath: string): Promise<readonly BrandLogoVariant[]> {
  const cached = await readCachedLogoVariants(cachePath);
  if (cached) return cached;

  const variants = await renderBrandLogoVariants(source);
  const temporary = `${cachePath}.${randomUUID()}.tmp`;
  try {
    await mkdir(dirname(cachePath), { recursive: true });
    await writeFile(temporary, JSON.stringify(variants.map(({ bytes }) => Buffer.from(bytes).toString('base64'))));
    await rename(temporary, cachePath);
  } catch {
    // The local cache is optional. Prepared bytes remain available to this process.
    await rm(temporary, { force: true }).catch(() => undefined);
  }
  return variants;
}

async function readCachedLogoVariants(cachePath: string): Promise<readonly BrandLogoVariant[] | null> {
  const file = Bun.file(cachePath);
  if (file.size === 0 || file.size > CACHE_MAX_BYTES) return null;
  try {
    const encoded: unknown = await file.json();
    if (!Array.isArray(encoded) || encoded.length !== BRAND_LOGO_VARIANTS.length) return null;
    const variants: BrandLogoVariant[] = [];
    for (const [index, { filename, width }] of BRAND_LOGO_VARIANTS.entries()) {
      if (typeof encoded[index] !== 'string') return null;
      const bytes = Buffer.from(encoded[index], 'base64');
      if (bytes.length < 24 || bytes.length >= BRAND_LOGO_MAX_BYTES || !hasPngSignature(bytes)
        || bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== width) return null;
      variants.push({ filename, bytes: Uint8Array.from(bytes) });
    }
    return variants;
  } catch {
    return null;
  }
}

async function renderBrandLogoVariants(source: Uint8Array): Promise<readonly BrandLogoVariant[]> {
  const { data, width, height, channels, depth } = decode(source, { checkCrc: true });
  if (width !== height || channels !== 4 || depth !== 8 || !(data instanceof Uint8Array)) {
    throw new Error('The YamPdf source logo must be a square 8-bit RGBA PNG.');
  }

  const resizer = pica({ features: [...RESIZE_FEATURES] });
  const variants: BrandLogoVariant[] = [];
  for (const { filename, width: targetWidth } of BRAND_LOGO_VARIANTS) {
    const resized = await resizer.resizeBuffer({ src: data, width, height, toWidth: targetWidth, toHeight: targetWidth });
    const bytes = Uint8Array.from(encode({ data: resized, width: targetWidth, height: targetWidth, channels: 4 }));
    if (bytes.byteLength >= BRAND_LOGO_MAX_BYTES) throw new Error(`The responsive logo ${filename} exceeds its byte budget.`);
    variants.push({ filename, bytes });
  }
  return variants;
}
