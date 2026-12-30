// Images a tenant uploads for its templates (logos, stamps). The design stores only the asset id; the host stores the file.

// An image address typed in a design or read from a record: only http(s) and data images load, anything else prints nothing.
const SAFE_SRC = /^(https?:\/\/|data:image\/)/i;
export const safeSrc = (s: unknown): string => (typeof s === "string" && SAFE_SRC.test(s.trim()) ? s.trim() : "");

export type CmsAsset = { id: string; url: string; name: string; bytes: number };

// id → picture link for rendering; a link that is not http(s) or a data: image is left out.
export const assetMap = (assets?: CmsAsset[] | null): Record<string, string> =>
  Object.fromEntries((assets ?? []).map((a) => [String(a?.id), safeSrc(a?.url)]).filter(([, url]) => url));
export type CmsAssetSource = { list: () => Promise<CmsAsset[]>; upload: (file: File) => Promise<CmsAsset> };

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

// An error to show, or null when the file can be uploaded.
export function checkImageFile(file: { type: string; size: number }, maxBytes = MAX_IMAGE_BYTES): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return "Use a PNG, JPG or SVG image.";
  if (file.size > maxBytes) return `The image is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is ${(maxBytes / 1024 / 1024).toFixed(0)} MB.`;
  return null;
}

// Every uploaded image a design uses, at any depth (bands, columns), each once.
export function assetsUsed(design: unknown): string[] {
  const ids = new Set<string>();
  const walk = (n: unknown) => {
    if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === "object") {
      Object.entries(n as Record<string, unknown>).forEach(([k, v]) => {
        if ((k === "asset_id" || k === "logo_asset_id") && typeof v === "string" && v) ids.add(v);
        else walk(v);
      });
    }
  };
  walk(design);
  return [...ids].sort();
}
