import manifest from "../images.manifest.json";
import { config } from "./config";

export interface StaticImageMeta {
  /** File path in apps/web/public, without a leading slash. */
  file: string;
  /** Intrinsic width in pixels. */
  width: number;
  /** Intrinsic height in pixels. */
  height: number;
  /** Default alt text. */
  alt: string;
}

const images: Record<string, StaticImageMeta> = manifest;

/** Every static image shipped in public/, keyed by name in images.manifest.json. */
export const STATIC_IMAGES = images;

export function staticImage(name: string): StaticImageMeta {
  const meta = images[name];
  if (!meta) throw new Error(`Unknown static image: ${name}`);
  return meta;
}

/** Public URL for a file in public/, including the deployment base path. */
export function staticImageSrc(file: string): string {
  const base = config.basePath.replace(/\/+$/, "");
  const path = file.startsWith("/") ? file : `/${file}`;
  return `${base}${path}`;
}

/** 1x1 PNG shown as a blur-up placeholder while a static image loads. */
export const BLUR_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
