import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { enroll, totp } from "../server/staff.mjs";
const dir = mkdtempSync(tmpdir() + "/hm-panel-"),
  file = dir + "/test.sqlite",
  key = randomBytes(32);
const child = spawn(process.execPath, ["server/main.mjs"], {
  env: {
    ...process.env,
    PORT: "0",
    HOST: "127.0.0.1",
    SITE_URL: "",
    HR_PHONE_LOGIN: "1",
    HR_SANDBOX: "1",
    NODE_ENV: "test",
    DB_FILE: file,
    ADMIN_KEY: key.toString("hex"),
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser, db;
try {
  const origin =
    "http://127.0.0.1:" +
    String((await once(child.stdout, "data"))[0]).split(" ")[1];
  db = new DatabaseSync(file);
  async function create(login, role) {
    const secret = randomBytes(20),
      password = randomBytes(24).toString("hex");
    db.prepare(
      "INSERT INTO staff(login,role,salt,pw,secret) VALUES(?,?,?,?,?)",
    ).run(...(await enroll(login, role, password, key, secret)));
    return {
      login,
      password,
      code: totp(secret, Math.floor(Date.now() / 30000)),
    };
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 375, height: 790 },
    colorScheme: "dark",
  });
  const p = await context.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(origin + "/admin/");
  await p.waitForSelector("#signin");
  assert.equal(await p.locator("html").getAttribute("data-theme"), "light");
  await p.getByRole("button", { name: "Настройки" }).click();
  await p.selectOption("#adminTheme", "dark");
  assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
  await p.keyboard.press("Escape");
  const admin = await create("owner", "admin");
  for (const [k, v] of Object.entries(admin))
    await p.fill("[name=" + k + "]", v);
  await p.click("#signin button");
  await p.waitForSelector(".metrics");

  const state = async () =>
    (await (await fetch(origin + "/api/state")).json()).listings;
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const field = (name) => p.locator("#jobForm [name=" + name + "]");

  await p.click("nav [data-tab=jobs]");
  assert.equal((await state()).length, 0);
  await p.click("#createJob");
  const fill = async (values) => {
    for (const [k, v] of Object.entries(values)) await field(k).fill(v);
  };
  const common = {
    point: "55.757, 37.618",
    address: "Манежная площадь",
    title: "Дизайнер интерфейсов",
    city: "Москва",
    min: "100000",
    task: "Проектировать интерфейсы",
    skills: "Figma",
    schedule: "Пн–пт",
  };
  await fill({ ...common, company: "Маяк", contact: "javascript:alert(1)" });
  assert(
    await p
      .locator("#jobEditor")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await btn("Предпросмотр").click();
  assert.equal((await state()).length, 0);
  await btn("Опубликовать").click();
  await p
    .locator("#jobForm [role=alert]")
    .filter({ hasText: /HTTPS/ })
    .waitFor();
  await btn("Исправить").click();
  await fill({ contact: "jobs@example.org" });
  await btn("Предпросмотр").click();
  if (process.env.HR_SHOTS) await p.screenshot({ path: "/tmp/job-admin.png" });
  await btn("Опубликовать").click();
  await btn("Редактировать").click();
  assert.equal(await field("contact").inputValue(), "jobs@example.org");
  await fill({ contact: "https://example.org/hiring", max: "140000" });
  await btn("Предпросмотр").click();
  await btn("Сохранить изменения").click();
  await p.locator("#jobEditor").waitFor({ state: "hidden" });
  await p.getByText(/Вакансия изменена/).waitFor();
  await p.click("#createJob");
  await fill({ ...common, company: "Маяк", contact: "hr@example.org" });
  await btn("Предпросмотр").click();
  await btn("Опубликовать").click();
  await p.getByText(/уже есть такая вакансия/).waitFor();
  await p.click("#jobCancel");
  assert.equal((await state()).length, 1);
  const link = await p.locator("article a").first().getAttribute("href");
  assert(link.endsWith("/#/vacancy/1001"));
  const guest = await browser.newPage({
    viewport: { width: 360, height: 800 },
  });
  guest.setDefaultTimeout(4000);
  guest.on("pageerror", (e) => errors.push(e.message));
  const html = async path => (await fetch(origin + path)).text();
  const sitemap = () => html("/sitemap.xml");
  assert((await sitemap()).includes("/vacancy/1001/"));
  assert((await html("/resume/")).includes("Навыки по профессиям"));
  await guest.goto(origin + "/vacancy/1001/");
  const data = JSON.parse(await guest.locator('script[type="application/ld+json"]').textContent());
  assert.equal(data["@type"], "JobPosting");
  assert.equal(data.baseSalary, undefined);
  assert.equal(data.title, await guest.locator("h1").innerText());
  assert.equal(await guest.locator(".action").getAttribute("href"),link);
  await guest.click(".action");
  await guest.waitForSelector(".directApply");
  assert.equal(
    await guest.locator(".directApply").first().getAttribute("href"),
    "https://example.org/hiring",
  );
  await guest.goto(origin + "/#/vacancies");
  await guest.waitForSelector(".directApply");
  assert(
    await guest.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await guest.getByText(/История просмотров · 1/).click();
  await guest.locator(".jtRow").waitFor();
  await guest.getByText("Очистить историю",{exact:true}).click();
  await guest.getByText(/История просмотров · 0/).waitFor();
  await guest.locator(".search input[type=search]").fill("дизайнер");
  await guest.getByText("+ Сохранить поиск",{exact:true}).click();
  await guest.getByLabel("Подписка",{exact:true}).check();
  await guest.reload();
  await guest.getByText(/Мои поиски · 1/).click();
  assert(await guest.getByLabel("Подписка",{exact:true}).isChecked());
  await guest.getByText("Открыть поиск",{exact:true}).click();
  assert.equal(await guest.locator(".search input[type=search]").inputValue(),"дизайнер");
  await guest.locator(".commute").filter({ hasText: "Метро" }).waitFor();
  await guest.getByText("На карте", { exact: true }).click();
  await guest.locator(".workPin").waitFor();
  await guest.locator(".mapSurface").click({ position: { x: 94, y: 140 } });
  await guest.locator(".mapJob").filter({ hasText: "по прямой" }).waitFor();
  assert(
    await guest.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  if (process.env.HR_SHOTS) {
    await guest.waitForFunction(
      () => document.querySelectorAll(".leaflet-tile-loaded").length > 2,
      null,
      { timeout: 12000 },
    );
    await guest.screenshot({ path: "/tmp/hr-map.png" });
  }
  await guest.locator(".mapJob").first().click();
  await guest.locator(".blockCompany").click();
  await guest.goto(origin + "/#/vacancies");
  await guest.reload();
  await guest.locator(".searchEmpty").waitFor();
  await guest.getByText(/Чёрный список · 1/).click();
  await guest.locator(".blockedRow button").click();
  await guest.keyboard.press("Escape");
  await guest.waitForSelector(".directApply");
  await btn("Закрыть набор").click();
  await btn("Возобновить набор").waitFor();
  assert.equal((await fetch(origin+"/vacancy/1001/")).status,404);
  assert(!(await sitemap()).includes("/vacancy/1001/"));
  await guest.reload();
  await guest.waitForSelector(".searchEmpty");
  await btn("Возобновить набор").click();
  await btn("Закрыть набор").waitFor();
  await guest.reload();
  await guest.waitForSelector(".directApply");
  db.exec(`INSERT INTO accounts(id, employer,data) VALUES('verified',1,'{}');
    INSERT INTO companies VALUES('verified','Заря','заря','{}','[]');
    INSERT INTO proofs VALUES('verified','123','ref','Подтверждена')`);
  await p.setViewportSize({ width: 1280, height: 860 });
  await p.click("#createJob");
  await field("owner").selectOption("verified");
  await fill({ ...common, overtime: "Нет", reason: "Новый проект" });
  await btn("Предпросмотр").click();
  await btn("Опубликовать").click();
  await p.getByText(/Вакансия опубликована/).waitFor();
  const jobs = await state();
  const city = "/jobs/city/"+encodeURIComponent("москва")+"/";
  const role = "/jobs/role/"+encodeURIComponent("дизайнер-интерфейсов")+"/";
  await guest.reload();
  await guest.getByText(/Мои поиски · 1/).click();
  await guest.getByText(/Новые вакансии · 1/).waitFor();
  await guest.getByText("Отметить прочитанными").click();
  assert.equal(await guest.locator(".jtRow").count(),0);
  const before = await sitemap();
  assert(before.includes(city) && before.includes(role));
  assert((await html("/jobs/")).includes(city));
  await guest.goto(origin+city);
  assert.equal(await guest.locator(".result").count(),2);
  assert.equal(await guest.locator("link[rel=canonical]").getAttribute("href").then(x=>new URL(x).pathname),city);
  assert(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal((await fetch(origin+city+"page/2/")).status,404);
  assert.equal(jobs.length, 2);
  assert.equal(jobs[1].owner, "verified");
  assert.equal(jobs[1].verified, true);
  assert.equal(jobs[1].applyTo, undefined);
  assert.equal(jobs[0].verified, false);
  await p
    .locator("article")
    .filter({ hasText: "Маяк" })
    .getByText("Заблокировать вакансию")
    .click();
  await p.fill("#decision textarea", "Проверка модерации");
  await p.click("#decision .primary");
  await p.getByText("Решение сохранено").waitFor();
  assert.equal((await fetch(origin+"/vacancy/1001/")).status,404);
  const map = await sitemap();
  assert(!map.includes("/vacancy/1001/"));
  assert(!map.includes(city));
  const remaining=await html(city);
  assert(remaining.includes("noindex,follow") && !remaining.includes("/vacancy/1001/"));
  const company = map.match(/\/company\/[a-f0-9]+\//)[0];
  assert((await html(company)).includes("/vacancy/1002/"));
  const verifiedPage = await html("/vacancy/1002/");
  assert(verifiedPage.includes(company));
  const verifiedData = JSON.parse(verifiedPage.split('<script type="application/ld+json">')[1].split("</script>")[0]);
  assert.equal(verifiedData.baseSalary.value.value, Number(common.min));
  await guest.goto(origin + "/#/vacancy/1002");
  await guest.reload();
  await guest.locator(".vacancyPage").waitFor();
  assert.equal(await guest.locator(".directApply").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Admin creation, direct link, email, editing, guest search, closure, reopening and verified company OK",
  );
} finally {
  await browser?.close();
  db?.close();
  child.kill();
  rmSync(dir, { recursive: true, force: true });
}
