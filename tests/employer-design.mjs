import { registerEmail } from "./register-email.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
const folder = await mkdtemp(join(tmpdir(), "hrmeet-test-"));
const start = async () => {
  const child = spawn(process.execPath, ["server/main.mjs"], {
    env: {
      ...process.env,
      NODE_ENV: "test",
      HR_SANDBOX: "1",
      HOST: "127.0.0.1",
      PORT: "0",
      DB_FILE: join(folder, "test.sqlite"),
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [line] = await once(child.stdout, "data", {
    signal: AbortSignal.timeout(6000),
  });
  return [child, "http://127.0.0.1:" + String(line).split(" ")[1] + "/"];
};
let [server, base] = await start();
async function stop() {
  const done = once(server, "exit");
  server.kill();
  await done;
}

const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
let current;
const state = (p) =>
  p.evaluate(async () => await (await fetch("/api/state")).json());
async function login(emp) {
  const p = (current = await b.newPage());
  p.setDefaultTimeout(10000);
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 500));
  });
  p.on("response", async (r) => {
    if (r.status() >= 400) console.log(r.url(), await r.text());
  });
  await p.goto(base + "#/login" + (emp ? "/employer" : ""));
  await registerEmail(
    p,
    emp ? "Анна Иванова" : "Иван Петров",
    emp ? "Студия " + Date.now() : null,
  );
  console.log("login", emp, await p.title());
  return p;
}
try {
  const e = await login(true);
  e.setDefaultTimeout(4000);
  e.on("pageerror", (err) => console.log(err.message));
  const shot = async (name) => {
    if (process.env.HR_SHOTS)
      await e.screenshot({ path: "/tmp/hr-" + name + ".png" });
  };
  await e.locator(".deskStart").waitFor();
  await e.setViewportSize({width:1280,height:650});
  assert(await e.locator(".hrOrg").evaluate(el=>el.scrollHeight<=el.clientHeight+1));
  await shot("start");
  await e.locator(".deskCheck button").click();
  await e.fill("[name=inn]", "9999999998");
  await e.selectOption(".proofPanel select", { index: 1 });
  await e.fill("[name=reference]", "Тестовый документ");
  await e.fill("[name=inn]", "9999999990");
  await e.click(".proofPanel button");
  await e.locator("[name=inn][aria-invalid=true]").waitFor();
  await e.fill("[name=inn]", "9999999998");
  assert.equal(await e.inputValue("[name=reference]"), "Тестовый документ");
  await shot("verify");
  await e.click(".proofPanel button");
  await e
    .locator(".proofPanel")
    .getByText("На проверке", { exact: true })
    .waitFor();
  await e.reload();
  await e.getByText("Проверяем компанию", { exact: true }).waitFor();
  await e.goto(base + "#/employer/new/design");
  await e.waitForSelector(".office [name=title]");
  await e.reload();

  await e.fill("[name=title]", "Дизайнер");
  await e.fill("[name=location]", "Москва");
  await e.selectOption("[name=format]","Гибрид");
  await e.getByText("Указать на карте",{exact:true}).click();
  await e.locator(".mapSurface").click({position:{x:140,y:115}});
  const point=await e.inputValue("[name=point]");
  assert(point.includes(","));
  await e.fill("[name=skills]", "Figma");
  assert(await e.isDisabled("[name=trialPay]"));
  await e.fill("[name=trial]", "2");
  assert(await e.isEnabled("[name=trialPay]"));
  await e.fill("[name=trial]", "0");
  await e.fill("[name=schedule]", "Пн–пт 10–19");
  await e.selectOption("[name=overtime]", { index: 1 });
  await e.check("[name=active]");
  await e.getByText("Фирменная", { exact: true }).click();
  await e.fill(".designEditor input[maxlength='120']", "Делаем город удобнее");
  await e.setInputFiles(
    ".designEditor input[type=file]",
    "public/share-company.png",
  );
  await e.locator(".jobDesign img").waitFor();
  await e.getByText("+ Добавить блок").click();
  await e.fill(".blockEdit input", "В команде");
  await e.fill(
    ".blockEdit textarea",
    "Гибкий график\nБюджет на обучение\nМедстраховка",
  );
  await e.locator(".blockEdit").getByText("Удалить", { exact: true }).click();
  await e.locator(".restoreDesign button").click();
  assert.equal(await e.inputValue(".blockEdit input"), "В команде");
  await e.click("[value=draft]");
  await e
    .getByRole("button", { name: "Продолжить", exact: true })
    .first()
    .click();
  await e.locator(".designEditor .jobDesign img").waitFor();
  await e.setViewportSize({ width: 375, height: 830 });
  await e.getByRole("button", { name: "Оформление", exact: true }).click();
  assert.equal(
    await e.evaluate(() => document.activeElement.textContent),
    "Оформление вакансии",
  );
  await e.locator(".designEditor").scrollIntoViewIfNeeded();
  await shot("editor");
  assert(
    await e.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await e.setViewportSize({ width: 1280, height: 900 });
  await e.check("[name=active]");
  await e.click("[value=preview]");
  await e.locator(".hrPreview .jobDesign img").waitFor();
  await e.click("[value=publish]");
  await e.waitForSelector(".jobListing");
  const j = (await state(e)).listings.at(-1);
  assert.equal(j.point,point);
  assert(j.branding.image.startsWith("/vacancy-cover/"));
  const guest = await b.newPage();
  guest.setDefaultTimeout(5000);
  await guest.goto(base + "#/vacancy/" + (1001 + j.id));
  await guest.locator(".jobDesign img").waitFor();
  await guest.waitForFunction(
    () => document.querySelector(".jobDesign img").naturalWidth > 0,
  );
  assert.equal(await guest.locator(".designCards li").count(), 3);
  for (const width of [1280, 375]) {
    await guest.setViewportSize({ width, height: 900 });
    await guest.locator(".jobDesign").scrollIntoViewIfNeeded();
    if (process.env.HR_SHOTS)
      await guest.screenshot({ path: "/tmp/hr-view" + width + ".png" });
    assert(
      await guest.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  console.log("Employer verification and branded listing OK");
} finally {
  await b.close();
  await stop();
  await rm(folder, { recursive: true, force: true });
}
