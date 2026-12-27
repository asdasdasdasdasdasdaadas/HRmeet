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
    HR_PHONE_LOGIN: "1", HR_SANDBOX: "1",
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
  const call = async (path, data = {}, cookie = "", source = origin) =>
    fetch(origin + "/admin/" + path, {
      method: "POST",
      headers: {
        Origin: source,
        "Content-Type": "application/json",
        "X-HRmeet-Admin": "1",
        Cookie: cookie,
      },
      body: JSON.stringify(data),
    });
  assert.equal((await call("session")).status, 401);
  assert.equal((await call("login")).status, 503);
  db = new DatabaseSync(file);
  db.exec(`INSERT INTO accounts(id) VALUES('c');
INSERT INTO companies(owner,name) VALUES('c','Тест');
INSERT INTO proofs VALUES('c','123','<b>Ссылка</b>','На проверке');
INSERT INTO vacancies(id,owner,data) VALUES(1,'c','{"company":"Тест","title":"Дизайнер","city":"Москва","format":"Гибрид","exp":"Без опыта","contract":"ГПХ","task":"Задача","skills":"Excel","min":60,"max":100}');
INSERT INTO vacancies(id,owner,data) VALUES(2,'c','{"company":"Тест","title":"Редактор","city":"Москва","format":"Гибрид","exp":"Без опыта","contract":"ГПХ","task":"Задача","skills":"Excel","min":60,"max":100}');
INSERT INTO reports VALUES(2,'u','Проверка');
INSERT INTO applications(id,job,data) VALUES('t',1,'{}');
INSERT INTO cases VALUES('z','t','Спор','Тест',10,NULL);`);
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
  const mod = await create("helper", "moderator");
  assert.equal(
    (await call("login", mod, "", "https://invalid.example")).status,
    403,
  );
  assert.equal(
    (await call("login", { ...mod, password: "wrong" })).status,
    401,
  );
  const r = await call("login", mod);
  assert.equal(r.status, 200);
  const cookie = r.headers.get("set-cookie").split(";")[0],
    { csrf } = await r.json();
  assert.equal((await call("login", mod)).status, 401);
  assert.equal((await call("list", { tab: "jobs" }, cookie)).status, 403);
  assert.equal(
    (await call("list", { csrf, tab: "audit" }, cookie)).status,
    403,
  );
  assert.equal((await call("overview",{csrf,days:7},cookie)).status,403);
  assert.equal((await call("presence",{csrf},cookie)).status,403);
  assert.equal((await call("ads",{csrf},cookie)).status,403);
  assert.equal((await call("save-ad",{csrf},cookie)).status,403);
  for (const action of ["job-form","save-job","job-status"])
    assert.equal((await call(action,{csrf},cookie)).status,403);
  const list = async (tab) =>
    (
      await (
        await call(
          "list",
          { tab, csrf, query: tab === "jobs" ? "диз" : "" },
          cookie,
        )
      ).json()
    ).rows[0];
  const decision = async (tab, action, row) =>
    call(
      "decide",
      { csrf, tab, action, ...row, note: "Проверено вручную" },
      cookie,
    );
  assert.equal(
    (await decision("jobs", "block", await list("jobs"))).status,
    403,
  );
  assert.equal(
    (await decision("cases", "resolve", await list("cases"))).status,
    200,
  );
  const proof = await list("proofs");
  assert.equal((await decision("proofs", "approve", proof)).status, 200);
  assert.equal((await decision("proofs", "deny", proof)).status, 409);
  const candidateCall = (path, body, session = "") =>
    fetch(origin + "/api/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-HRmeet": "1", Cookie: session },
      body: JSON.stringify(body),
    });
  const challenge = await candidateCall("code", { phone: "79990000001", employer: false });
  const candidateDevice = challenge.headers.get("set-cookie").split(";")[0];
  const { id, code: pin } = await challenge.json();
  const candidateLogin = await candidateCall("verify", { id, pin, name: "Тестовый кандидат" }, candidateDevice);
  assert.equal(candidateLogin.status, 200);
  const candidateSession = candidateLogin.headers.get("set-cookie").split(";")[0];
  const state = async (session = "") => (await fetch(origin + "/api/state", {
    headers: { Cookie: session },
  })).json();
  const { uid } = await state(candidateSession);
  assert.ok((await state()).listings.some(({ id }) => id === 1));
  assert.equal((await candidateCall("report", { job: 1, uid, issue: "Проверка условий" }, candidateSession)).status, 200);
  const report = await list("reports");
  assert.equal(report.job, 1);
  assert.deepEqual(report.actions, ["block", "dismiss"]);
  assert.equal((await decision("reports", "block", report)).status, 200);
  assert.equal((await decision("reports", "block", report)).status, 409);
  assert.ok(!(await state()).listings.some(({ id }) => id === 1));
  assert.ok(!(await state(candidateSession)).listings.some(({ id }) => id === 1));
  const jobsForModerator = await list("jobs");
  assert.equal(jobsForModerator.id, 1);
  assert.equal((await decision("jobs", "release", jobsForModerator)).status, 403);
  const moderation = db.prepare("SELECT login,target,note,at FROM audit WHERE action='Вакансия заблокирована'").get();
  assert.equal(moderation.login, "helper");
  assert.match(moderation.target, /№1/);
  assert.equal(moderation.note, "Проверено вручную");
  assert.ok(moderation.at > 0);
  assert.equal(db.prepare("SELECT count(*) n FROM applications WHERE job=1").get().n, 1);
  db.exec("UPDATE staff SET active=0 WHERE login='helper'");
  assert.equal((await call("session", {}, cookie)).status, 401);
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
  p.on("pageerror", console.error);
  await p.goto(origin + "/admin/");
  await p.waitForSelector("#signin");
  assert.equal(await p.locator("html").getAttribute("data-theme"), "light");
  await p.getByRole("button",{name:"Настройки"}).click();
  await p.selectOption("#adminTheme", "dark");
  assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
  await p.keyboard.press("Escape");
  const admin = await create("owner", "admin");
  for (const [k, v] of Object.entries(admin))
    await p.fill("[name=" + k + "]", v);
  await p.click("#signin button");
  await p.waitForSelector(".metrics");
  assert.equal(await p.locator(".bars button").count(),7);
  assert.equal(await p.locator("#onlineNow b").innerText(),"0");
  const browserPages=await Promise.all([p.context().newPage(),p.context().newPage()]);
  await Promise.all(browserPages.map(async (page,i)=>{
    const pulse=page.waitForResponse(r=>r.url().endsWith("/api/presence"));
    await page.goto(origin+(i?"/rabota/":"/"));
    assert((await pulse).ok());
  }));
  await p.waitForFunction(()=>document.querySelector("#onlineNow b").textContent==="1",null,{timeout:15000});
  const guest=await browser.newPage();
  const pulse=guest.waitForResponse(r=>r.url().endsWith("/api/presence"));
  await guest.goto(origin+"/rabotodatelyam/");
  assert((await pulse).ok());
  await p.click("#refresh");
  await p.waitForFunction(()=>document.querySelector("#onlineNow b").textContent==="2");
  await p.waitForFunction(()=>document.querySelector(".traffic strong")?.textContent==="2 · 7 дней");
  for(const [key,n] of Object.entries({day:24,week:7,month:30,year:12})){
    await p.click(".visitTabs [data-period="+key+"]");
    assert.equal(await p.locator(".visitGraph button").count(),n);
    assert.match(await p.locator(".traffic strong").innerText(),/^2 ·/);
  }
  await guest.close();
  await Promise.all(browserPages.map(page=>page.close()));
  for(const days of [14,30,7]){
    await p.locator('[data-days="'+days+'"]').click();
    await p.waitForFunction(n=>document.querySelectorAll(".bars button").length===n,days);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.locator('[data-metric="applications"]').click();
  await p.getByText("Отклики по дням").waitFor();
  await p.locator('.queue button').filter({hasText:"Жалобы"}).click();
  await p.click('button:has-text("Заблокировать")');
  await p.fill("textarea", "Нарушение условий публикации");
  await p.click("dialog .primary");
  await p.waitForSelector("text=Решение сохранено");
  assert.equal(db.prepare("SELECT closed FROM vacancies WHERE id=2").get().closed, 1);
  await p.click('nav button:has-text("Журнал")');
  await p.getByText("Вакансия заблокирована").first().waitFor();
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.setViewportSize({ width: 1400, height: 840 });
  await p.click('nav button:has-text("Вакансии")');
  await p.getByRole("button", { name: "Снять блокировку" }).first().click();
  await p.fill("textarea", "Причина устранена, повторная проверка");
  await p.click("dialog .primary");
  await p.waitForSelector("text=Решение сохранено");
  const released = db.prepare("SELECT id,closed FROM vacancies WHERE json_extract(data,'$.blocked')=0").get();
  assert.equal(released.closed, 1);
  assert.ok(!(await state()).listings.some(({ id }) => id === released.id));
  await p.click("nav [data-tab=ads]");
  const adForm = p.locator(".adForm");
  for(const [name,value] of Object.entries({title:"Демо",advertiser:"Тест",description:"Текст",button:"Перейти",link:"javascript:void(0)"}))await adForm.locator("[name="+name+"]").fill(value);
  await adForm.locator("[name=active]").check();
  await adForm.locator("button").click();
  await adForm.getByText(/Укажите HTTPS/).waitFor();
  await adForm.locator("[name=link]").fill("https://example.com");
  await adForm.locator("button").click();
  await p.getByText("Сохранено · Баннер показывается").waitFor();
  assert.equal((await state()).catalog.feedAd.title,"Демо");
  await adForm.locator("[name=active]").uncheck();
  await p.getByText("Есть несохранённые изменения").waitFor();
  assert.equal(await adForm.locator("button").textContent(),"Сохранить");
  await adForm.locator("button").click();
  await p.getByText("Сохранено · Показ выключен").waitFor();
  assert.equal((await state()).catalog.feedAd,undefined);
  await p.click("#exit");
  await p.reload();
  await p.waitForSelector("#signin");
  console.log(
    "Admin login, TOTP replay, origin, CSRF, permissions, revocation, conflicts, moderation, audit, mobile and logout OK",
  );
} finally {
  await browser?.close();
  db?.close();
  child.kill();
  rmSync(dir, { recursive: true, force: true });
}
