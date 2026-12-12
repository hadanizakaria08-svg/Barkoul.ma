import { expect, test } from "@playwright/test";

test("transport welcome scene replaces every former map view", async ({ page }) => {
  for (const viewport of [{ width: 360, height: 800 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.locator(".approved-entry-desert")).toBeVisible();
    await expect(page.locator(".approved-entry-vehicles .approved-entry-vehicle-card")).toHaveCount(3);
    await expect(page.locator(".approved-entry-map, .morocco-mark, .approved-map-art")).toHaveCount(0);
    await expect(page.locator(".approved-entry-desert")).toContainText("جميع أنحاء المغرب");
  }
});
