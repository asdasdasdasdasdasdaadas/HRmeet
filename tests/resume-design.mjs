import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
const app = await preview({
  preview: { host: "127.0.0.1", port: 4191, open: false },
});
try {
  for (const [width, theme] of [
    [1440, "light"],
    [390, "light"],
    [320, "dark"],
    [820, "dark"],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height: 960 },
      colorScheme: theme,
      reducedMotion: "reduce",
      deviceScaleFactor: 0.65,
    });
    p.setDefaultTimeout(4000);
    const base = app.resolvedUrls.local[0];
    async function check(name) {
      await p.evaluate(() => document.fonts.ready);
      if (process.env.CV_SHOTS)
        await p.screenshot({
          path: "/tmp/resume-" + width + "-" + name + ".png",
          fullPage: name !== "titles",
        });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        width + name,
      );
    }
    await p.goto("http://127.0.0.1:3000/#/resume/new");
    await p.locator(".wizPanel").waitFor();
    await check("new");
    const role = p.locator(".wizPanel [name=title]");
    const options = p.locator(".resumeOptions [role=option]");
    await role.click();
    await options.first().waitFor();
    await role.fill("HR-бизнес-партнёр");
    await options.first().click();
    assert.equal(await role.inputValue(), "HR бизнес партнёр");
    await role.fill("медсестра");
    assert.equal(await options.first().innerText(), "Медицинская сестра");
    await role.fill("фронтенд");
    await p.waitForTimeout(150);
    assert(
      await role.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return (
          document.elementFromPoint(r.left + 10, r.top + r.height / 2) === e
        );
      }),
    );
    await check("titles");
    await role.press("ArrowDown");
    await role.press("Enter");
    assert.equal(await role.inputValue(), "Frontend разработчик");
    await role.fill("бухг");
    await options.first().click();
    assert.equal(await role.inputValue(), "Бухгалтер");
    await p.locator(".wizLinks button").nth(3).click();
    await p.locator(".moreSkills").click();
    assert((await p.locator(".cvPills button").count()) > 20);
    await p
      .getByRole("button", { name: "1С:Бухгалтерия", exact: true })
      .click();
    const skills = p.locator(".wizPanel [name=skills]");
    await skills.fill("1С:Бухгалтерия, pyt");
    await options.getByText("Python", { exact: true }).click();
    assert.equal(await skills.inputValue(), "1С:Бухгалтерия, Python, ");
    await skills.fill("Python, python, Excel");
    assert.equal(await p.locator(".cvPills [aria-pressed=true]").count(), 2);
    await skills.press("Escape");
    await p.locator(".wizLinks button").first().click();
    await role.fill("Моя уникальная должность");
    await role.press("Tab");
    assert.equal(await role.inputValue(), "Моя уникальная должность");
    await p.goto(base);
    await p.evaluate(() => (localStorage.current = "79000000000"));
    await p.reload();
    await p.goto(base + "#/resumes");
    await p.locator(".cvcard").first().waitFor();
    await check("list");
    await p.locator(".cvbtn button").first().click();
    await p.locator(".wizPanel").waitFor();
    await check("edit");
    const jump = async (i) => p.locator(".wizLinks button").nth(i).click();
    const title = "Ведущий специалист по корпоративным коммуникациям";
    await p.locator("[name=title]").fill(title);
    await jump(3);
    await check("skills");
    await p.locator(".resumeReview").click();
    await p.locator(".resumeSheet").waitFor();
    await check("final");
    await p.locator(".wizFoot [type=submit]").click();
    await p.locator(".cvcard h3").filter({ hasText: title }).waitFor();
    await check("saved");
    console.log("PASS", width, theme);
    await p.close();
  }
} finally {
  await browser.close();
  app.httpServer.close();
}
