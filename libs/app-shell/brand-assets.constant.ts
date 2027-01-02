export const BRAND_ASSET_DIRECTORY = 'assets/branding';

export const BRAND_ASSETS = {
  portfolio: { filename: 'cartago-current.svg', contentType: 'image/svg+xml' },
  favicon: { filename: 'favicon.svg', contentType: 'image/svg+xml' },
  logo: { filename: 'logo.png', contentType: 'image/png' },
  banner: { filename: 'banner.png', contentType: 'image/png' },
} as const;

export const BRAND_LOGO_WIDTH = 52;
export const BRAND_LOGO_MAX_BYTES = 64 * 1024;
export const BRAND_LOGO_VARIANTS = [1, 2, 3].map((density) => {
  const width = BRAND_LOGO_WIDTH * density;
  return { density, width, filename: `logo-${width}.png` };
});

export function brandLogoSrcSet(base: string): string {
  return BRAND_LOGO_VARIANTS.map(({ filename, density }) => `${base}${BRAND_ASSET_DIRECTORY}/${filename} ${density}x`).join(', ');
}

export function brandAssetHref(base: string, asset: keyof typeof BRAND_ASSETS): string {
  return `${base}${BRAND_ASSET_DIRECTORY}/${BRAND_ASSETS[asset].filename}`;
}
