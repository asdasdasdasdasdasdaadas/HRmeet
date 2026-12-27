import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
const app = await preview({
  preview: { host: "127.0.0.1", port: 4193, open: false },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
});
const base = app.resolvedUrls.local[0];
try {
  for (const [role, width] of [
    ["", 360],
    ["79000000000", 1280],
    ["company:79000000000", 1280],
    ["company:79000000000", 320],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 790 },
      colorScheme: "dark",
    });
    page.setDefaultTimeout(4500);
    await page.addInitScript((user) => {
      localStorage.current = user;
    }, role);
    const expected = async (mode) =>
      assert.equal(await page.locator("html").getAttribute("data-theme"), mode);
    const button = (name) => page.getByRole("button", { name, exact: true });
    async function enter() {
      if (role === "79000000000") await button("Меню профиля").click();
      await button("Настройки").click();
      await page.locator(".appearance").waitFor();
    }
    await page.goto(base + (role.startsWith("company") ? "#/employer" : ""));
    await expected("light");
    await enter();
    assert.equal(await button("Светлая").getAttribute("aria-pressed"), "true");
    await button("Тёмная").click();
    await expected("dark");
    if (!role) await page.screenshot({ path: "/tmp/hr-settings.png" });
    await page.reload();
    await expected("dark");
    await enter();
    await button("Как в системе").click();
    await page.emulateMedia({ colorScheme: "light" });
    await page.waitForSelector("html[data-theme=light]");
    await button("Светлая").click();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.keyboard.press("Escape");
    await page.locator(".appearance").waitFor({ state: "hidden" });
    await expected("light");
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    if (!role)
      for (const path of ["rabota/", "rabotodatelyam/"]) {
        await page.evaluate(() => localStorage.removeItem("hrmeet-theme"));
        await page.goto(base + path);
        await expected("light");
      }
    console.log(role || "guest", width, "OK");
    await page.close();
  }
} finally {
  await browser.close();
  await app.close();
}
