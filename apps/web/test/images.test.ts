import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import manifest from "../images.manifest.json";
import { config } from "../lib/config";
import { STATIC_IMAGES, staticImage, staticImageSrc } from "../lib/images";
// @ts-expect-error plain JS module
import { checkImages, findRawImgTags, readPngSize } from "../scripts/check-images.mjs";

const BASE = config.basePath;
const WEB_ROOT = fileURLToPath(new URL("..", import.meta.url));

afterEach(() => {
  config.basePath = BASE;
});

describe("static image manifest", () => {
  it("registers the og card with its real dimensions", () => {
    expect(STATIC_IMAGES.og).toEqual(manifest.og);
    expect(staticImage("og")).toMatchObject({ file: "og.png", width: 1200, height: 630 });
    expect(() => staticImage("missing")).toThrow(/Unknown static image/);
  });

  it("adds the deployment base path to the public URL", () => {
    config.basePath = "";
    expect(staticImageSrc("og.png")).toBe("/og.png");
    config.basePath = "/plimsoll-app";
    expect(staticImageSrc("og.png")).toBe("/plimsoll-app/og.png");
    expect(staticImageSrc("/og.png")).toBe("/plimsoll-app/og.png");
  });
});

describe("check-images script", () => {
  it("passes on the repository's public images", () => {
    expect(checkImages(WEB_ROOT).errors).toEqual([]);
  });

  it("reads PNG dimensions from the IHDR header", () => {
    const png = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
    png.writeUInt32BE(1200, 16);
    png.writeUInt32BE(630, 20);
    expect(readPngSize(png)).toEqual({ width: 1200, height: 630 });
    expect(readPngSize(Buffer.from("not a png at all, really not"))).toBeNull();
  });

  it("finds raw <img> tags but ignores comments and next/image", () => {
    expect(findRawImgTags('<img src="/a.png" alt="a" />')).toHaveLength(1);
    const tags = findRawImgTags(
      '{/* <img src="/a.png" /> */} <Image src="/a.png" alt="a" />',
    );
    expect(tags).toEqual([]);
  });
});
