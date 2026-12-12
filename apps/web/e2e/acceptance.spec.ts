import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("renders the approved Arabic RTL welcome screen with transport illustration, truck, bus and login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Barkoul\.ma/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator(".approved-entry-hero")).toBeVisible();
  await expect(page.getByRole("img", { name: "خريطة جغرافية للمغرب توضح نطاق تغطية خدمات Barkoul والمدن الرئيسية" })).toBeVisible();
  await expect(page.locator(".approved-entry-vehicles img")).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
  await expect(page.locator(".account-type-picker")).toHaveCount(0);
  await expect(page.getByLabel("البريد الإلكتروني")).toBeVisible();
  await expect(page.getByRole("link", { name: "تصفح خدمات الموقع كزائر" })).toHaveAttribute("href", "?page=services");
});

test("opens the separate services and publishing routes without exposing the cargo form to guests", async ({ page }) => {
  await page.goto("/?page=services");
  await expect(page.locator(".approved-services-hero")).toBeVisible();
  await expect(page.locator("#publish")).toHaveCount(0);
  await page.locator(".approved-services-topbar").getByRole("link", { name: "أنشر شحنة" }).click();
  await expect(page).toHaveURL(/[?]page=publish#publish-account$/);
  await expect(page.getByRole("heading", { name: "أنشر شحنتك" })).toBeVisible();
  await expect(page.getByLabel("البريد الإلكتروني")).toBeVisible();
  await expect(page.locator("#publish")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "الدخول بالبصمة أو مفتاح المرور" })).toHaveCount(0);
});

test("does not expose publisher-role refresh to signed-out visitors", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "إعادة التحقق من الصلاحية" })).toHaveCount(0);
});

test("preserves route filters, all cargo categories, vehicle groups and private publishing controls", async ({ page }) => {
  await page.goto("/?page=services");
  await expect(page.locator("#search").getByLabel("من مدينة")).toBeVisible();
  await expect(page.locator("#search").getByLabel("إلى مدينة")).toBeVisible();
  await expect(page.locator("#search").getByLabel("نوع المركبة")).toBeVisible();
  await expect(page.locator(".approved-category-grid a")).toHaveCount(27);
  await expect(page.locator("#vehicle-categories .vehicle-category-tab")).toHaveCount(3);
  await expect(page.getByText("شحنات أخرى", {exact:true})).toBeVisible();
  await expect(page.getByLabel("البريد الإلكتروني")).toHaveCount(0);
  await page.locator("#vehicle-categories .vehicle-category-tab").nth(1).click();
  await page.locator("#vehicle-categories .vehicle-subtype-card").nth(1).click();
  await expect(page.locator("#search").getByLabel("نوع المركبة")).toHaveValue("شاحنة صغيرة");
  await page.goto("/?page=publish#publish-account");
  await expect(page.getByLabel("البريد الإلكتروني")).toBeVisible();
  await expect(page.getByLabel("كلمة المرور")).toBeVisible();
});

test("keeps both approved public pages responsive without horizontal overflow at common device widths", async ({ page }) => {
  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/", "/?page=services"]) {
      await page.goto(path);
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth
      }));
      expect(dimensions.document, `horizontal overflow at ${width}px on ${path}`).toBeLessThanOrEqual(dimensions.viewport);
    }
  }
});

test("meets automated WCAG 2.2 AA accessibility checks on the approved welcome screen", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});

test("ships a restrictive browser security policy and referrer policy", async ({ page }) => {
  await page.goto("/");
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("script-src 'self'");
  expect(csp).toContain("https://*.supabase.co");
  expect(csp).not.toContain("'unsafe-eval'");
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "strict-origin-when-cross-origin");
});

test("does not show the admin-room entry in the public services navigation", async ({ page }) => {
  await page.goto("/?page=services");
  await expect(page.getByRole("link", { name: /غرفة المدير/ })).toHaveCount(0);
});

test("retires the legacy admin hash route without opening the owner console", async ({ page }) => {
  await page.goto("/#admin");
  await expect(page.getByRole("heading", { name: "غرفة المدير" })).toHaveCount(0);
  await expect(page.getByText("مركز التحكم")).toHaveCount(0);
});

test("blocks direct access to the new owner console for signed-out visitors", async ({ page }) => {
  await page.goto("/#owner-console");
  await expect(page.getByRole("heading", { name: "غرفة المدير" })).toBeVisible();
  await expect(page.getByText("سجّل الدخول بحساب المالك للوصول إلى لوحة الإدارة المحمية.", { exact: false })).toBeVisible();
  await expect(page.getByText("مركز التحكم")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "تسجيل الخروج" })).toHaveCount(0);
});

test("keeps the welcome screen focused on direct sign-in and uses the original Barkoul map artwork", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".approved-entry-role-choice")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /غرفة المدير/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
  await expect(page.locator(".approved-map-attribution")).toHaveCount(0);
  await expect(page.locator(".approved-entry-map .morocco-mark")).toHaveAttribute("src", "./morocco-transport-map.svg");
  await expect(page.locator(".approved-entry-map .morocco-mark")).toHaveAttribute("loading", "eager");
  await expect(page.locator(".approved-entry-footer")).toContainText("رسم توضيحي خاص بمنصة Barkoul");
});

test("vehicle subtype choices always include a visible photo and update the route filter", async ({ page }) => {
  await page.goto("/?page=services");
  const groups = page.locator("#vehicle-categories .vehicle-category-tab");
  await expect(groups).toHaveCount(3);
  for (const [index, groupName] of ["شاحنات كبيرة", "شاحنات", "حافلة"].entries()) {
    await expect(groups.nth(index)).toContainText(groupName);
    await groups.nth(index).click();
    const subtypeCards = page.locator(".vehicle-subtype-card");
    await expect(subtypeCards.first()).toBeVisible();
    const subtypeCount = await subtypeCards.count();
    await expect(subtypeCards.locator("img")).toHaveCount(subtypeCount);
    for (let index = 0; index < subtypeCount; index += 1) {
      await expect(subtypeCards.nth(index).locator("img")).toHaveAttribute("src", /^(\.\/vehicles\/|https:\/\/images\.unsplash\.com\/|https:\/\/upload\.wikimedia\.org\/)/);
    }
    await subtypeCards.first().click();
    await expect(page.locator("#search").getByLabel("نوع المركبة")).not.toHaveValue("");
  }
});

test("services screen passes automated WCAG 2.2 AA checks", async ({ page }) => {
  await page.goto("/?page=services");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});

test("keeps the complete original Morocco map visible on desktop and mobile", async ({ page }) => {
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const dimensions = await page.evaluate(() => {
      const frame = document.querySelector(".approved-entry-map")?.getBoundingClientRect();
      const map = document.querySelector(".approved-entry-map .morocco-mark")?.getBoundingClientRect();
      const image = document.querySelector(".approved-entry-map .morocco-mark");
      return frame && map && image ? {
        mapWidth: map.width, mapHeight: map.height,
        mapInsideFrame: map.left >= frame.left - 1 && map.right <= frame.right + 1 &&
          map.top >= frame.top - 1 && map.bottom <= frame.bottom + 1,
        imageLoaded: image.complete && image.naturalWidth > 0
      } : null;
    });
    expect(dimensions).not.toBeNull();
    expect(dimensions!.mapInsideFrame).toBe(true);
    expect(dimensions!.imageLoaded).toBe(true);
    expect(dimensions!.mapWidth).toBeGreaterThan(0);
    expect(dimensions!.mapHeight).toBeGreaterThan(0);
  }
});

test("uses real photo assets for all three main vehicle groups", async ({ page }) => {
  await page.goto("/?page=services");
  const images = page.locator("#vehicle-categories .vehicle-category-tab img");
  await expect(images).toHaveCount(3);
  for (let index = 0; index < 3; index += 1) {
    await expect(images.nth(index)).toHaveAttribute("src", /^(\.\/vehicles\/|https:\/\/images\.unsplash\.com\/|https:\/\/upload\.wikimedia\.org\/)/);
  }
});
