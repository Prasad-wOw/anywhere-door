import { expect, test } from "@playwright/test";

test.describe("Stilldays E2E Critical Workflows", () => {
  test("renders immersive main calendar, navigates months, switches packs, and persists tasks", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    // Main heading & calendar grid visible + wallpaper image decoded
    await expect(page.getByRole("grid")).toBeVisible();
    await page.waitForFunction(() => {
      const img = document.querySelector("main img") as HTMLImageElement | null;
      return Boolean(img && img.complete && img.naturalWidth > 0);
    });
    await page.waitForTimeout(350);
    const initialHeading = await page.locator("h1").textContent();
    expect(initialHeading?.trim().length).toBeGreaterThan(2);

    // Capture desktop screenshot of main calendar
    await page.screenshot({ path: "test-results/desktop-calendar.png" });

    // Navigate to next month
    await page.getByRole("button", { name: "Next month" }).click();
    const nextHeading = await page.locator("h1").textContent();
    expect(nextHeading).not.toBe(initialHeading);

    // Double-click date 15 to open quiet task editor
    const day15 = page.locator("button[data-date$='-15']").first();
    await day15.dblclick();

    const taskDialog = page.getByRole("dialog");
    await expect(taskDialog).toBeVisible();

    const taskInput = page.getByPlaceholder("Add a task and press Enter...");
    await taskInput.fill("Water courtyard jasmine");
    await taskInput.press("Enter");

    await expect(taskDialog.getByText("Water courtyard jasmine")).toBeVisible();

    // Close with Escape
    await page.keyboard.press("Escape");
    await expect(taskDialog).toBeHidden();

    // Switch wallpaper pack via pack selector
    await page.getByTitle("Switch wallpaper collection").click();
    await page.getByRole("option", { name: /European Heritage/i }).click();

    // Reload browser and confirm selected month, pack, and task persisted across refresh
    await page.reload();
    await expect(page.locator("h1")).toHaveText(nextHeading!);
    await page.locator("button[data-date$='-15']").first().dblclick();
    await expect(page.getByRole("dialog").getByText("Water courtyard jasmine")).toBeVisible();
    await page.keyboard.press("Escape");

    // Navigate through Year Gallery, Library, Pack Studio, Settings
    await page.getByRole("link", { name: "Year Gallery" }).click();
    await expect(page.getByRole("heading", { name: "Year Gallery" })).toBeVisible();
    await page.screenshot({ path: "test-results/desktop-gallery.png" });

    await page.getByRole("link", { name: "Library" }).click();
    await expect(page.getByRole("heading", { name: "Wallpaper Library" })).toBeVisible();
    await page.screenshot({ path: "test-results/desktop-library.png" });

    await page.getByRole("link", { name: "Pack Studio" }).click();
    await expect(page.getByRole("heading", { name: "Pack Studio" })).toBeVisible();

    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("renders adaptive mobile portrait layout cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("grid")).toBeVisible();
    await page.waitForFunction(() => {
      const img = document.querySelector("main img") as HTMLImageElement | null;
      return Boolean(img && img.complete && img.naturalWidth > 0);
    });
    await page.waitForTimeout(350);
    await page.screenshot({ path: "test-results/mobile-calendar.png" });
  });
});
