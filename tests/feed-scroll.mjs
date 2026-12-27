import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  for (const width of [1440, 390, 320]) {
    const p = await browser.newPage({
      viewport: { width, height: 870 },
      colorScheme: width === 390 ? "dark" : "light",
      deviceScaleFactor: 0.65,
    });
    p.setDefaultTimeout(4500);
    p.on("pageerror", (e) => console.log(e.message));
    // Exercise the slot even if no campaign is enabled in this local database.
    await p.route("**/api/state", async route => {
      const response = await route.fetch();
      if (response.status() !== 200) return route.fulfill({ response });
      const state = await response.json();
      state.catalog.feedAd = {active:true, title:"Тест", advertiser:"HRmeet",
        description:"Подбор вакансий", link:"/#/vacancies", button:"Найти", theme:"lime"};
      return route.fulfill({ response, json:state });
    });
    await p.goto("http://127.0.0.1:3000/");
    const cards = p.locator(".jobShelf article");
    const ad = p.locator(".homeGrid .feedAd");
    await ad.waitFor();
    const count = await cards.count();
    assert.equal(count, 5);
    if (width > 900) {
      await ad.scrollIntoViewIfNeeded();
      const pos = await ad.boundingBox(),
        feed = await cards.first().boundingBox();
      assert(pos.x + pos.width < feed.x);
      await p.screenshot({ path: "/tmp/ads-left.png" });
    }
    for (let i = 0; i < 20 && (await p.locator(".feedEnd").count()); i++) {
      const prev = await p.evaluate(() =>
        document.querySelector(".feedEnd")
          ? document.querySelectorAll(".jobShelf article").length
          : 0,
      );
      if (!prev) break;
      await p.evaluate(() =>
        document
          .querySelector(".feedEnd")
          ?.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      await p.waitForFunction(
        (n) => document.querySelectorAll(".jobShelf article").length > n,
        prev,
      );
    }
    const links = await cards
      .locator("h3 a")
      .evaluateAll((els) => els.map((e) => e.href));
    console.log(width, count, await cards.count(), links.length);
    assert(links.length > count && new Set(links).size === links.length);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    if (width <= 900)
      assert((await ad.boundingBox()).y > (await cards.last().boundingBox()).y);
    await p
      .locator(".pickBar")
      .getByRole("button", { name: "Удалённо", exact: true })
      .click();
    await p.waitForFunction(() =>
      [...document.querySelectorAll(".jobShelf article")].every((e) =>
        e.textContent.includes("Удалённо"),
      ),
    );
    assert((await cards.count()) <= 5);
    await p.close();
  }
} finally {
  await browser.close();
}
