import { expect, test } from "@playwright/test";

const viewports = [
  { name: "phone-360", width: 360, height: 800 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "phone-430", width: 430, height: 932 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1440", width: 1440, height: 900 }
];

test("homepage uses vehicle artwork and no longer renders Morocco map artwork", async ({ page }) => {
  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/");
    await expect(page.locator(".approved-entry-visual")).toBeVisible();
    await expect(page.locator(".approved-entry-map, .approved-map-art, img.morocco-mark")).toHaveCount(0);
    const cards = page.locator(".approved-entry-vehicle-card");
    await expect(cards).toHaveCount(3);
    for (let index = 0; index < 3; index += 1) {
      await expect(cards.nth(index)).toBeVisible();
      const image = cards.nth(index).locator("img");
      await expect(image).toBeVisible();
      await image.evaluate(async (node: HTMLImageElement) => {
        await node.decode();
        if (node.naturalWidth === 0 || node.naturalHeight === 0) {
          throw new Error("Vehicle artwork failed to load");
        }
      });
    }
    const dimensions = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      pageWidth: document.documentElement.scrollWidth
    }));
    expect(dimensions.pageWidth).toBeLessThanOrEqual(dimensions.viewportWidth + 1);
  }
});
