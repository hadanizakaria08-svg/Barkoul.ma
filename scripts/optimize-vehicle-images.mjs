import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pathToFileURL } from "node:url";

const sharpEntry = path.join(root, ".sharp-tool", "node_modules", "sharp", "lib", "index.js");
const { default: sharp } = await import(pathToFileURL(sharpEntry).href);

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
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/Ouibus_Irizar_i6_-_Paris_Bercy.jpg/1280px-Ouibus_Irizar_i6_-_Paris_Bercy.jpg"
  }
];

await fs.mkdir(outputDir, { recursive: true });

for (const source of sources) {
  let input;
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(source.url, {
        headers: {
          "User-Agent": "Barkoul.ma image optimizer/1.0 (https://github.com/hadanizakaria08-svg/Barkoul.ma)",
          "Accept": "image/avif,image/webp,image/apng,image/jpeg,image/*,*/*;q=0.8"
        },
        signal: AbortSignal.timeout(45000)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.startsWith("image/")) throw new Error(`Unexpected content type: ${contentType}`);
      input = Buffer.from(await response.arrayBuffer());
      if (input.length === 0) throw new Error("Empty image response");
      break;
    } catch (error) {
      lastError = error;
      if (attempt === 4) break;
      const delay = attempt * 5000;
      console.warn(`Download attempt ${attempt} failed for ${source.name}: ${error.message}; retrying in ${delay}ms`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  if (!input) throw new Error(`Image download failed for ${source.name} after 4 attempts: ${lastError?.message}`);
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
