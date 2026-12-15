export const BRAND_ASSET_DIRECTORY = 'assets/branding';

export const BRAND_ASSETS = {
  favicon: { filename: 'favicon.svg', contentType: 'image/svg+xml' },
  logo: { filename: 'logo.png', contentType: 'image/png' },
  banner: { filename: 'banner.png', contentType: 'image/png' },
} as const;

export function brandAssetHref(base: string, asset: keyof typeof BRAND_ASSETS): string {
  return `${base}${BRAND_ASSET_DIRECTORY}/${BRAND_ASSETS[asset].filename}`;
}
