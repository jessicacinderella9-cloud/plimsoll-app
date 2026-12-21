// Pre-build check for the static image pipeline. Run by the web build before
// `next build` (and by `npm run check:images`). It makes sure every image in
// apps/web/public is registered in images.manifest.json with its real
// intrinsic dimensions, stays under the byte budget, and that app code renders
// images through AppImage/next/image instead of a raw <img> element.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const MAX_IMAGE_BYTES = 512 * 1024;

export const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".avif",
  ".gif",
  ".svg",
]);

/** Width and height from a PNG IHDR chunk, or null when the bytes are not a PNG. */
export function readPngSize(buffer) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buffer.length < 24) return null;
  for (let i = 0; i < signature.length; i += 1) {
    if (buffer[i] !== signature[i]) return null;
  }
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

/** Width and height from a JPEG SOF marker, or null when none is found. */
export function readJpegSize(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) return null;
    let marker = buffer[offset + 1];
    while (marker === 0xff) {
      offset += 1;
      marker = buffer[offset + 1];
    }
    const length = buffer.readUInt16BE(offset + 2);
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    if (length < 2) return null;
    offset += 2 + length;
  }
  return null;
}

const VIEW_BOX = /viewBox=["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i;

/** Width and height from an SVG root element, or null when absent. */
export function readSvgSize(text) {
  const viewBox = VIEW_BOX.exec(text);
  if (viewBox) return { width: Number(viewBox[1]), height: Number(viewBox[2]) };
  const width = /\swidth=["']([\d.]+)/i.exec(text);
  const height = /\sheight=["']([\d.]+)/i.exec(text);
  if (width && height) return { width: Number(width[1]), height: Number(height[1]) };
  return null;
}

/** Raw <img> tags in source text, ignoring comments. */
export function findRawImgTags(text) {
  const stripped = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  return stripped.match(/<img\b[^>]*>/gi) ?? [];
}

function listFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

function imageSize(full, ext) {
  if (ext === ".png") return readPngSize(readFileSync(full));
  if (ext === ".jpg" || ext === ".jpeg") return readJpegSize(readFileSync(full));
  if (ext === ".svg") return readSvgSize(readFileSync(full, "utf8"));
  return null;
}

/**
 * Checks the manifest and the app source under `webRoot` (apps/web).
 * Returns every problem found, so one run reports all of them.
 */
export function checkImages(webRoot) {
  const publicDir = join(webRoot, "public");
  const manifestPath = join(webRoot, "images.manifest.json");
  const errors = [];
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { errors: [`images.manifest.json could not be read: ${reason}`], images: [] };
  }
  if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest)) {
    return { errors: ["images.manifest.json must be an object keyed by image name"], images: [] };
  }

  const seenFiles = new Map();
  const images = [];
  const publicRoot = resolve(publicDir);
  for (const [name, entry] of Object.entries(manifest)) {
    if (!entry || typeof entry !== "object") {
      errors.push(`manifest entry "${name}" must be an object`);
      continue;
    }
    const { file, width, height, alt } = entry;
    if (typeof file !== "string" || file.length === 0) {
      errors.push(`manifest entry "${name}" is missing a file`);
      continue;
    }
    if (typeof alt !== "string" || alt.trim().length === 0) {
      errors.push(`manifest entry "${name}" is missing alt text`);
    }
    if (
      typeof width !== "number" ||
      !(width > 0) ||
      typeof height !== "number" ||
      !(height > 0)
    ) {
      errors.push(`manifest entry "${name}" needs positive width and height`);
    }
    const normalized = file.replace(/^\/+/, "");
    if (seenFiles.has(normalized)) {
      errors.push(
        `manifest entries "${seenFiles.get(normalized)}" and "${name}" point at ${normalized}`,
      );
    }
    seenFiles.set(normalized, name);
    const full = resolve(publicDir, normalized);
    if (!full.startsWith(publicRoot)) {
      errors.push(`manifest entry "${name}" points outside public/`);
      continue;
    }
    if (!existsSync(full)) {
      errors.push(`manifest entry "${name}" points at a missing file: ${normalized}`);
      continue;
    }
    const stat = statSync(full);
    if (stat.size > MAX_IMAGE_BYTES) {
      errors.push(`${normalized} is ${stat.size} bytes (limit ${MAX_IMAGE_BYTES})`);
    }
    const ext = extname(normalized).toLowerCase();
    const size = imageSize(full, ext);
    if (size && (size.width !== width || size.height !== height)) {
      errors.push(
        `${normalized} is ${size.width}x${size.height}, but the manifest says ${width}x${height}`,
      );
    }
    images.push({ name, file: normalized, bytes: stat.size, width, height });
  }

  for (const full of listFiles(publicDir)) {
    const ext = extname(full).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(ext)) continue;
    const rel = relative(publicDir, full).split(sep).join("/");
    if (!seenFiles.has(rel)) errors.push(`${rel} is in public/ but not in images.manifest.json`);
  }

  for (const dirName of ["app", "components"]) {
    for (const full of listFiles(join(webRoot, dirName))) {
      if (!/\.(ts|tsx)$/.test(full)) continue;
      if (findRawImgTags(readFileSync(full, "utf8")).length > 0) {
        errors.push(
          `${relative(webRoot, full)} uses a raw <img> tag; use AppImage/next/image instead`,
        );
      }
    }
  }

  return { errors, images };
}

function main() {
  const webRoot = resolve(process.argv[2] ?? fileURLToPath(new URL("..", import.meta.url)));
  const { errors, images } = checkImages(webRoot);
  if (errors.length > 0) {
    for (const error of errors) process.stderr.write(`check-images: ${error}\n`);
    process.stderr.write(`check-images: ${errors.length} problem(s) found\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    `check-images: ${images.length} image(s) registered, all pass next/image checks\n`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
