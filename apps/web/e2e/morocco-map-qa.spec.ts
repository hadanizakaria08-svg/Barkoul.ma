import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const viewports = [
  { name: "phone-360", width: 360, height: 800 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "phone-430", width: 430, height: 932 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1440", width: 1440, height: 900 }
];

test("Morocco map image loads fully inside its frame on every target screen", async ({ page }) => {
  const output = join(process.cwd(), "test-results", "morocco-map-qa");
  await mkdir(output, { recursive: true });

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/");
    const frame = page.locator(".approved-map-art");
    const map = page.locator(".approved-entry-map");
    const visual = page.locator(".approved-entry-visual");
    const image = frame.locator("img.morocco-mark");

    await expect(frame, viewport.name + ": map frame exists").toBeVisible();
    await expect(map, viewport.name + ": map group exists").toBeVisible();
    await expect(visual, viewport.name + ": hero exists").toBeVisible();
    await expect(image, viewport.name + ": map image exists").toBeVisible();

    await image.evaluate(async (node: HTMLImageElement) => {
      if (!node.complete) {
        await new Promise<void>((resolve, reject) => {
          node.addEventListener("load", () => resolve(), { once: true });
          node.addEventListener("error", () => reject(new Error("Morocco map image failed to load")), { once: true });
        });
      }
      if (node.naturalWidth === 0 || node.naturalHeight === 0) {
        throw new Error("Morocco map image has no intrinsic dimensions");
      }
      await node.decode();
    });

    const measurements = await page.evaluate(() => {
      const frameNode = document.querySelector<HTMLElement>(".approved-map-art")!;
      const imageNode = frameNode.querySelector<HTMLImageElement>("img.morocco-mark")!;
      const mapNode = document.querySelector<HTMLElement>(".approved-entry-map")!;
      const visualNode = document.querySelector<HTMLElement>(".approved-entry-visual")!;
      const rect = (node: Element) => {
        const r = node.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      };
      return {
        frame: rect(frameNode),
        image: rect(imageNode),
        map: rect(mapNode),
        visual: rect(visualNode),
        naturalWidth: imageNode.naturalWidth,
        naturalHeight: imageNode.naturalHeight,
        objectFit: getComputedStyle(imageNode).objectFit,
        overflow: getComputedStyle(frameNode).overflow,
        viewportWidth: document.documentElement.clientWidth,
        pageWidth: document.documentElement.scrollWidth
      };
    });

    expect(measurements.naturalWidth, viewport.name + ": source image width").toBeGreaterThan(0);
    expect(measurements.naturalHeight, viewport.name + ": source image height").toBeGreaterThan(0);
    expect(measurements.objectFit, viewport.name + ": map must preserve its full aspect ratio").toBe("contain");
    expect(measurements.frame.width, viewport.name + ": frame width").toBeGreaterThanOrEqual(100);
    expect(measurements.frame.height, viewport.name + ": frame height").toBeGreaterThanOrEqual(190);
    expect(measurements.image.left, viewport.name + ": image stays inside frame left").toBeGreaterThanOrEqual(measurements.frame.left - 1);
    expect(measurements.image.top, viewport.name + ": image stays inside frame top").toBeGreaterThanOrEqual(measurements.frame.top - 1);
    expect(measurements.image.right, viewport.name + ": image stays inside frame right").toBeLessThanOrEqual(measurements.frame.right + 1);
    expect(measurements.image.bottom, viewport.name + ": image stays inside frame bottom").toBeLessThanOrEqual(measurements.frame.bottom + 1);
    expect(measurements.map.left, viewport.name + ": map group remains in hero").toBeGreaterThanOrEqual(measurements.visual.left - 1);
    expect(measurements.map.right, viewport.name + ": map group remains in hero").toBeLessThanOrEqual(measurements.visual.right + 1);
    expect(measurements.pageWidth, viewport.name + ": no horizontal page overflow").toBeLessThanOrEqual(measurements.viewportWidth + 1);

    await page.screenshot({
      path: join(output, viewport.name + ".png"),
      fullPage: true,
      animations: "disabled"
    });
  }
});
