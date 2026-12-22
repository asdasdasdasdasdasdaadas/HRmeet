import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  for (const [width, theme] of [
    [1440, "light"],
    [390, "dark"],
    [320, "light"],
    [820, "dark"],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height: 900 },
      colorScheme: theme,
      deviceScaleFactor: 0.7,
    });
    p.setDefaultTimeout(4000);
    await p.goto(
      "http://127.0.0.1:3000/#/vacancy/" + (process.env.VACANCY_ID || 1032),
    );
    await p.locator(".vacancyPage h1").waitFor();
    await p.evaluate(() => document.fonts.ready);
    if (process.env.SHOTS)
      await p.screenshot({ path: "/tmp/job" + width + ".png", fullPage: true });
    const fits = () =>
      p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    assert(await fits());
    assert((await p.locator(".decision .lime").boundingBox()).y < 780);
    for (const selector of [
      ".jobTrust .replySummary",
      ".jobTrust .repSummary",
      ".discoveryCard .replyBadge",
    ]) {
      const item = p.locator(selector).first();
      await item.hover();
      assert(
        await item.evaluate((button) =>
          [button, ...button.querySelectorAll("*")].every(
            (el) =>
              !getComputedStyle(el).textDecorationLine.includes("underline"),
          ),
        ),
      );
      if (selector.includes("jobTrust")) {
        assert(
          await item.evaluate((button) => {
            const box = button.getBoundingClientRect();
            return [...button.querySelectorAll("span, strong, small")].every(
              (el) => {
                const r = el.getBoundingClientRect();
                return r.x >= box.x + 10 && r.right <= box.right - 10;
              },
            );
          }),
          selector,
        );
        if (process.env.SHOTS && selector.endsWith("replySummary"))
          await p
            .locator(".jobTrust")
            .screenshot({ path: "/tmp/hover" + width + ".png" });
      }
    }
    const passport = p.locator(".vacancyPassport > summary");
    const terms = p.locator(".jobTermsList");
    assert(await terms.isHidden());
    await passport.click();
    assert(await terms.isVisible());
    const stats = p.getByText("Как идёт подбор", { exact: true });
    await stats.click();
    await p.locator(".jobPipeline").waitFor();
    assert(await fits());
    await stats.click();
    await passport.press("Enter");
    assert(await terms.isHidden());
    await p.locator(".decision .lime").click();
    await p.getByRole("dialog").waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".jobTrust .replySummary").click();
    await p.getByRole("dialog").waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".jobTrust .repSummary").click();
    await p.getByRole("dialog").waitFor();
    console.log("OK", width);
    await p.close();
  }
} finally {
  await browser.close();
}
