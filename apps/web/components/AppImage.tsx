import Image from "next/image";
import { BLUR_DATA_URL, staticImage, staticImageSrc } from "@/lib/images";

export interface AppImageProps {
  /** Key in images.manifest.json. */
  name: string;
  /** Overrides the manifest alt text when the image is used for another purpose. */
  alt?: string;
  /** Responsive sizes attribute, so the browser picks the right width. */
  sizes: string;
  className?: string;
  /** Preload the image when it is the largest contentful paint on the page. */
  preload?: boolean;
}

/**
 * The single way the app renders a static image. next/image reserves the
 * intrinsic dimensions (no layout shift), lazy-loads below the fold and shows a
 * blur placeholder. The site is a static export, so files in public/ are served
 * as-is: resize and compress them before adding them to public/.
 */
export function AppImage({ name, alt, sizes, className, preload = false }: AppImageProps) {
  const meta = staticImage(name);
  return (
    <Image
      src={staticImageSrc(meta.file)}
      alt={alt ?? meta.alt}
      width={meta.width}
      height={meta.height}
      sizes={sizes}
      className={className}
      preload={preload}
      placeholder="blur"
      blurDataURL={BLUR_DATA_URL}
    />
  );
}
