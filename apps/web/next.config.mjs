// Static export: the app is plain files and runs on any static host
// (GitHub Pages, Vercel, Netlify). All data is fetched in the browser from
// Soroban RPC and, when configured, the Plimsoll indexer.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  basePath,
  assetPrefix: basePath || undefined,
  trailingSlash: true,
  // A static export has no image optimizer server, so next/image serves files
  // from public/ as-is while keeping lazy loading, reserved dimensions and the
  // blur placeholder. All static images go through components/AppImage.tsx and
  // are listed in images.manifest.json (checked by scripts/check-images.mjs).
  images: {
    unoptimized: true,
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 480, 640, 768, 1024, 1200, 1600, 1920],
    imageSizes: [64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    dangerouslyAllowSVG: false,
  },
  reactStrictMode: true,
  transpilePackages: ["@plimsoll/sdk"],
};

export default nextConfig;
