import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = path.join(root, "apps", "web", "public", "vehicles");
const variants = [480, 960, 1440];
const sources = [
  {
    name: "large-truck",
    url: "https://upload.wikimedia.org/wikipedia/commons/f/f1/Volvo_FH_%282024%29.jpg"
  },
  {
    name: "small-truck",
    url: "https://upload.wikimedia.org/wikipedia/commons/b/bb/2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg"
  },
  {
    name: "coach-bus",
    url: "https://upload.wikimedia.org/wikipedia/commons/6/67/Irizar_i6.jpg"
  }
];

await fs.mkdir(outputDir, { recursive: true });

for (const source of sources) {
  const response = await fetch(source.url, {
    headers: { "User-Agent": "BarkoulVehicleImagePipeline/1.0 (static site build)" },
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`Image download failed for ${source.name}: HTTP ${response.status}`);
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.startsWith("image/")) throw new Error(`Unexpected content type for ${source.name}: ${contentType}`);
  const input = Buffer.from(await response.arrayBuffer());
  if (input.length === 0 || input.length > 25 * 1024 * 1024) {
    throw new Error(`Image size is invalid for ${source.name}: ${input.length} bytes`);
  }

  const metadata = await sharp(input, { failOn: "error", limitInputPixels: 50_000_000 }).metadata();
  if (!metadata.width || !metadata.height || metadata.width < 320 || metadata.height < 200) {
    throw new Error(`Source image dimensions are too small for ${source.name}`);
  }

  for (const width of variants) {
    const destination = path.join(outputDir, `${source.name}-${width}.webp`);
    await sharp(input, { failOn: "error", limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width, height: Math.round(width * 0.75), fit: "inside", withoutEnlargement: true })
      .webp({ quality: 90, effort: 6, smartSubsample: true })
      .toFile(destination);
  }

  console.log(`Optimized ${source.name}: ${metadata.width}x${metadata.height} -> WebP 480/960/1440 (no upscaling, aspect ratio preserved)`);
}

console.log("Barkoul vehicle image pipeline completed.");
