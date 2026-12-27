import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4179, open: false },
});
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
const p = await browser.newPage({ viewport: { width: 375, height: 810 } });
p.setDefaultTimeout(3000);
p.on("pageerror", (e) => console.log(e.message));
try {
  await p.goto(server.resolvedUrls.local[0] + "#/vacancies");
  await p.locator(".search input[type=search]").fill("дизайнер");
  await p.getByText("+ Сохранить поиск", { exact: true }).click();
  await p.reload();
  await p.getByText(/Мои поиски · 1/).click();
  await p.getByText("Открыть поиск", { exact: true }).click();
  assert.equal(
    await p.locator(".search input[type=search]").inputValue(),
    "дизайнер",
  );
  await p.evaluate(() => {
    localStorage.current = "fixture";
    const cv = {
      title: "Дизайнер",
      skills: "Figma",
      exp: "Без опыта",
      key: "cv1",
    };
    localStorage.userfixture = JSON.stringify({
      profile: { name: "Тест" },
      region: "Москва",
      cvs: [cv, { ...cv, key: "cv2", title: "Курьер" }],
      apps: [],
      saved: [],
      hidden: [],
    });
  });
  await p.reload();
  await p.locator(".fitLabel").first().waitFor();
  await p.getByText("+ Сохранить поиск", { exact: true }).click();
  await p.getByLabel("Подписка", { exact: true }).check();
  await p.reload();
  await p.getByText(/Мои поиски · 1/).click();
  assert(await p.getByLabel("Подписка", { exact: true }).isChecked());
  await p.getByText("Открыть поиск", { exact: true }).click();
  await p.locator(".fitLabel").first().click();
  await p.locator(".fitDetail summary").click();
  await p.locator(".fitDetail select").selectOption("cv2");
  await p.goBack();
  await p.getByText(/История просмотров · 1/).click();
  await p.getByText("Очистить историю", { exact: true }).click();
  await p.getByText(/История просмотров · 0/).waitFor();
  await p.evaluate(() => {
    let user = JSON.parse(localStorage.userfixture);
    user.searches[0].cursor = -1;
    localStorage.userfixture = JSON.stringify(user);
  });
  await p.reload();
  await p.getByText(/Мои поиски · 1/).click();
  await p.locator(".jtGroup h3").waitFor();
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.getByText("Отметить прочитанными").click();
  assert.equal(await p.locator(".jtGroup h3").count(), 0);
  await p.evaluate(() => {
    let user = JSON.parse(localStorage.userfixture);
    user.searches[0].cursor = -1;
    localStorage.userfixture = JSON.stringify(user);
  });
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.reload();
  await p.getByLabel("Уведомления", { exact: true }).click();
  await p.getByText("Новое по подписке", { exact: true }).first().click();
  await p.waitForURL("**/#/vacancy/*");
  console.log("PASS");
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(0, 320));
  throw e;
} finally {
  await browser.close();
  await server.close();
}
